// Tab Video: đọc playlist bằng trình phát chính thức của YouTube (không cần API key),
// gộp với link gắn tay theo ngày, video mới nhất nằm trên cùng.
(function (App) {
  const { h, $, stats } = App;
  const ID = /^[A-Za-z0-9_-]{11}$/;
  const raw = (window.APP_CONFIG || {}).YOUTUBE_PLAYLIST || "";
  const playlist = /[?&]list=([\w-]+)/.exec(raw)?.[1] || raw.trim();
  let player, ready = false, started = false, fromPlaylist = [], current = null, status = "Đang tải video…";
  let titles = {};
  try { titles = JSON.parse(App.local.get("caulong-titles")) || {}; } catch { /* bỏ qua */ }

  function parseLink(text) {
    const t = text.trim();
    if (ID.test(t)) return t;
    try {
      const u = new URL(/^https?:/.test(t) ? t : "https://" + t), host = u.hostname.replace(/^(www|m)\./, "");
      const id = host === "youtu.be" ? u.pathname.slice(1)
        : host === "youtube.com" ? u.searchParams.get("v") || /^\/(?:live|shorts|embed)\/([^/]+)/.exec(u.pathname)?.[1] : null;
      return ID.test(id || "") ? id : null;
    } catch { return null; }
  }

  // "ngày 27 tháng 11, 2026" hoặc "27/11/2026"
  function parseDay(title) {
    const t = (title || "").normalize("NFC");
    const m = /(\d{1,2})\s*tháng\s*(\d{1,2})\s*,?\s*(?:năm\s*)?(\d{4})/i.exec(t) || /(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/.exec(t);
    if (!m || +m[2] < 1 || +m[2] > 12 || +m[1] < 1 || +m[1] > 31) return null;
    return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  }

  async function fetchTitles(ids) {
    await Promise.all(ids.filter((id) => !titles[id]).map(async (id) => {
      try {
        const r = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent("https://www.youtube.com/watch?v=" + id)}`);
        if (r.ok) titles[id] = (await r.json()).title;
      } catch { /* thiếu tiêu đề thì hiện tên chung */ }
    }));
    App.local.set("caulong-titles", JSON.stringify(titles));
  }

  function items() {
    const list = fromPlaylist.map((id, order) => ({ id, order, day: parseDay(titles[id]) }));
    // Video không ghi ngày thì mượn ngày của video đứng trước trong playlist để xếp chỗ.
    list.forEach((v, i) => (v.sort = v.day || list[i - 1]?.sort || ""));
    for (const row of App.state.videos) {
      const same = list.find((v) => v.id === row.youtube_id);
      if (same) Object.assign(same, { day: row.day, sort: row.day, row });
      else list.push({ id: row.youtube_id, order: 1000, day: row.day, sort: row.day, row });
    }
    list.sort((a, b) => b.sort.localeCompare(a.sort) || b.order - a.order);
    for (const v of list) {
      const same = list.filter((x) => x.day && x.day === v.day);
      const base = v.day ? App.longDay(v.day) : titles[v.id] || "Video cầu lông";
      v.name = same.length > 1 ? `${base}, phần ${same.length - same.indexOf(v)}` : base;
    }
    return list;
  }

  function select(id, play) {
    current = id;
    if (ready) play ? player.loadVideoById(id) : player.cueVideoById(id);
    render();
  }

  function render() {
    const list = items();
    const now = list.find((v) => v.id === current);
    $("video-status").hidden = !!now;
    $("video-status").textContent = status;
    $("video-now").replaceChildren(...(now ? [h("h2", {}, now.name)] : []));
    const dayMatches = now?.day ? stats.chronological(App.state.matches.filter((m) => m.day === now.day)) : [];
    $("video-matches").replaceChildren(...dayMatches.map((m) => App.matchRow(m)));

    $("video-list").replaceChildren(...list.filter((v) => v.id !== current).map((v) => h("li", {},
      h("button", { type: "button", onclick: () => { select(v.id, true); window.scrollTo({ top: 0, behavior: "smooth" }); } },
        h("img", { src: `https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`, alt: "", loading: "lazy", width: 320, height: 180 }), h("span", {}, v.name)),
    )));
    $("video-list-title").hidden = list.length < 2;

    $("video-linked").replaceChildren(...[...App.state.videos].sort((a, b) => b.day.localeCompare(a.day)).map((row) =>
      h("li", {}, h("a", { href: "https://youtu.be/" + row.youtube_id, target: "_blank", rel: "noopener" }, App.longDay(row.day)),
        h("button", { type: "button", onclick: async () => {
          if (!App.state.user) return $("login").showModal();
          if (confirm(`Gỡ link ngày ${App.fullDay(row.day)}?`)) await App.write(() => App.store.deleteVideo(row.id), "Đã gỡ link");
        } }, "Gỡ"))));
  }

  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  function loadApi() {
    return new Promise((resolve, reject) => {
      window.onYouTubeIframeAPIReady = resolve;
      document.head.append(h("script", { src: "https://www.youtube.com/iframe_api", onerror: () => reject(new Error("YouTube API")) }));
      setTimeout(() => reject(new Error("YouTube API quá lâu")), 15000);
    });
  }

  async function start() {
    if (started) return;
    started = true;
    try {
      await loadApi();
      await new Promise((resolve, reject) => {
        player = new YT.Player("player", {
          width: "100%", height: "100%",
          playerVars: { ...(playlist ? { listType: "playlist", list: playlist } : {}), playsinline: 1, rel: 0 },
          events: { onReady: resolve },
        });
        setTimeout(() => reject(new Error("Trình phát quá lâu")), 15000);
      });
      ready = true;
      for (let i = 0; playlist && i < 30 && !fromPlaylist.length; i++) {
        fromPlaylist = player.getPlaylist() || [];
        if (!fromPlaylist.length) await wait(250);
      }
    } catch (e) { console.error(e); }
    await fetchTitles([...fromPlaylist, ...App.state.videos.map((v) => v.youtube_id)]);
    const first = items()[0];
    if (ready && first) select(current || first.id, false);
    else {
      status = ready ? "Chưa có video nào. Thêm video vào playlist hoặc gắn link ở dưới." : "Không tải được YouTube. Kiểm tra mạng rồi tải lại trang.";
      render();
    }
  }

  function init() {
    $("video-day").value = App.today();
    if (playlist) $("playlist-link").href = "https://www.youtube.com/playlist?list=" + encodeURIComponent(playlist);
    else $("playlist-link").hidden = true;
    $("video-form").onsubmit = async (e) => {
      e.preventDefault();
      const id = parseLink($("video-url").value), day = $("video-day").value || App.today();
      if (!id) return App.toast("Link YouTube chưa đúng", true);
      if (await App.write(() => App.store.saveVideo(day, id), "Đã gắn video")) {
        $("video-url").value = "";
        await fetchTitles([id]);
        select(items()[0].id, false);
      }
    };
  }
  App.videos = { init, render() { render(); start(); }, parseLink, parseDay };
})(window.App);
