// Lớp dữ liệu: API trên VPS, Supabase, hoặc localStorage khi chạy thử. Chọn bằng DATA_SOURCE trong config.js.
(function (App) {
  const cfg = window.APP_CONFIG || {};
  const COST_COLS = "shuttle_count,shuttle_price,court_fee,split_mode,skipped,extra";

  function isSecretKey(key) {
    if (key.startsWith("sb_secret_")) return true;
    try {
      const payload = key.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
      return JSON.parse(atob(payload)).role === "service_role";
    } catch { return false; }
  }

  function demoData() {
    const names = ["An", "Bình", "Cường", "Dũng"];
    const members = names.map((name, i) => ({ id: "m" + i, name, active: true, created_at: String(i) }));
    const matches = [], sessions = [];
    let seed = 7;
    const rnd = (n) => (seed = (seed * 16807) % 2147483647) % n;
    for (let week = 7; week >= 0; week--) {
      const day = App.daysAgo(week * 7 + 1);
      sessions.push({ day, shuttle_count: 3 + rnd(4), shuttle_price: 25000, court_fee: 160000, split_mode: "equal", skipped: [], extra: [] });
      for (let i = 0; i < 5; i++) {
        const order = [0, 1, 2, 3].sort((a, b) => (rnd(9) + a) - (rnd(9) + b));
        const double = i % 2 === 1, target = [21, 11, 15][rnd(3)], loser = rnd(target - 2) + 1, aWins = rnd(5) < 3;
        const [a, b, c, d] = order.map((n) => "m" + n);
        matches.push({ id: `d${week}-${i}`, day, created_at: `${day}T19:0${i}`,
          a1: a, a2: double ? c : null, b1: b, b2: double ? d : null,
          score_a: aWins ? target : loser, score_b: aWins ? loser : target });
      }
    }
    return { members, matches, sessions, videos: [] };
  }

  function demoStore() {
    const KEY = "caulong-demo-v2";
    let db;
    try { db = JSON.parse(localStorage.getItem(KEY)); } catch { /* bỏ qua */ }
    db = db || demoData();
    const upsert = (list, key, row) => {
      const i = list.findIndex((x) => x[key] === row[key]);
      if (i < 0) list.push(row); else list[i] = { ...list[i], ...row };
      App.local.set(KEY, JSON.stringify(db));
    };
    const remove = (name, id) => { db[name] = db[name].filter((x) => x.id !== id); App.local.set(KEY, JSON.stringify(db)); };
    return {
      demo: true,
      async getUser() { return { email: "chạy thử" }; },
      onAuthChange() {}, onChange() {}, async signIn() {}, async signOut() {},
      async load() { return { ...structuredClone(db), needsUpgrade: false }; },
      async saveMember(m) { upsert(db.members, "id", { created_at: new Date().toISOString(), active: true, ...m }); },
      async addMatch(day, m) { upsert(db.matches, "id", { created_at: new Date().toISOString(), ...m, day }); },
      async updateMatch(day, m) { upsert(db.matches, "id", { ...m, day }); },
      async deleteMatch(id) { remove("matches", id); },
      async saveCosts(day, costs) { upsert(db.sessions, "day", { ...costs, day }); },
      async saveVideo(day, youtube_id) { upsert(db.videos, "youtube_id", { id: App.newId(), day, youtube_id }); },
      async deleteVideo(id) { remove("videos", id); },
    };
  }

  function supabaseStore(url, key) {
    const sb = window.supabase.createClient(url, key);
    const check = ({ data, error }) => { if (error) throw error; return data; };
    const must = (rows) => { if (!rows.length) throw new Error("Không có quyền hoặc dữ liệu đã bị xóa."); };

    // API trả tối đa 1.000 dòng mỗi lần nên phải lấy theo trang.
    async function all(query) {
      const rows = [];
      for (let from = 0; ; from += 1000) {
        const page = check(await query().range(from, from + 999));
        rows.push(...page);
        if (page.length < 1000) return rows;
      }
    }
    async function optional(promise, fallback) {
      try { return [await promise, false]; } catch (e) {
        if (App.isMissingSchema(e)) return [await fallback(), true];
        throw e;
      }
    }
    async function sessionId(day) {
      check(await sb.from("sessions").upsert({ day }, { onConflict: "day", ignoreDuplicates: true }));
      return check(await sb.from("sessions").select("id").eq("day", day).single()).id;
    }

    return {
      demo: false,
      async getUser() { return check(await sb.auth.getSession()).session?.user ?? null; },
      onAuthChange(fn) { sb.auth.onAuthStateChange((_e, s) => fn(s?.user ?? null)); },
      onChange(fn) {
        sb.channel("so-cau-long").on("postgres_changes", { event: "*", schema: "public" }, fn).subscribe();
      },
      async signIn(email, password) { check(await sb.auth.signInWithPassword({ email, password })); },
      async signOut() { check(await sb.auth.signOut()); },

      async load() {
        const [members, matches, [sessions, oldA], [videos, oldB]] = await Promise.all([
          all(() => sb.from("members").select("id,name,active,created_at").order("created_at").order("id")),
          all(() => sb.from("matches").select("id,a1,a2,b1,b2,score_a,score_b,created_at,sessions!inner(day)")
            .order("created_at").order("id")),
          optional(all(() => sb.from("sessions").select("day," + COST_COLS).order("day")), async () => []),
          optional(all(() => sb.from("videos").select("id,day,youtube_id").order("id")), async () => []),
        ]);
        return {
          members, sessions, videos, needsUpgrade: oldA || oldB,
          matches: matches.map(({ sessions: s, ...m }) => ({ ...m, day: s.day })),
        };
      },

      async saveMember({ id, ...fields }) {
        if (id) must(check(await sb.from("members").update(fields).eq("id", id).select("id")));
        else check(await sb.from("members").insert(fields));
      },
      async addMatch(day, match) {
        const { error } = await sb.from("matches").insert({ ...match, session_id: await sessionId(day) });
        // 23505 = trận này đã lưu rồi (bấm lại sau khi mạng chập chờn).
        if (error && error.code !== "23505") throw error;
      },
      async updateMatch(day, { id, ...fields }) {
        must(check(await sb.from("matches").update({ ...fields, session_id: await sessionId(day) }).eq("id", id).select("id")));
      },
      async deleteMatch(id) { must(check(await sb.from("matches").delete().eq("id", id).select("id"))); },
      async saveCosts(day, costs) {
        const id = await sessionId(day);
        must(check(await sb.from("sessions").update(costs).eq("id", id).select("id")));
      },
      async saveVideo(day, youtube_id) {
        check(await sb.from("videos").upsert({ day, youtube_id }, { onConflict: "youtube_id" }));
      },
      async deleteVideo(id) { must(check(await sb.from("videos").delete().eq("id", id).select("id"))); },
    };
  }

  // API trên VPS (xem vps/server.js). Cùng tên miền thì đăng nhập bằng cookie;
  // từ GitHub Pages trình duyệt chặn cookie khác trang, nên dùng mã phiên gửi kèm mỗi lần gọi.
  function apiStore(base) {
    const TOKEN = "caulong-token";
    let notify = () => {}, token = App.local.get(TOKEN) || "";
    const setToken = (value) => { token = value; App.local.set(TOKEN, value); };
    async function call(name, data) {
      const auth = token ? { Authorization: "Bearer " + token } : {};
      const res = await fetch(`${base}/${name}`, data
        ? { method: "POST", headers: { "Content-Type": "application/json", ...auth }, body: JSON.stringify(data) }
        : { headers: auth });
      const out = await res.json();
      if (res.status === 401 && name !== "login") notify(null);   // phiên hết hạn
      if (!res.ok) throw new Error(out?.error || `HTTP ${res.status}`);
      return out;
    }
    return {
      demo: false,
      getUser: () => call("me"),
      onAuthChange(fn) { notify = fn; },
      onChange(fn) { new EventSource(`${base}/events`).onmessage = fn; },
      async signIn(email, password) {
        const { token: value, ...user } = await call("login", { email, password });
        setToken(value || "");
        notify(user);
      },
      async signOut() { await call("logout", {}); setToken(""); notify(null); },
      async load() { return { ...(await call("load")), needsUpgrade: false }; },
      saveMember: (m) => call("saveMember", m),
      addMatch: (day, m) => call("addMatch", { ...m, day }),
      updateMatch: (day, m) => call("updateMatch", { ...m, day }),
      deleteMatch: (id) => call("deleteMatch", { id }),
      saveCosts: (day, costs) => call("saveCosts", { ...costs, day }),
      saveVideo: (day, youtube_id) => call("saveVideo", { day, youtube_id }),
      deleteVideo: (id) => call("deleteVideo", { id }),
    };
  }

  App.createStore = function () {
    if (cfg.DATA_SOURCE === "demo") return demoStore();
    if (cfg.DATA_SOURCE === "vps") {
      if (!cfg.VPS_API) throw new Error("config.js thiếu VPS_API.");
      return apiStore(cfg.VPS_API);
    }
    if (cfg.DATA_SOURCE && cfg.DATA_SOURCE !== "supabase") throw new Error('DATA_SOURCE trong config.js phải là "vps", "supabase" hoặc "demo".');
    const url = (cfg.SUPABASE_URL || "").trim();
    const key = (cfg.SUPABASE_KEY || "").trim();
    if (!url && !key) return demoStore();
    if (!url || !key) throw new Error("config.js thiếu SUPABASE_URL hoặc SUPABASE_KEY.");
    if (isSecretKey(key)) throw new Error("config.js đang chứa secret key. Hãy thay bằng publishable key và thu hồi key cũ.");
    if (!window.supabase) throw new Error("Không tải được thư viện Supabase. Kiểm tra mạng rồi tải lại trang.");
    return supabaseStore(url, key);
  };
})(window.App);
