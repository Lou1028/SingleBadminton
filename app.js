// Khởi động, chuyển tab, đăng nhập, tải lại dữ liệu.
(function (App) {
  const { $, h } = App;
  App.state = { members: [], matches: [], sessions: [], videos: [], user: null, needsUpgrade: false };
  const tabs = { "tong-quan": App.dashboard, "nhap-diem": App.entry, "chi-phi": App.moneyTab, video: App.videos };
  const VIEWS = { "tong-quan": "view-dashboard", "nhap-diem": "view-entry", "chi-phi": "view-money", video: "view-video" };
  let tab = "tong-quan", ticket = 0, loaded = false;

  function render() {
    $("account").textContent = App.store.demo ? "Chạy thử" : App.state.user ? "Đăng xuất" : "Đăng nhập";
    $("account").disabled = App.store.demo;
    $("upgrade-note").hidden = !App.state.needsUpgrade;
    if (!loaded) return;
    tabs[tab].render();
    if ($("profile").open) App.profile.render();
  }

  function openTab() {
    const name = location.hash.slice(1);
    const next = tabs[name] ? name : "tong-quan";
    const moved = next !== tab;
    tab = next;
    for (const [key, view] of Object.entries(VIEWS)) $(view).hidden = key !== tab;
    document.querySelectorAll("nav a").forEach((a) =>
      a.hash === "#" + tab ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
    document.body.dataset.tab = tab;
    if (moved) window.scrollTo(0, 0);
    render();
  }

  App.refresh = async () => {
    const mine = ++ticket;
    try {
      const data = await App.store.load();
      if (mine !== ticket) return;      // đã có lần tải mới hơn
      Object.assign(App.state, data);
      loaded = true;
      $("load-error").hidden = true;
    } catch (e) {
      console.error(e);
      if (mine !== ticket) return;
      $("load-error").hidden = false;
    }
    render();
  };

  function bindLogin() {
    $("account").onclick = async () => {
      if (!App.state.user) return $("login").showModal();
      if (!confirm("Đăng xuất?")) return;
      try { await App.store.signOut(); } catch (e) { console.error(e); App.toast("Chưa đăng xuất được. Kiểm tra mạng.", true); }
    };
    $("login-form").onsubmit = async (e) => {
      e.preventDefault();
      $("login-error").textContent = "";
      try {
        await App.store.signIn($("email").value.trim(), $("password").value);
        $("password").value = "";
        $("login").close();
      } catch (err) {
        console.error(err);
        $("login-error").textContent = "Đăng nhập không được. Kiểm tra email, mật khẩu và mạng.";
      }
    };
    document.querySelectorAll("dialog").forEach((d) => {
      d.addEventListener("click", (e) => { if (e.target === d || e.target.closest("[data-close]")) d.close(); });
    });
  }

  async function start() {
    try { App.store = App.createStore(); } catch (e) {
      document.querySelector("main").replaceChildren(h("p", { class: "alert" }, e.message));
      return;
    }
    $("demo-note").hidden = !App.store.demo;
    for (const t of [App.dashboard, App.profile, App.entry, App.bulk, App.moneyTab, App.videos]) t.init();
    bindLogin();
    window.addEventListener("hashchange", openTab);
    $("retry").onclick = App.refresh;
    App.store.onAuthChange((user) => { App.state.user = user; render(); });
    try { App.state.user = await App.store.getUser(); } catch (e) { console.error(e); }
    openTab();
    await App.refresh();

    let timer;
    App.store.onChange(() => { clearTimeout(timer); timer = setTimeout(App.refresh, 400); });
    document.addEventListener("visibilitychange", () => { if (!document.hidden) App.refresh(); });
  }
  start();
})(window.App);
