// Tab Nhập điểm: chọn người, tỉ số, ngày; sửa và xóa trận.
(function (App) {
  const { h, $, stats } = App;
  const TARGETS = [11, 15, 21, 31];
  const s = {
    mode: App.local.get("caulong-mode") === "1" ? 1 : 2,
    target: Math.min(98, Math.max(1, Number(App.local.get("caulong-target")) || 21)),
    teams: { a: [], b: [] }, winner: null, editing: null, matchId: App.newId(), saving: false, dayPicked: false,
  };
  const other = (side) => (side === "a" ? "b" : "a");
  const day = () => $("entry-day").value || App.today();   // bỏ trống ngày = hôm nay
  const score = (side) => { const v = $("score-" + side).value; return /^\d{1,2}$/.test(v) ? Number(v) : null; };
  const reveal = (node) => node.scrollIntoView({ behavior: "smooth", block: "center" });

  // Form đổi nghĩa là một trận khác, nên cần mã mới (trừ khi đang sửa trận cũ).
  function changed() { if (!s.editing) s.matchId = App.newId(); render(); }

  function toggle(id) {
    const { teams, mode } = s;
    const side = teams.a.includes(id) ? "a" : teams.b.includes(id) ? "b" : null;
    if (side) teams[side] = teams[side].filter((x) => x !== id);
    else if (teams.a.length < mode) teams.a.push(id);
    else if (teams.b.length < mode) teams.b.push(id);
    else return App.toast("Đã đủ người. Chạm người đã chọn để bỏ.");
    changed();
    if (!side && teams.a.length === mode && teams.b.length === mode && score("a") == null) reveal($("winners"));
  }

  function problem() {
    if (s.teams.a.length < s.mode || s.teams.b.length < s.mode) return `Chọn đủ ${s.mode * 2} người`;
    if (day() > App.today()) return "Ngày đánh ở tương lai";
    const a = score("a"), b = score("b");
    if (a == null || b == null) return "Nhập tỉ số";
    if (a === b) return "Tỉ số không được hòa";
    return "";
  }

  // Đội thua chỉ kém 1 điểm chạm thì phải hơn 2 điểm: 20 thua 22, 10 thua 12.
  function setLoser(n) {
    $("score-" + s.winner).value = n === s.target - 1 && n > 0 ? s.target + 1 : s.target;
    $("score-" + other(s.winner)).value = n;
    changed();
  }
  function setTarget(n) {
    s.target = n;
    App.local.set("caulong-target", n);
    if (s.winner) {
      const loser = score(other(s.winner));
      if (loser != null && loser < n) return setLoser(loser);
      $("score-" + s.winner).value = n;
      $("score-" + other(s.winner)).value = "";
    }
    changed();
  }

  function render() {
    const { state } = App;
    $("entry-title").hidden = !s.editing;
    document.querySelectorAll("[data-mode]").forEach((b) => b.setAttribute("aria-pressed", String(+b.dataset.mode === s.mode)));

    for (const side of ["a", "b"]) {
      $("team-" + side).replaceChildren(...Array.from({ length: s.mode }, (_, i) => {
        const id = s.teams[side][i];
        return id ? h("button", { type: "button", class: "slot filled", onclick: () => toggle(id) }, App.nameOf(id))
          : h("span", { class: "slot" }, "Trống");
      }));
    }

    const chosen = [...s.teams.a, ...s.teams.b];
    const list = state.members.filter((m) => m.active || chosen.includes(m.id)).sort((x, y) => App.collator.compare(x.name, y.name));
    $("players").replaceChildren(...list.map((m) => {
      const side = s.teams.a.includes(m.id) ? "a" : s.teams.b.includes(m.id) ? "b" : "";
      return h("button", { type: "button", class: "player " + side, "aria-pressed": String(!!side), onclick: () => toggle(m.id) },
        m.name, side && h("small", {}, "Đội " + side.toUpperCase()));
    }), ...(list.length ? [] : [h("p", { class: "empty" }, "Chưa có thành viên. Thêm ở cuối tab Tổng quan.")]));

    $("targets").replaceChildren(...TARGETS.map((n) =>
      h("button", { type: "button", "aria-pressed": String(n === s.target), onclick: () => { $("target-other").value = ""; setTarget(n); } }, String(n))));
    if (!TARGETS.includes(s.target) && document.activeElement !== $("target-other")) $("target-other").value = s.target;

    document.querySelectorAll("[data-winner]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.winner === s.winner)));
    const quick = s.winner && s.target <= 31;
    $("loser-picker").hidden = !quick;
    if (quick) {
      const now = score(other(s.winner));
      $("loser-grid").replaceChildren(...Array.from({ length: s.target }, (_, n) =>
        h("button", { type: "button", "aria-pressed": String(n === now), onclick: () => setLoser(n) }, String(n))));
    }

    const why = problem(), save = $("save");
    save.textContent = !state.user ? "Đăng nhập để lưu" : s.saving ? "Đang lưu…" : why || (s.editing ? "Lưu thay đổi" : "Lưu trận");
    save.disabled = !!state.user && (s.saving || !!why);

    const d = day(), isToday = d === App.today();
    const matches = stats.chronological(state.matches.filter((m) => m.day === d)).reverse();
    $("day-title").textContent = `${isToday ? "Trận hôm nay" : "Trận ngày " + App.fullDay(d)} (${matches.length})`;
    $("day-matches").replaceChildren(...matches.map((m) => App.matchRow(m, h("div", { class: "actions" },
      h("button", { type: "button", onclick: () => edit(m) }, "Sửa"),
      h("button", { type: "button", onclick: () => remove(m) }, "Xóa")))),
      ...(matches.length ? [] : [h("li", { class: "empty" }, "Chưa có trận nào.")]));
  }

  function reset() {
    s.teams = { a: [], b: [] };
    s.winner = s.editing = null;
    s.matchId = App.newId();
    $("score-a").value = $("score-b").value = "";
  }

  function edit(m) {
    if (!App.state.user) return $("login").showModal();
    s.editing = s.matchId = m.id;
    s.mode = stats.isDouble(m) ? 2 : 1;
    s.teams = { a: stats.sideA(m), b: stats.sideB(m) };
    s.winner = null;
    $("score-a").value = m.score_a;
    $("score-b").value = m.score_b;
    render();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function remove(m) {
    if (!App.state.user) return $("login").showModal();
    if (!confirm(`Xóa trận ${App.names(stats.sideA(m))} ${m.score_a}–${m.score_b} ${App.names(stats.sideB(m))}?`)) return;
    if (await App.write(() => App.store.deleteMatch(m.id), "Đã xóa trận") && s.editing === m.id) { reset(); render(); }
  }

  async function save() {
    if (!App.state.user) return $("login").showModal();
    if (s.saving || problem()) return;
    const [a1, a2 = null] = s.teams.a, [b1, b2 = null] = s.teams.b;
    const match = { id: s.matchId, a1, a2, b1, b2, score_a: score("a"), score_b: score("b") };
    const editing = s.editing, date = day();
    s.saving = true;
    $("view-entry").inert = true;
    render();
    const ok = await App.write(() => (editing ? App.store.updateMatch(date, match) : App.store.addMatch(date, match)),
      `Đã lưu ${match.score_a}–${match.score_b}`);
    s.saving = false;
    $("view-entry").inert = false;
    if (ok) { reset(); navigator.vibrate?.(50); window.scrollTo({ top: 0, behavior: "smooth" }); }
    render();
  }

  function init() {
    $("entry-day").value = $("entry-day").max = App.today();
    $("entry-day").onchange = () => { s.dayPicked = !!$("entry-day").value && day() !== App.today(); changed(); };
    document.querySelectorAll("[data-mode]").forEach((b) => (b.onclick = () => {
      s.mode = +b.dataset.mode;
      App.local.set("caulong-mode", s.mode);
      s.teams = { a: s.teams.a.slice(0, s.mode), b: s.teams.b.slice(0, s.mode) };
      changed();
    }));
    $("target-other").oninput = (e) => {
      e.target.value = e.target.value.replace(/\D/g, "").slice(0, 2);
      const n = +e.target.value;
      if (n >= 1 && n <= 98) setTarget(n);
    };
    document.querySelectorAll("[data-winner]").forEach((b) => (b.onclick = () => {
      s.winner = b.dataset.winner;
      $("score-" + s.winner).value = s.target;
      $("score-" + other(s.winner)).value = "";
      changed();
      if (s.target <= 31) reveal($("loser-picker")); else $("score-" + other(s.winner)).focus();
    }));
    for (const side of ["a", "b"]) {
      const input = $("score-" + side);
      input.oninput = () => { input.value = input.value.replace(/\D/g, "").slice(0, 2); s.winner = null; changed(); };
      input.onfocus = () => input.select();
    }
    $("entry-cancel").onclick = () => { reset(); render(); };
    $("save").onclick = save;
  }

  App.entry = {
    init,
    render() {
      // App mở qua đêm: ngày mặc định phải chuyển sang hôm nay.
      $("entry-day").max = App.today();
      if (!s.dayPicked && !s.editing && $("entry-day").value !== App.today()) $("entry-day").value = App.today();
      render();
      if ($("bulk").open) App.bulk.render();
    },
  };
})(window.App);
