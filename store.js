// Lớp dữ liệu: Supabase thật, hoặc localStorage khi chưa cấu hình.
(function () {
  const cfg = window.APP_CONFIG || {};

  function isSecretKey(key) {
    if (key.startsWith("sb_secret_")) return true;
    try {
      const payload = key.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
      return JSON.parse(atob(payload)).role === "service_role";
    } catch { return false; }
  }

  function demoStore() {
    const KEY = "caulong-demo";
    const seed = () => ({
      members: ["An", "Bình", "Cường", "Dũng", "Hà", "Khoa", "Linh", "Minh"]
        .map((name, i) => ({ id: "m" + i, name, active: true })),
      matches: [],
    });
    let db;
    try { db = JSON.parse(localStorage.getItem(KEY)) || seed(); } catch { db = seed(); }
    const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch {} };
    return {
      demo: true,
      async getUser() { return { email: "chạy thử" }; },
      onAuthChange() {},
      async signIn() {},
      async signOut() {},
      async listMembers() { return db.members; },
      async listMatches(day) { return db.matches.filter((m) => m.day === day).reverse(); },
      async addMatch(day, match) {
        if (!db.matches.some((m) => m.id === match.id)) db.matches.push({ ...match, day });
        persist();
      },
    };
  }

  function supabaseStore() {
    const sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_KEY);
    const check = ({ data, error }) => { if (error) throw error; return data; };
    return {
      demo: false,
      async getUser() { return check(await sb.auth.getSession()).session?.user ?? null; },
      onAuthChange(fn) { sb.auth.onAuthStateChange((_e, s) => fn(s?.user ?? null)); },
      async signIn(email, password) { check(await sb.auth.signInWithPassword({ email, password })); },
      async signOut() { check(await sb.auth.signOut()); },
      async listMembers() { return check(await sb.from("members").select("id,name,active")); },
      async listMatches(day) {
        return check(await sb.from("matches")
          .select("*, sessions!inner(day)")
          .eq("sessions.day", day)
          .order("created_at", { ascending: false }));
      },
      async addMatch(day, match) {
        // Tạo buổi hôm nay nếu chưa có (hai máy cùng tạo cũng không bị trùng).
        check(await sb.from("sessions").upsert({ day }, { onConflict: "day", ignoreDuplicates: true }));
        const session = check(await sb.from("sessions").select("id").eq("day", day).single());
        const { error } = await sb.from("matches").insert({ ...match, session_id: session.id });
        // 23505 = trận này đã lưu rồi (bấm lại sau khi mạng chập chờn).
        if (error && error.code !== "23505") throw error;
      },
    };
  }

  window.createStore = function () {
    const url = (cfg.SUPABASE_URL || "").trim();
    const key = (cfg.SUPABASE_KEY || "").trim();
    if (!url && !key) return demoStore();
    if (!url || !key) throw new Error("config.js thiếu SUPABASE_URL hoặc SUPABASE_KEY.");
    if (isSecretKey(key)) throw new Error("config.js đang chứa secret key. Hãy thay bằng publishable key và thu hồi key cũ.");
    if (!window.supabase) throw new Error("Không tải được thư viện Supabase. Kiểm tra mạng rồi tải lại.");
    return supabaseStore();
  };
})();
