// Nhập nhiều trận một lần từ chữ dán vào hoặc file .txt. Mỗi dòng một trận: "Khoa Lương 21-19 Huy Quân".
(function (App) {
  const { h, $, stats } = App;
  let cache = { text: null, day: null, members: null, rows: [] }, progress = "";

  const key = (s) => s.normalize("NFC").toLowerCase().trim().replace(/\s+/g, " ");
  const bare = (s) => key(s).normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/g, "d");

  // Khớp đúng dấu trước; không có thì cho gõ không dấu, miễn là chỉ trúng một người.
  function find(name) {
    for (const norm of [key, bare]) {
      const hits = App.state.members.filter((m) => norm(m.name) === norm(name));
      if (hits.length === 1) return hits[0].id;
      if (hits.length > 1) return null;
    }
    return null;
  }

  // "Lương+Khoa" hoặc "Lương Khoa". Tên có dấu cách vẫn được, nếu chỉ có một cách hiểu.
  function team(text) {
    let options;
    if (/[+,&]/.test(text)) options = [text.split(/[+,&]/)];
    else {
      const words = text.trim().split(/\s+/);
      options = [[text], ...words.slice(1).map((_, i) => [words.slice(0, i + 1).join(" "), words.slice(i + 1).join(" ")])];
    }
    const found = options.filter((o) => o.length <= 2).map((o) => o.map(find)).filter((ids) => ids.every(Boolean));
    if (found.length === 1) return found[0];
    throw new Error(found.length ? `"${text}" hiểu được nhiều cách, hãy viết dạng Tên+Tên` : `Không rõ người chơi "${text}"`);
  }

  // 23/12, 23/12/2026 hoặc 2026-12-23. Thiếu năm thì lấy lần gần nhất đã qua.
  function date(line) {
    const text = line.replace(/^ngày\s+/i, "").replace(/:$/, "").trim();
    const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text), vn = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?$/.exec(text);
    if (!iso && !vn) return null;
    const [d, m, y] = iso ? [+iso[3], +iso[2], +iso[1]] : [+vn[1], +vn[2], +vn[3] || 0];
    const make = (year) => {
      const t = new Date(year, m - 1, d);
      if (t.getMonth() !== m - 1 || t.getDate() !== d) throw new Error("Ngày không có thật");
      return App.isoDay(t);
    };
    const now = new Date().getFullYear();
    let day = make(y || now);
    if (!y && day > App.today()) day = make(now - 1);
    if (day > App.today()) throw new Error("Ngày ở tương lai");
    return day;
  }

  function match(line) {
    const p = /^(.+?)\s+(\d{1,2})\s*[-–—:]\s*(\d{1,2})\s+(.+)$/.exec(line);
    if (!p) throw new Error("Không đúng dạng: Đội A 21-19 Đội B");
    const a = team(p[1]), b = team(p[4]);
    if (a.length !== b.length) throw new Error("Hai đội không cùng số người");
    if (new Set([...a, ...b]).size !== a.length * 2) throw new Error("Một người bị ghi hai lần");
    if (+p[2] === +p[3]) throw new Error("Tỉ số không được hòa");
    return { id: App.newId(), a1: a[0], a2: a[1] ?? null, b1: b[0], b2: b[1] ?? null, score_a: +p[2], score_b: +p[3] };
  }

  function parse(text, day) {
    const rows = [];
    text.replace(/^\uFEFF/, "").split(/\r?\n/).forEach((raw, i) => {
      const line = raw.trim();
      if (!line || line.startsWith("#")) return;
      try {
        const d = date(line);
        if (d) { day = d; return; }
        if (!day) throw new Error("Dòng ngày phía trên bị sai");
        rows.push({ line, day, match: match(line) });
      } catch (e) {
        // Ngày sai thì không được lưu các trận bên dưới vào ngày trước đó.
        if (/^(ngày\s|[\d/-]+:?$)/i.test(line)) day = null;
        rows.push({ line, error: `Dòng ${i + 1}: ${e.message}` });
      }
    });
    return rows;
  }

  // Cùng ngày, cùng người, cùng tỉ số, không kể đội nào ghi trước.
  const sign = (day, m) => [[stats.sideA(m), m.score_a], [stats.sideB(m), m.score_b]]
    .map(([ids, score]) => [...ids].sort().join("+") + ":" + score).sort().join("|") + "@" + day;

  function plan() {
    const text = $("bulk-text").value, day = $("entry-day").value || App.today();
    const members = JSON.stringify(App.state.members);
    // Giữ nguyên mã trận khi chữ chưa đổi, để bấm lưu lại sau khi rớt mạng không bị trùng.
    if (cache.text !== text || cache.day !== day || cache.members !== members) cache = { text, day, members, rows: parse(text, day) };
    const have = new Map();
    for (const m of App.state.matches) { const s = sign(m.day, m); have.set(s, (have.get(s) || 0) + 1); }
    return cache.rows.map((r) => {
      if (r.error) return r;
      const s = sign(r.day, r.match), left = have.get(s) || 0;
      if (left) have.set(s, left - 1);
      return { ...r, exists: left > 0 };
    });
  }

  function render() {
    const rows = plan(), errors = rows.filter((r) => r.error), fresh = rows.filter((r) => !r.error && !r.exists);
    const old = rows.length - errors.length - fresh.length;
    $("bulk-summary").textContent = rows.length
      ? [`${fresh.length} trận mới`, old && `${old} trận đã có, bỏ qua`, errors.length && `${errors.length} dòng lỗi`].filter(Boolean).join(" · ") : "";
    let day = null;
    $("bulk-preview").replaceChildren(...[...errors, ...rows.filter((r) => !r.error)].flatMap((r) => {
      if (r.error) return [h("li", { class: "bad" }, r.error, h("small", {}, r.line))];
      const m = r.match, head = r.day !== day && h("li", { class: "day" }, App.fullDay(r.day));
      day = r.day;
      return [head, h("li", { class: r.exists ? "old" : "" },
        `${App.names(stats.sideA(m))} ${m.score_a}–${m.score_b} ${App.names(stats.sideB(m))}`, r.exists && h("small", {}, "Đã có"))].filter(Boolean);
    }));
    const save = $("bulk-save");
    save.textContent = progress || (!App.state.user ? "Đăng nhập để lưu"
      : errors.length ? "Sửa dòng lỗi để lưu" : fresh.length ? `Lưu ${fresh.length} trận` : "Chưa có trận mới");
    save.disabled = !!progress || (!!App.state.user && (!!errors.length || !fresh.length));
    $("bulk-text").disabled = $("bulk-file").disabled = !!progress;
  }

  async function save() {
    if (!App.state.user) return $("login").showModal();
    const rows = plan(), fresh = rows.filter((r) => !r.error && !r.exists);
    if (progress || !fresh.length || rows.some((r) => r.error)) return;
    // Lưu lần lượt: thứ tự trận trong ngày ảnh hưởng tới Elo.
    const ok = await App.write(async () => {
      for (const [i, r] of fresh.entries()) {
        progress = `Đang lưu ${i + 1}/${fresh.length}…`;
        render();
        await App.store.addMatch(r.day, r.match);
      }
    }, `Đã lưu ${fresh.length} trận`);
    if (ok) { $("bulk-text").value = ""; $("bulk").close(); } else await App.refresh();   // hiện đúng phần đã lưu được
    progress = "";
    render();
  }

  App.bulk = {
    render,
    init() {
      $("bulk-open").onclick = () => { $("bulk").showModal(); render(); };
      $("bulk-text").oninput = render;
      $("bulk-file").onchange = async (e) => {
        const file = e.target.files[0];
        e.target.value = "";
        if (!file) return;
        $("bulk-text").value = await file.text();
        render();
      };
      $("bulk-save").onclick = save;
    },
  };
})(window.App);
