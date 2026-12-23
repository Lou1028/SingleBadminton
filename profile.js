// Hồ sơ một người: Elo, thành tích đơn / đôi, phong độ, đối đầu từng đối thủ.
(function (App) {
  const { h, $, stats } = App;
  let current = null, rival = null;

  const tile = (label, value, note) => h("div", { class: "tile" }, h("span", {}, label), h("b", {}, value), note && h("small", {}, note));

  function versus(id) {
    const { members, matches } = App.state;
    const rivals = members.filter((m) => m.id !== id)
      .map((m) => ({ m, r: stats.headToHead(matches, id, m.id) })).filter((x) => x.r.games);
    if (!rivals.length) return h("p", { class: "empty" }, "Chưa gặp đối thủ nào.");
    let i = Math.max(0, rivals.findIndex((x) => x.m.id === rival));
    const { m, r } = rivals[i];
    const go = (step) => () => { rival = rivals[(i + step + rivals.length) % rivals.length].m.id; box.replaceWith(versus(id)); };
    const last = r.results.slice(-5);
    const box = h("div", { class: "versus" },
      h("div", { class: "duel" },
        h("div", {}, App.avatar(id, "mid"), h("strong", {}, App.nameOf(id))),
        App.gauge(r.wins, r.losses),
        h("div", {}, App.avatar(m.id, "mid"), h("strong", {}, m.name))),
      rivals.length > 1 && h("div", { class: "pager" },
        h("button", { type: "button", onclick: go(-1), "aria-label": "Đối thủ trước" }, "‹"),
        h("span", {}, `Đối thủ ${i + 1}/${rivals.length}`),
        h("button", { type: "button", onclick: go(1), "aria-label": "Đối thủ sau" }, "›")),
      h("div", { class: "tiles" },
        tile("Tỉ lệ thắng", App.percent(r.wins, r.games)),
        tile("Điểm ghi / thua", `${r.own}/${r.opp}`),
        tile("Chuỗi thắng dài nhất", String(r.streak))),
      h("h4", {}, `${last.length} trận gần nhất, cũ đến mới`),
      h("div", { class: "last" }, last.map((v) => h("div", { class: v.won ? "win" : "loss" }, h("b", {}, v.won ? "Thắng" : "Thua"), `${v.own}–${v.opp}`))),
      h("p", { class: "note" }, "Tính cả trận đơn và trận đôi mà hai người đứng ở hai bên lưới."));
    return box;
  }

  function render() {
    if (!current || !App.state.members.some((m) => m.id === current)) return;
    const p = stats.profile(App.state.members, App.state.matches, current);
    const { row } = p, elo = Math.round(row.elo);
    const parts = [
      h("header", { class: "profile-head" }, App.avatar(current, "big"),
        h("div", {}, h("h2", { id: "profile-name" }, row.member.name), h("p", {}, row.rank ? `Hạng ${row.rank} trên ${p.ranked}` : "Chưa xếp hạng")),
        h("button", { type: "button", class: "close", "aria-label": "Đóng", onclick: () => $("profile").close() }, "×")),
      h("div", { class: "tiles" }, tile("Elo hiện tại", String(elo)), tile("Cao nhất", String(Math.round(p.peak))),
        tile("30 ngày qua", App.signed(Math.round(p.last30)))),
    ];
    if (row.games) {
      const last = p.events.slice(-12), before = last[0].elo - last[0].delta;
      const change = elo - Math.round(before);
      const rate = (t) => (t.games ? `${t.games} trận, thắng ${App.percent(t.wins, t.games)}` : "Chưa có trận");
      parts.push(
        h("section", {}, h("h3", {}, "Hành trình Elo", h("small", { class: change >= 0 ? "up" : "down" }, `${App.signed(change)} sau ${last.length} trận gần nhất`)),
          App.lineChart([{ name: row.member.name, color: App.colorOf(current), values: [before, ...last.map((e) => e.elo)] }],
            ["Trước đó", ...last.map((e) => `Ngày ${App.shortDay(e.match.day)}, ${App.signed(Math.round(e.delta))}`)], { height: 150, area: true, names: false })),
        h("section", {}, h("h3", {}, "Thành tích", h("small", {}, `${row.games} trận, thắng ${App.percent(row.wins, row.games)}`)),
          h("div", { class: "tiles two" }, tile("Đánh đơn", `${p.single.wins}–${p.single.losses}`, rate(p.single)),
            tile("Đánh đôi", `${p.double.wins}–${p.double.losses}`, rate(p.double))),
          h("p", { class: "recent" }, "Phong độ, cũ đến mới ", App.form(row.results, 10))),
        h("section", {}, h("h3", {}, "Đối đầu"), versus(current)));
    } else parts.push(h("p", { class: "empty" }, "Chưa đánh trận nào."));
    $("profile-body").replaceChildren(...parts);
  }

  App.openProfile = (id, against = null) => {
    current = id; rival = against;
    render();
    const d = $("profile");
    if (!d.open) d.showModal();
    d.scrollTop = 0;
    if (against) d.querySelector(".versus")?.scrollIntoView({ block: "center" });
  };
  App.profile = {
    init() { $("profile").addEventListener("close", () => (current = null)); },
    render,
  };
})(window.App);
