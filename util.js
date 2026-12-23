// Tiện ích dùng chung: tạo phần tử, định dạng ngày, thông báo.
window.App = window.App || {};
(function (App) {
  function fill(node, props, children) {
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue;
      if (k.startsWith("on")) node.addEventListener(k.slice(2), v);
      else if (k === "style") node.style.cssText = v;
      else node.setAttribute(k, v === true ? "" : v);
    }
    node.append(...children.flat().filter((c) => c != null && c !== false));
    return node;
  }
  // Nội dung luôn đi qua text node nên tên thành viên không thể chèn HTML.
  App.h = (tag, props, ...children) => fill(document.createElement(tag), props, children);
  App.svg = (tag, props, ...children) =>
    fill(document.createElementNS("http://www.w3.org/2000/svg", tag), props, children);
  App.$ = (id) => document.getElementById(id);

  App.newId = () => {
    if (crypto.randomUUID) return crypto.randomUUID();
    return "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) =>
      (+c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (+c / 4)))).toString(16));
  };

  // Ngày theo giờ trên máy, dạng YYYY-MM-DD (không dùng UTC để khỏi lệch ngày buổi sáng).
  App.isoDay = (d) => {
    const p = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  };
  App.today = () => App.isoDay(new Date());
  App.daysAgo = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return App.isoDay(d); };
  App.shortDay = (day) => { const [, m, d] = day.split("-"); return `${+d}/${+m}`; };
  App.fullDay = (day) => { const [y, m, d] = day.split("-"); return `${+d}/${+m}/${y}`; };
  App.longDay = (day) => {
    const [y, m, d] = day.split("-").map(Number);
    return new Date(y, m - 1, d).toLocaleDateString("vi-VN", { weekday: "long" }) + ", " + App.fullDay(day);
  };

  App.money = (n) => n.toLocaleString("vi-VN") + "đ";
  App.signed = (n) => (n > 0 ? "+" : n < 0 ? "−" : "") + Math.abs(n);
  App.percent = (w, n) => (n ? Math.round((w / n) * 100) + "%" : "–");
  App.collator = new Intl.Collator("vi");

  App.local = {
    get(key) { try { return localStorage.getItem(key); } catch { return null; } },
    set(key, value) { try { localStorage.setItem(key, value); } catch { /* chế độ riêng tư */ } },
  };

  let timer;
  App.toast = (message, isError) => {
    const t = App.$("toast");
    // Dialog nằm ở lớp trên cùng, nên thông báo phải nằm trong dialog đang mở.
    (document.querySelector("dialog[open]") || document.body).append(t);
    t.textContent = message;
    t.className = "show" + (isError ? " error" : "");
    clearTimeout(timer);
    timer = setTimeout(() => (t.className = ""), isError ? 5000 : 2500);
  };

  // Bọc thao tác ghi: đòi đăng nhập, báo lỗi dễ hiểu, xong thì tải lại.
  App.write = async (action, done) => {
    if (!App.state.user) { App.$("login").showModal(); return false; }
    try {
      await action();
    } catch (e) {
      console.error(e);
      App.toast(App.isMissingSchema(e)
        ? "Supabase chưa nâng cấp. Chạy lại file supabase/schema.sql."
        : "Chưa lưu được. Kiểm tra mạng rồi thử lại.", true);
      return false;
    }
    if (done) App.toast(done);
    await App.refresh();
    return true;
  };
  App.isMissingSchema = (e) => ["42703", "42P01", "PGRST204", "PGRST205"].includes(e?.code);
})(window.App);
