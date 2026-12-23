// Tab Chi phí: tiền cầu, tiền sân, chia tiền và lịch sử từng ngày.
(function (App) {
  const { h, $, stats, money } = App;
  const LIMITS = { shuttle_count: 999, shuttle_price: 10000000, court_fee: 100000000 };
  const blank = () => ({ shuttle_count: 0, shuttle_price: 0, court_fee: 0, split_mode: "equal", skipped: [], extra: [] });
  let costs = blank(), dirty = false, saving = false, shown = "";

  const day = () => $("money-day").value || App.today();
  const saved = (d) => App.state.sessions.find((x) => x.day === d);
  const matchesOf = (d) => App.state.matches.filter((m) => m.day === d);
  const showNumber = (key) => ($(key).value = costs[key] ? costs[key].toLocaleString("vi-VN") : "");

  function load() {
    costs = blank();
    const row = saved(day());
    if (row) for (const key of Object.keys(costs)) costs[key] = row[key];
    if (!costs.shuttle_price) {   // gợi ý giá của buổi gần nhất
      costs.shuttle_price = [...App.state.sessions].sort((a, b) => b.day.localeCompare(a.day)).find((x) => x.shuttle_price)?.shuttle_price || 0;
    }
    Object.keys(LIMITS).forEach(showNumber);
    dirty = false;
    shown = day();
  }

  function open(d) {
    if (dirty && !confirm("Buổi này chưa lưu. Bỏ thay đổi?")) { $("money-day").value = shown; return; }
    $("money-day").value = d;
    load();
    render();
  }

  function change(edit) { edit(); dirty = true; render(); }

  function toggle(p) {
    change(() => {
      if (!p.games) costs.extra = costs.extra.filter((x) => x !== p.id);
      else if (p.on) costs.skipped = [...costs.skipped, p.id];
      else costs.skipped = costs.skipped.filter((x) => x !== p.id);
    });
  }

  function render() {
    document.querySelectorAll("[data-split]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.split === costs.split_mode)));
    const result = stats.split(costs, matchesOf(day()));
    const people = result.people.sort((a, b) => App.collator.compare(App.nameOf(a.id), App.nameOf(b.id)));

    $("payers").replaceChildren(...people.map((p) =>
      h("button", { type: "button", class: "payer" + (p.on ? " on" : ""), "aria-pressed": String(p.on), onclick: () => toggle(p) },
        App.avatar(p.id), h("span", {}, App.nameOf(p.id), h("small", {}, `${p.games} trận`)), h("b", {}, p.on ? money(p.pay) : "Không tính"))),
      ...(people.length ? [] : [h("p", { class: "empty" }, "Ngày này chưa có trận. Thêm người góp tiền ở dưới.")]));

    const add = $("add-payer"), listed = people.map((p) => p.id);
    const rest = App.state.members.filter((m) => m.active && !listed.includes(m.id));
    add.replaceChildren(new Option("Thêm người không đánh trận nào", ""), ...rest.map((m) => new Option(m.name, m.id)));
    add.hidden = costs.split_mode === "matches" || !rest.length;

    $("money-total").textContent = money(result.total);
    $("money-extra").textContent = result.collected > result.total
      ? `Thu ${money(result.collected)}, dư ${money(result.collected - result.total)} do làm tròn lên 1.000đ.` : "";
    $("money-save").textContent = !App.state.user ? "Đăng nhập để lưu" : saving ? "Đang lưu…" : "Lưu chi phí";
    $("money-save").disabled = saving;
    $("money-copy").disabled = !result.collected;

    const past = App.state.sessions.map((x) => ({ x, r: stats.split(x, matchesOf(x.day)) }))
      .filter((v) => v.r.total).sort((a, b) => b.x.day.localeCompare(a.x.day));
    $("money-history").replaceChildren(...past.map(({ x, r }) => {
      const pays = [...new Set(r.people.filter((p) => p.pay).map((p) => p.pay))].sort((a, b) => a - b);
      const each = !pays.length ? "chưa chia" : pays.length === 1 ? `${money(pays[0])} mỗi người` : `${money(pays[0])} đến ${money(pays.at(-1))}`;
      return h("button", { type: "button", "aria-current": x.day === day() ? "date" : null,
        onclick: () => { open(x.day); window.scrollTo({ top: 0, behavior: "smooth" }); } },
        h("span", {}, App.longDay(x.day), h("small", {}, `${x.shuttle_count} quả cầu, ${each}`)), h("b", {}, money(r.total)));
    }), ...(past.length ? [] : [h("p", { class: "empty" }, "Chưa lưu chi phí buổi nào.")]));
    $("money-sum").textContent = past.length ? `${past.length} buổi, tổng ${money(past.reduce((t, v) => t + v.r.total, 0))}` : "";
  }

  async function save() {
    if (!App.state.user) return $("login").showModal();
    saving = true;
    render();
    const wasDirty = dirty;
    dirty = false;                       // để lần tải lại sau khi lưu nhận dữ liệu mới
    const ok = await App.write(() => App.store.saveCosts(day(), costs), "Đã lưu chi phí");
    if (!ok) dirty = wasDirty;
    saving = false;
    render();
  }

  async function copy() {
    const r = stats.split(costs, matchesOf(day())), parts = [];
    if (costs.shuttle_count && costs.shuttle_price) parts.push(`${costs.shuttle_count} quả × ${money(costs.shuttle_price)}`);
    if (costs.court_fee) parts.push(`sân ${money(costs.court_fee)}`);
    const text = [`Tiền cầu ${App.fullDay(day())}`, `${parts.join(" + ")} = ${money(r.total)}`,
      ...r.people.filter((p) => p.pay).map((p) => `- ${App.nameOf(p.id)}: ${money(p.pay)}`)].join("\n");
    try { await navigator.clipboard.writeText(text); App.toast("Đã sao chép, dán vào Zalo là được"); }
    catch { prompt("Sao chép nội dung này:", text); }
  }

  function init() {
    $("money-day").value = App.today();
    $("money-day").onchange = () => open(day());
    for (const key of Object.keys(LIMITS)) {
      $(key).oninput = () => change(() => {
        costs[key] = Math.min(LIMITS[key], Number($(key).value.replace(/\D/g, "").slice(0, 9)) || 0);
        showNumber(key);
      });
    }
    document.querySelectorAll("[data-split]").forEach((b) => (b.onclick = () => change(() => (costs.split_mode = b.dataset.split))));
    $("add-payer").onchange = (e) => {
      const id = e.target.value;
      if (id) change(() => { costs.extra = [...costs.extra, id]; costs.skipped = costs.skipped.filter((x) => x !== id); });
    };
    $("money-save").onclick = save;
    $("money-copy").onclick = copy;
  }
  // Không ghi đè số đang gõ dở khi máy khác cập nhật.
  App.moneyTab = { init, render() { if (!dirty) load(); render(); } };
})(window.App);
