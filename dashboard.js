// Tab Tổng quan: sân 4 người, bảng xếp hạng, đối đầu, hành trình Elo, lịch sử trận.
(function (App) {
  const { h, $, stats } = App;
  const scope = { format: "all", period: "all", value: "" };
  let table = "people", shownDays = 3;

  // Màu gắn với người (theo thứ tự vào nhóm), không đổi theo thứ hạng.
  const COLORS = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647"];
  App.colorOf = (id) => COLORS[App.state.members.findIndex((m) => m.id === id)] || "#666";
  App.nameOf = (id) => App.state.members.find((m) => m.id === id)?.name ?? "?";
  App.names = (ids) => ids.map(App.nameOf).join(" + ");
  App.avatar = (id, size = "") => {
    const initial = [...App.nameOf(id).trim().split(/\s+/).at(-1)][0] || "?";
    return h("span", { class: "avatar " + size, style: `background:${App.colorOf(id)}`, "aria-hidden": "true" }, initial.toUpperCase());
  };
  App.form = (results, count = 5) => h("span", { class: "form" }, results.slice(-count).map((r) =>
    h("i", { class: r.won ? "win" : "loss", title: `${r.own}–${r.opp}` }, r.won ? "T" : "B")));

  // Một dòng trận, dùng chung cho mọi tab.
  App.matchRow = (m, actions) => {
    const aWins = m.score_a > m.score_b;
    return h("li", { class: "match" },
      h("span", { class: aWins ? "won" : "" }, App.names(stats.sideA(m))),
      h("b", {}, `${m.score_a}–${m.score_b}`),
      h("span", { class: aWins ? "" : "won" }, App.names(stats.sideB(m))),
      actions);
  };

  const visible = (row) => row.member.active !== false || row.games;

  function renderFilters() {
    for (const key of ["period", "format"]) {
      document.querySelectorAll(`[data-${key}]`).forEach((b) =>
        b.setAttribute("aria-pressed", String(b.dataset[key] === scope[key])));
    }
    const select = $("period-value");
    select.hidden = scope.period === "all";
    if (scope.period === "all") return;
    const cut = scope.period === "month" ? 7 : 10;
    const options = [...new Set(App.state.matches.map((m) => m.day.slice(0, cut)))].sort().reverse();
    if (!options.includes(scope.value)) scope.value = options[0] || App.today().slice(0, cut);
    select.replaceChildren(...(options.length ? options : [scope.value]).map((v) =>
      new Option(cut === 7 ? `Tháng ${+v.slice(5)}/${v.slice(0, 4)}` : App.longDay(v), v, false, v === scope.value)));
  }

  function renderCourt(data) {
    const allTime = scope.period === "all";
    const rows = data.rows.filter(visible);
    const box = (r) => h("button", { type: "button", class: "box", onclick: () => App.openProfile(r.member.id),
        "aria-label": `${r.member.name}, xem hồ sơ` },
      h("span", { class: "who" }, App.avatar(r.member.id), h("strong", {}, r.member.name), r.rank && h("em", {}, String(r.rank))),
      h("span", { class: "elo" }, allTime ? String(Math.round(r.elo)) : App.signed(Math.round(r.gain)), h("small", {}, "Elo")),
      h("span", { class: "line" }, r.games ? `${r.wins} thắng, ${r.losses} thua` : "Chưa có trận"),
      App.form(r.results));
    const days = new Set(data.matches.map((m) => m.day));
    const zone = (text) => h("p", { class: "zone" }, text);
    $("court").replaceChildren(
      ...rows.slice(0, 2).map(box),
      zone(`${data.matches.length} trận`),
      h("div", { class: "net", "aria-hidden": "true" }),
      zone(days.size ? `${days.size} buổi, gần nhất ${App.shortDay([...days].sort().at(-1))}` : "Chưa có buổi nào"),
      ...rows.slice(2, 4).map(box));
    $("bench").replaceChildren(...rows.slice(4).map(box));
  }

  function renderTable(data) {
    document.querySelectorAll("[data-table]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.table === table)));
    const people = table === "people";
    const rows = people ? data.rows.filter((r) => r.games) : stats.pairs(data.matches);
    const body = rows.map((r, i) => {
      const name = people
        ? h("button", { type: "button", class: "link", onclick: () => App.openProfile(r.member.id) }, r.member.name)
        : App.names(r.ids);
      return h("tr", {}, h("td", {}, String(i + 1)), h("th", { scope: "row" }, name), h("td", {}, String(r.games)), h("td", {}, String(r.wins)),
        h("td", {}, String(r.losses)), h("td", {}, App.percent(r.wins, r.games)), h("td", {}, App.signed(r.diff)));
    });
    $("ranking").replaceChildren(rows.length
      ? h("table", {}, h("thead", {}, h("tr", {}, ["", people ? "Tên" : "Đội", "Trận", "Thắng", "Thua", "Tỉ lệ", "Hiệu số"].map((t) => h("th", { scope: "col" }, t)))),
        h("tbody", {}, body))
      : h("p", { class: "empty" }, people ? "Chưa có trận nào trong khoảng này." : "Chưa có trận đôi nào trong khoảng này."));
    $("ranking-note").textContent = !people ? "Xếp theo tỉ lệ thắng."
      : scope.period === "all" ? "Xếp theo Elo hiện tại." : "Xếp theo số Elo kiếm được trong khoảng này.";
  }

  function renderMatrix(data) {
    const list = data.rows.filter(visible).map((r) => r.member);
    const cell = (a, b) => {
      if (a.id === b.id) return h("td", { class: "self" });
      const r = stats.headToHead(data.matches, a.id, b.id);
      if (!r.games) return h("td", {}, h("span", { class: "none" }, "–"));
      const cls = r.wins > r.losses ? "win" : r.wins < r.losses ? "loss" : "even";
      return h("td", {}, h("button", { type: "button", class: cls, onclick: () => App.openProfile(a.id, b.id),
        "aria-label": `${a.name} gặp ${b.name}: ${r.wins} thắng, ${r.losses} thua` }, `${r.wins}–${r.losses}`));
    };
    $("matrix").replaceChildren(h("table", {},
      h("thead", {}, h("tr", {}, h("th", {}), list.map((m) => h("th", { scope: "col" }, m.name)))),
      h("tbody", {}, list.map((a) => h("tr", {}, h("th", { scope: "row" }, a.name), list.map((b) => cell(a, b)))))));
  }

  function renderJourney(data) {
    const box = $("journey");
    if (!data.matches.length) return box.replaceChildren(h("p", { class: "empty" }, "Biểu đồ sẽ hiện sau trận đầu tiên."));
    const series = data.rows.filter((r) => r.games).map((r) => ({
      name: r.member.name, color: App.colorOf(r.member.id),
      values: data.journey.map((s) => s.elo.get(r.member.id) ?? data.start),
    }));
    box.replaceChildren(App.lineChart(series, data.journey.map((s) => s.match ? `Sau trận ngày ${App.shortDay(s.match.day)}` : "Trước đó"), { height: 220 }));
  }

  function renderHistory(data) {
    const days = [...new Set(data.matches.map((m) => m.day))].sort().reverse();
    $("history").replaceChildren(...days.slice(0, shownDays).map((day) => {
      const list = data.matches.filter((m) => m.day === day).reverse();
      return h("section", {}, h("h3", {}, App.longDay(day), h("small", {}, `${list.length} trận`)),
        h("ul", { class: "matches" }, list.map((m) => App.matchRow(m))));
    }), ...(days.length ? [] : [h("p", { class: "empty" }, "Chưa có trận nào. Mở tab Nhập điểm để ghi trận đầu tiên.")]));
    $("history-more").hidden = days.length <= shownDays;
  }

  function render() {
    renderFilters();
    const data = stats.summary(App.state.members, App.state.matches, scope);
    renderCourt(data); renderTable(data); renderMatrix(data); renderJourney(data); renderHistory(data);
  }

  function renderMembers() {
    const { members } = App.state;
    $("member-list").replaceChildren(...members.map((m) => {
      const input = h("input", { value: m.name, maxlength: 30, "aria-label": "Tên thành viên" });
      return h("form", { class: m.active ? "" : "off", onsubmit: async (e) => {
        e.preventDefault();
        const name = input.value.trim();
        if (!name) return App.toast("Tên không được để trống", true);
        if (await App.write(() => App.store.saveMember({ id: m.id, name }), "Đã lưu tên")) renderMembers();
      } }, input, h("button", {}, "Lưu"), h("button", { type: "button", onclick: async () => {
        if (await App.write(() => App.store.saveMember({ id: m.id, active: !m.active }), m.active ? `Đã ẩn ${m.name}` : `Đã hiện ${m.name}`)) renderMembers();
      } }, m.active ? "Ẩn" : "Hiện"));
    }));
  }

  function init() {
    for (const key of ["period", "format"]) {
      document.querySelectorAll(`[data-${key}]`).forEach((b) => (b.onclick = () => { scope[key] = b.dataset[key]; render(); }));
    }
    $("period-value").onchange = (e) => { scope.value = e.target.value; render(); };
    document.querySelectorAll("[data-table]").forEach((b) => (b.onclick = () => { table = b.dataset.table; render(); }));
    $("history-more").onclick = () => { shownDays += 5; render(); };
    $("open-members").onclick = () => { renderMembers(); $("members").showModal(); };
    $("member-add").onsubmit = async (e) => {
      e.preventDefault();
      const input = $("member-name"), name = input.value.trim();
      if (!name) return;
      if (await App.write(() => App.store.saveMember({ name }), `Đã thêm ${name}`)) { input.value = ""; renderMembers(); }
    };
  }
  App.dashboard = { init, render };
})(window.App);
