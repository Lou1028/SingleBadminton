// Biểu đồ SVG nhỏ gọn, không dùng thư viện.
(function (App) {
  const { h, svg } = App;

  // series: [{ name, color, values: [số] }], labels: chữ cho từng cột x.
  App.lineChart = function (series, labels, { height = 190, area = false, names = true } = {}) {
    const W = 360, right = names ? 74 : 12, left = 36, top = 12, bottom = 12;
    const values = series.flatMap((s) => s.values);
    let lo = Math.min(...values), hi = Math.max(...values);
    const pad = Math.max(6, (hi - lo) * 0.12);
    lo -= pad; hi += pad;
    const n = labels.length;
    const x = (i) => left + (n > 1 ? (i / (n - 1)) * (W - left - right) : 0);
    const y = (v) => top + ((hi - v) / (hi - lo)) * (height - top - bottom);

    const root = svg("svg", { viewBox: `0 0 ${W} ${height}`, class: "line-chart", role: "img",
      "aria-label": series.map((s) => `${s.name}: ${Math.round(s.values.at(-1))}`).join(", ") });
    const step = [5, 10, 20, 25, 50, 100, 200, 500].find((s) => (hi - lo) / s <= 4) || 1000;
    for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) {
      root.append(svg("line", { x1: left, x2: W - right, y1: y(v), y2: y(v), class: "grid" }),
        svg("text", { x: left - 6, y: y(v) + 4, class: "tick", "text-anchor": "end" }, String(v)));
    }
    for (const s of series) {
      const d = s.values.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join("");
      if (area) root.append(svg("path", { d: `${d}L${x(n - 1)} ${height - bottom}L${left} ${height - bottom}Z`, fill: s.color, opacity: 0.12 }));
      root.append(svg("path", { d, fill: "none", stroke: s.color, "stroke-width": 2, "stroke-linejoin": "round", "stroke-linecap": "round" }),
        svg("circle", { cx: x(n - 1), cy: y(s.values.at(-1)), r: 4.5, fill: s.color, stroke: "#fff", "stroke-width": 2 }));
    }
    if (names) {   // tên ở cuối đường, đẩy ra nếu chồng nhau
      const tags = series.map((s) => ({ s, y: y(s.values.at(-1)) })).sort((a, b) => a.y - b.y);
      tags.forEach((t, i) => { if (i) t.y = Math.max(t.y, tags[i - 1].y + 16); });
      const over = tags.length ? tags.at(-1).y - (height - 8) : 0;
      if (over > 0) for (let i = tags.length - 1, max = height - 8; i >= 0; i--, max -= 16) tags[i].y = Math.min(tags[i].y, max);
      for (const t of tags) {
        const name = t.s.name.length > 8 ? t.s.name.slice(0, 7) + "…" : t.s.name;
        root.append(svg("line", { x1: x(n - 1) + 8, x2: x(n - 1) + 16, y1: t.y, y2: t.y, stroke: t.s.color, "stroke-width": 3 }),
          svg("text", { x: x(n - 1) + 20, y: t.y + 4, class: "tag" }, name));
      }
    }

    const cross = svg("line", { y1: top, y2: height - bottom, class: "cross", visibility: "hidden" });
    root.append(cross);
    const tip = h("div", { class: "tip", hidden: true });
    const box = h("div", { class: "chart", tabindex: 0 }, root, tip);
    let at = n - 1;
    const show = (i) => {
      at = Math.max(0, Math.min(n - 1, i));
      cross.setAttribute("x1", x(at)); cross.setAttribute("x2", x(at));
      cross.setAttribute("visibility", "visible");
      tip.replaceChildren(h("span", {}, labels[at]), ...[...series].sort((a, b) => b.values[at] - a.values[at]).map((s) =>
        h("div", {}, h("i", { style: `background:${s.color}` }), h("b", {}, String(Math.round(s.values[at]))), " ", s.name)));
      tip.hidden = false;
      const px = (x(at) / W) * box.clientWidth;
      tip.style.left = Math.max(0, Math.min(box.clientWidth - tip.offsetWidth, px < box.clientWidth / 2 ? px + 10 : px - tip.offsetWidth - 10)) + "px";
    };
    const hide = () => { tip.hidden = true; cross.setAttribute("visibility", "hidden"); };
    const move = (e) => {
      const r = root.getBoundingClientRect();
      show(Math.round((((e.clientX - r.left) / r.width) * W - left) / (W - left - right) * (n - 1)));
    };
    box.addEventListener("pointermove", move);
    box.addEventListener("pointerdown", move);
    box.addEventListener("pointerleave", hide);
    box.addEventListener("blur", hide);
    box.addEventListener("focus", () => show(at));
    box.addEventListener("keydown", (e) => {
      if (e.key === "ArrowLeft") show(at - 1); else if (e.key === "ArrowRight") show(at + 1);
    });
    return box;
  };

  // Vòng cung thắng / thua.
  App.gauge = function (wins, losses) {
    const total = wins + losses, R = 84, C = 100, from = -130, sweep = 260;
    const point = (deg) => { const a = ((deg - 90) * Math.PI) / 180; return `${(C + R * Math.cos(a)).toFixed(2)} ${(C + R * Math.sin(a)).toFixed(2)}`; };
    const arc = (a, b, cls) => svg("path", { d: `M${point(a)}A${R} ${R} 0 ${b - a > 180 ? 1 : 0} 1 ${point(b)}`, class: cls, fill: "none", "stroke-width": 18 });
    const root = svg("svg", { viewBox: "0 0 200 165", class: "gauge", role: "img", "aria-label": `${wins} thắng, ${losses} thua` });
    if (!total) root.append(arc(from, from + sweep, "none"));
    else {
      const cut = from + (sweep * wins) / total, gap = wins && losses ? 1.5 : 0;
      if (wins) root.append(arc(from, cut - gap, "win"));
      if (losses) root.append(arc(cut + gap, from + sweep, "loss"));
    }
    root.append(svg("text", { x: C, y: 112, class: "big", "text-anchor": "middle" }, `${wins}–${losses}`),
      svg("text", { x: C, y: 136, class: "small", "text-anchor": "middle" }, "thắng – thua"));
    return root;
  };
})(window.App);
