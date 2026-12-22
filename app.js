(function () {
  const $ = (id) => document.getElementById(id);
  const state = {
    mode: readMode(),           // 1 = đơn, 2 = đôi
    teams: { a: [], b: [] },
    winner: null,
    members: [],
    matches: [],
    user: null,
    saving: false,
    matchId: newId(),
  };
  let store;

  function readMode() {
    try { return localStorage.getItem("caulong-mode") === "1" ? 1 : 2; } catch { return 2; }
  }
  function newId() {
    if (crypto.randomUUID) return crypto.randomUUID();
    return "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) =>
      (+c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (+c / 4)))).toString(16));
  }
  // Ngày theo giờ trên điện thoại (không dùng UTC, tránh lệch ngày buổi sáng).
  function today() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  }
  const nameOf = (id) => state.members.find((m) => m.id === id)?.name ?? "?";

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }
  function toast(message, isError) {
    const t = $("toast");
    t.textContent = message;
    t.className = "show" + (isError ? " error" : "");
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => (t.className = ""), isError ? 5000 : 2500);
  }

  // Mọi thay đổi trên form là một trận mới (mã mới).
  function changed() { state.matchId = newId(); render(); }

  function togglePlayer(id) {
    const { teams, mode } = state;
    const side = teams.a.includes(id) ? "a" : teams.b.includes(id) ? "b" : null;
    if (side) teams[side] = teams[side].filter((x) => x !== id);
    else if (teams.a.length < mode) teams.a.push(id);
    else if (teams.b.length < mode) teams.b.push(id);
    else return toast("Đã đủ người. Chạm người đã chọn để bỏ.");
    changed();
    // Đủ người thì cuộn tới phần tỉ số cho nhanh.
    if (!side && teams.a.length === mode && teams.b.length === mode) reveal($("winners"));
  }

  function reveal(node) {
    node.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function score(side) {
    const raw = $("score-" + side).value.trim();
    return /^\d{1,2}$/.test(raw) ? Number(raw) : null;
  }

  // Lý do chưa lưu được; "" nghĩa là hợp lệ.
  function problem() {
    const { teams, mode } = state;
    if (teams.a.length < mode || teams.b.length < mode) {
      return `Chọn đủ ${mode * 2} người`;
    }
    const a = score("a"), b = score("b");
    if (a == null || b == null) return "Nhập tỉ số";
    if (a === b) return "Tỉ số không được hòa";
    return "";
  }

  function render() {
    document.querySelectorAll("[data-mode]").forEach((btn) =>
      btn.setAttribute("aria-pressed", String(Number(btn.dataset.mode) === state.mode)));

    for (const side of ["a", "b"]) {
      const box = $("team-" + side);
      box.replaceChildren();
      for (let i = 0; i < state.mode; i++) {
        const id = state.teams[side][i];
        const slot = el("button", "slot" + (id ? " filled" : ""), id ? nameOf(id) : "Trống");
        slot.type = "button";
        slot.disabled = !id;
        if (id) slot.onclick = () => togglePlayer(id);
        box.append(slot);
      }
    }

    const grid = $("players");
    grid.replaceChildren();
    const active = state.members.filter((m) => m.active)
      .sort((x, y) => x.name.localeCompare(y.name, "vi"));
    for (const m of active) {
      const side = state.teams.a.includes(m.id) ? "a" : state.teams.b.includes(m.id) ? "b" : "";
      const btn = el("button", "player " + side, m.name);
      btn.type = "button";
      if (side) btn.append(el("small", "", "Đội " + side.toUpperCase()));
      btn.setAttribute("aria-pressed", String(!!side));
      btn.onclick = () => togglePlayer(m.id);
      grid.append(btn);
    }
    if (!active.length) grid.append(el("p", "empty", "Chưa có thành viên."));

    document.querySelectorAll("[data-winner]").forEach((btn) =>
      btn.setAttribute("aria-pressed", String(btn.dataset.winner === state.winner)));
    $("loser-picker").hidden = !state.winner;
    const loserScore = state.winner ? score(state.winner === "a" ? "b" : "a") : null;
    [...$("loser-grid").children].forEach((btn, n) =>
      btn.setAttribute("aria-pressed", String(n === loserScore)));

    const why = problem();
    const save = $("save");
    if (!state.user) {
      save.textContent = "Đăng nhập để lưu";
      save.disabled = false;
    } else {
      save.textContent = state.saving ? "Đang lưu…" : why || "LƯU TRẬN";
      save.disabled = state.saving || !!why;
    }

    $("account").textContent = store.demo ? "Chạy thử" : state.user ? "Đăng xuất" : "Đăng nhập";
    $("account").disabled = store.demo;
    renderMatches();
  }

  function renderMatches() {
    const list = $("matches");
    list.replaceChildren();
    $("match-count").textContent = state.matches.length;
    for (const m of state.matches) {
      const li = el("li");
      const names = (x, y) => [x, y].filter(Boolean).map(nameOf).join(" + ");
      const aWins = m.score_a > m.score_b;
      li.append(
        el("span", aWins ? "win" : "", names(m.a1, m.a2)),
        el("b", "", `${m.score_a} – ${m.score_b}`),
        el("span", aWins ? "" : "win", names(m.b1, m.b2)));
      list.append(li);
    }
    if (!state.matches.length) list.append(el("li", "empty", "Chưa có trận nào."));
  }

  async function refresh() {
    try {
      const [members, matches] = await Promise.all([store.listMembers(), store.listMatches(today())]);
      state.members = members;
      state.matches = matches;
      // Bỏ người vừa bị ẩn khỏi đội đang chọn.
      for (const s of ["a", "b"]) {
        state.teams[s] = state.teams[s].filter((id) => members.some((m) => m.id === id && m.active));
      }
    } catch (e) {
      console.error(e);
      toast("Không tải được dữ liệu. Kiểm tra mạng.", true);
    }
    $("today").textContent = new Date().toLocaleDateString("vi-VN",
      { weekday: "long", day: "numeric", month: "numeric" });
    render();
  }

  async function save() {
    if (!state.user) return $("login").showModal();
    if (state.saving || problem()) return;
    const [a1, a2 = null] = state.teams.a;
    const [b1, b2 = null] = state.teams.b;
    const match = { id: state.matchId, a1, a2, b1, b2, score_a: score("a"), score_b: score("b") };
    state.saving = true;
    document.querySelector("main").inert = true;
    render();
    try {
      await store.addMatch(today(), match);
      toast(`Đã lưu ${match.score_a} – ${match.score_b}`);
      state.teams = { a: [], b: [] };
      state.winner = null;
      $("score-a").value = $("score-b").value = "";
      state.matchId = newId();
      navigator.vibrate?.(50);
      await refresh();
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      console.error(e);
      toast("Lưu chưa được. Kiểm tra mạng rồi bấm Lưu lại.", true);
    } finally {
      state.saving = false;
      document.querySelector("main").inert = false;
      render();
    }
  }

  function bind() {
    document.querySelectorAll("[data-mode]").forEach((btn) => (btn.onclick = () => {
      state.mode = Number(btn.dataset.mode);
      try { localStorage.setItem("caulong-mode", state.mode); } catch {}
      state.teams = { a: state.teams.a.slice(0, state.mode), b: state.teams.b.slice(0, state.mode) };
      changed();
    }));

    document.querySelectorAll("[data-winner]").forEach((btn) => (btn.onclick = () => {
      state.winner = btn.dataset.winner;
      $("score-a").value = $("score-b").value = "";
      $("score-" + state.winner).value = 21;
      changed();
      reveal($("loser-picker"));
    }));

    for (let n = 0; n <= 29; n++) {
      const btn = el("button", "", n);
      btn.type = "button";
      btn.onclick = () => {
        // Luật 21 điểm: hơn 2 điểm, tối đa 30.
        $("score-" + state.winner).value = n <= 19 ? 21 : Math.min(n + 2, 30);
        $("score-" + (state.winner === "a" ? "b" : "a")).value = n;
        changed();
      };
      $("loser-grid").append(btn);
    }

    for (const side of ["a", "b"]) {
      $("score-" + side).oninput = (e) => {
        e.target.value = e.target.value.replace(/\D/g, "").slice(0, 2);
        state.winner = null;
        changed();
      };
      $("score-" + side).onfocus = (e) => e.target.select();
    }

    $("save").onclick = save;

    $("account").onclick = async () => {
      if (!state.user) return $("login").showModal();
      if (confirm("Đăng xuất?")) await store.signOut();
    };
    $("login-cancel").onclick = () => $("login").close();
    $("login-form").onsubmit = async (e) => {
      e.preventDefault();
      $("login-error").textContent = "";
      try {
        await store.signIn($("email").value.trim(), $("password").value);
        $("password").value = "";
        $("login").close();
      } catch (err) {
        console.error(err);
        $("login-error").textContent = "Đăng nhập không được. Kiểm tra email, mật khẩu và mạng.";
      }
    };

    document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });
  }

  async function start() {
    try {
      store = window.createStore();
    } catch (e) {
      document.querySelector("main").replaceChildren(el("p", "fatal", e.message));
      $("save").hidden = true;
      return;
    }
    $("demo-note").hidden = !store.demo;
    bind();
    store.onAuthChange((user) => { state.user = user; render(); });
    try { state.user = await store.getUser(); } catch (e) { console.error(e); }
    await refresh();
  }

  start();
})();
