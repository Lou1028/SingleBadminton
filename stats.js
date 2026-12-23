// Mọi thống kê đều tính lại từ danh sách trận, không lưu riêng ở đâu cả.
(function (App) {
  const START = 1000;   // Elo ban đầu
  const K = 32;         // mức dao động tối đa mỗi trận

  const sideA = (m) => [m.a1, m.a2].filter(Boolean);
  const sideB = (m) => [m.b1, m.b2].filter(Boolean);
  const isDouble = (m) => !!m.a2;

  // Trận nhìn từ phía một người: thắng hay thua, điểm mình, điểm đối thủ.
  function view(m, id) {
    const inA = sideA(m).includes(id);
    if (!inA && !sideB(m).includes(id)) return null;
    const own = inA ? m.score_a : m.score_b, opp = inA ? m.score_b : m.score_a;
    return { match: m, won: own > opp, own, opp, mates: inA ? sideA(m) : sideB(m), rivals: inA ? sideB(m) : sideA(m) };
  }

  const tally = () => ({ games: 0, wins: 0, losses: 0, own: 0, opp: 0, results: [] });
  function add(t, v) {
    t.games++; v.won ? t.wins++ : t.losses++;
    t.own += v.own; t.opp += v.opp; t.results.push(v);
  }

  const chronological = (matches) => [...matches].sort((x, y) =>
    x.day.localeCompare(y.day) || String(x.created_at).localeCompare(String(y.created_at)) || x.id.localeCompare(y.id));

  // Trận đôi: lấy Elo trung bình của đội, hai người cùng cộng hoặc cùng trừ như nhau.
  function eloRun(matches) {
    const elo = new Map(), events = new Map(), steps = [];
    const get = (id) => elo.get(id) ?? START;
    const avg = (ids) => ids.reduce((s, id) => s + get(id), 0) / ids.length;
    for (const m of matches) {
      const a = sideA(m), b = sideB(m);
      const expected = 1 / (1 + 10 ** ((avg(b) - avg(a)) / 400));
      const delta = K * ((m.score_a > m.score_b ? 1 : 0) - expected);
      for (const [ids, d] of [[a, delta], [b, -delta]]) {
        for (const id of ids) {
          elo.set(id, get(id) + d);
          if (!events.has(id)) events.set(id, []);
          events.get(id).push({ match: m, delta: d, elo: get(id) });
        }
      }
      steps.push({ match: m, elo: new Map(elo) });
    }
    return { get, events, steps };
  }

  // scope: { format: all|single|double, period: all|month|day, value: "2026-12" | "2026-12-23" }
  function summary(members, matches, scope) {
    const ofFormat = chronological(matches).filter((m) => scope.format === "all" || isDouble(m) === (scope.format === "double"));
    const inPeriod = (m) => scope.period === "all" || m.day.startsWith(scope.value);
    const run = eloRun(ofFormat);
    const scoped = ofFormat.filter(inPeriod);

    const rows = members.map((member) => {
      const t = tally();
      for (const m of scoped) { const v = view(m, member.id); if (v) add(t, v); }
      const events = run.events.get(member.id) || [];
      const gain = events.filter((e) => inPeriod(e.match)).reduce((s, e) => s + e.delta, 0);
      return { member, ...t, diff: t.own - t.opp, elo: run.get(member.id), gain };
    });
    const key = scope.period === "all" ? "elo" : "gain";
    rows.sort((x, y) => (y.games > 0) - (x.games > 0) || y[key] - x[key] || y.wins - x.wins ||
      App.collator.compare(x.member.name, y.member.name));
    rows.forEach((r, i) => (r.rank = r.games ? i + 1 : null));

    // Elo sau từng trận trong kỳ, có thêm điểm xuất phát.
    const steps = run.steps.filter((s) => inPeriod(s.match));
    const first = run.steps.indexOf(steps[0]);
    const journey = steps.length ? [{ match: null, elo: first > 0 ? run.steps[first - 1].elo : new Map() }, ...steps] : [];
    return { rows, matches: scoped, journey, start: START };
  }

  function pairs(matches) {
    const map = new Map();
    for (const m of matches.filter(isDouble)) {
      for (const ids of [sideA(m), sideB(m)]) {
        const key = [...ids].sort().join("+");
        if (!map.has(key)) map.set(key, { ids: [...ids].sort(), ...tally() });
        add(map.get(key), view(m, ids[0]));
      }
    }
    return [...map.values()].map((p) => ({ ...p, diff: p.own - p.opp }))
      .sort((x, y) => y.wins / y.games - x.wins / x.games || y.wins - x.wins || y.diff - x.diff);
  }

  // Các trận a và b đứng hai bên lưới, nhìn từ phía a.
  function headToHead(matches, a, b) {
    const t = tally();
    for (const m of chronological(matches)) {
      const v = view(m, a);
      if (v && v.rivals.includes(b)) add(t, v);
    }
    let streak = 0, best = 0;
    for (const r of t.results) { streak = r.won ? streak + 1 : 0; best = Math.max(best, streak); }
    return { ...t, streak: best };
  }

  function profile(members, matches, id) {
    const all = summary(members, matches, { format: "all", period: "all" });
    const events = eloRun(chronological(matches)).events.get(id) || [];
    const since = App.daysAgo(30);
    const row = all.rows.find((r) => r.member.id === id);
    const of = (double) => { const t = tally(); row.results.filter((v) => isDouble(v.match) === double).forEach((v) => add(t, v)); return t; };
    return {
      row, events, ranked: all.rows.filter((r) => r.games && r.member.active !== false).length,
      peak: Math.max(START, ...events.map((e) => e.elo)),
      last30: events.filter((e) => e.match.day >= since).reduce((s, e) => s + e.delta, 0),
      single: of(false), double: of(true),
    };
  }

  // Mỗi người góp theo trọng số, làm tròn LÊN 1.000đ để không bị thiếu tiền.
  function split(costs, dayMatches) {
    const games = new Map();
    for (const m of dayMatches) for (const id of [...sideA(m), ...sideB(m)]) games.set(id, (games.get(id) || 0) + 1);
    const total = costs.shuttle_count * costs.shuttle_price + costs.court_fee;
    const people = [...new Set([...games.keys(), ...costs.extra])].map((id) => {
      const n = games.get(id) || 0;
      const on = !costs.skipped.includes(id);
      return { id, games: n, on, weight: !on ? 0 : costs.split_mode === "matches" ? n : 1 };
    });
    const sum = people.reduce((s, p) => s + p.weight, 0);
    for (const p of people) p.pay = sum ? Math.ceil((total * p.weight) / (sum * 1000)) * 1000 : 0;
    return { total, people, collected: people.reduce((s, p) => s + p.pay, 0) };
  }

  App.stats = { START, sideA, sideB, isDouble, chronological, summary, pairs, headToHead, profile, split };
})(window.App);
