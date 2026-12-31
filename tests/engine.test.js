// レース計算の検算。画面は使わない。
const assert = require('assert'), K = require('../engine.js'), RUNS = 5000;
const win = {}, ret = {}; for (const t in K.TYPES) ret[t] = [0, 0];
for (let s = 1; s <= RUNS; s++) {
  const r = K.makeRace(s * 101, s % 12), x = K.runRace(r);
  r.p.forEach((p, i) => { const b = win[Math.floor(p * 10)] ||= [0, 0, 0]; b[0]++; b[1] += p; b[2] += x.order[0] === i + 1; });
  for (const t in K.TYPES) for (const k in r.pub[t]) { ret[t][0] += r.pub[t][k]; ret[t][1] += r.pub[t][k] * (x.pay[t][k] || 0); }
  for (const c of K.CPUS) { const b = K.cpuBets(r, c.kind, 50000, 5, 1); assert(b.length && K.stake(b) <= 50000, 'CPUの購入額'); }
  if (s % 200 === 0) for (let h = 0; h < K.N; h++) {
    let prev = 0; for (let t = 0; t < x.T[h] + 3; t += .25) { const v = K.pos(r, x, h, t); assert(v >= prev - 1e-6, '馬が後退'); prev = v; }
    assert(Math.abs(K.pos(r, x, h, x.T[h]) - r.dist) < 1e-6, 'ゴール時刻と位置');
  }
}
for (const [n, p, w] of Object.values(win)) if (n > 1000) assert(Math.abs(p / n - w / n) < .035, `勝率のずれ ${p / n} / ${w / n}`);
for (const t in ret) { const v = ret[t][1] / ret[t][0]; assert(v < K.TYPES[t].rate + .03 && v > K.TYPES[t].rate - .05, `${t} 回収率 ${v}`); }
assert.deepStrictEqual(K.runRace(K.makeRace(7, 3)).order, K.runRace(K.makeRace(7, 3)).order, '同じseedなら同じ結果');
const n = (t, id, sel, m) => K.expand(t, K.methods(t).find(x => x.id === id), sel, m).length;
assert.strictEqual(n('uren', 'b', [[1, 2, 3, 4]]), 6); assert.strictEqual(n('fuku3', 'b', [[1, 2, 3, 4, 5]]), 10); assert.strictEqual(n('tan3', 'b', [[1, 2, 3, 4]]), 24);
assert.strictEqual(n('tan3', 'x1', [[1], [2, 3, 4]]), 6); assert.strictEqual(n('tan3', 'x1', [[1], [2, 3, 4]], true), 18); assert.strictEqual(n('utan', 'a2', [[1], [2, 3]], true), 4); assert.strictEqual(n('fuku3', 'a1', [[1], [2, 3, 4]]), 3);
const u = K.budget([102.7, 33.4, 118.6], 50); assert.strictEqual(u.reduce((a, b) => a + b), 50); assert.strictEqual(K.budget([2, 3], 1), null);
{ // 勝つ力 = 馬 × 騎手: 1.5倍の騎手に替えると、勝ちやすさ(勝率のオッズ比)がちょうど1.5倍になる
  const r = K.makeRace(11, 1), p = r.p, w = p.map((x, i) => x / r.horses[i].ride), up = w.map((x, i) => x * r.horses[i].ride * (i ? 1 : 1.5)), s = up.reduce((a, b) => a + b); assert(Math.abs((up[0] / (s - up[0])) / (p[0] / (1 - p[0])) - 1.5) < 1e-9);
  assert.strictEqual(new Set(r.horses.map(h => h.jk.id)).size, K.N, '騎手は重複しない'); assert(r.horses.every(h => h.ride >= .7 && h.ride <= 1.9));
}
{ // 枠番: 12頭なら1〜4枠が1頭、5〜8枠が2頭。枠連は馬連を枠でまとめたものになる
  assert.deepStrictEqual(Array.from({ length: 12 }, (_, i) => K.frame(i + 1)), [1, 2, 3, 4, 5, 5, 6, 6, 7, 7, 8, 8]); assert.deepStrictEqual([8, 9, 16].map(n => K.frame(n, n)), [8, 8, 8]); assert.strictEqual(K.frame(8, 9), 8); assert.strictEqual(K.frame(7, 9), 7); assert.strictEqual(K.frame(8, 8), 8);
  const r = K.makeRace(5, 2), sum = {}; assert.strictEqual(Object.keys(r.odds.waku).length, 32); assert.deepStrictEqual(Object.fromEntries(['uren', 'wide', 'utan', 'fuku3', 'tan3'].map(t => [t, Object.keys(r.odds[t]).length])), { uren: 66, wide: 66, utan: 132, fuku3: 220, tan3: 1320 });
  for (const k in r.pub.uren) { const w = k.split('-').map(x => K.frame(+x)).sort().join('-'); sum[w] = (sum[w] || 0) + r.pub.uren[k]; } for (const k in sum) assert(Math.abs(sum[k] - r.pub.waku[k]) < 1e-9, k);
  assert.deepStrictEqual(K.winners('waku', [9, 10, 1]), ['7-7']); const ex = (id, sel) => K.expand('waku', K.methods('waku').find(x => x.id === id), sel, false);
  assert.deepStrictEqual(ex('n', [[7], [7]]), ['7-7']); assert.deepStrictEqual(ex('n', [[3], [3]]), []); assert.deepStrictEqual(ex('a', [[7], [5, 7, 8]]), ['5-7', '7-7', '7-8']); assert.deepStrictEqual(ex('b', [[5, 7, 8]]), ['5-7', '5-8', '7-8']); assert.deepStrictEqual(ex('f', [[3, 7], [3, 7]]), ['3-7', '7-7']);
  for (const t in K.TYPES) { const ks = Object.keys(r.odds[t]).filter((_, i) => i % 5 === 0), s = new Set(ks); let p = 0; for (const [a, b, c, x] of r.ord) if (K.winners(t, [a + 1, b + 1, c + 1]).some(k => s.has(k))) p += x; assert(Math.abs(p - K.hitProb({ type: t, combos: ks }, r.ord)) < 1e-9, t + 'の当たりやすさ'); }
}
{ // 馬券のステータス: いまの位置と食い違わない
  const b = (type, ...combos) => ({ type, combos }), x = [50, 49, 48, 47, 46, 45, 44, 43, 42, 41, 40, 30]; // 1番が先頭、12番が最後尾
  assert.strictEqual(K.gapNow(b('fuku', '3'), x), 0); assert.strictEqual(K.gapNow(b('fuku', '12'), x), 18); assert.strictEqual(K.gapNow(b('uren', '1-2'), x), 0); assert.strictEqual(K.gapNow(b('utan', '2>1'), x), 1); assert.strictEqual(K.gapNow(b('wide', '2-4'), x), 1); assert.strictEqual(K.gapNow(b('tan3', '1>2>3'), x), 0);
  const y = [...x]; y[8] = 51; y[9] = 52; assert.strictEqual(K.gapNow(b('waku', '7-7'), y), 0); assert.strictEqual(K.gapNow(b('waku', '7-8'), y), 11);
  for (let g = .16; g < 1; g += .02) for (const p of [.01, .3, .6, .99]) { assert(K.heat(p, .7, g, 6) < 2, '離れているのにアツい'); if (g > .8) assert(K.heat(p, .7, g, 0) >= 2, '当たる位置なのに低い'); if (g > .9) assert.strictEqual(K.heat(p, .7, g, 18), 0); }
}
{ // アルティメットモード: 同じ一覧なら同じ結果。したことより前の場面は変わらない
  const c = {}, all = [...Array(K.N).keys()], RUN = 500; let plain = 0, hits = 0, boost = 0, dud = 0, lap = 0, pairs = 0, foot = 0, swift = 0, runs = 0, car = 0, fs = 0, ns = 0, ng = 0, chi = 0, burn = 0; const on2 = (z, t) => { const l = all.filter(i => !K.isGone(z, i, t)), rr = z.race4; return l.reduce((a, i) => K.pos(rr, z, i, t) > K.pos(rr, z, a, t) ? i : a); }; const pick = Array(K.N).fill(0);
  for (let s = 1; s <= RUN; s++) {
    const r = K.makeRace(s * 41, s % 12 + 1), b = K.runRace(r), u = K.ultimate(r, b, [], [3, 1]), X = (z, t) => all.map(i => K.pos(r, z, i, t)), L = u.sim.log, on = t => all.filter(i => !K.isGone(u, i, t)); assert.deepStrictEqual(u.order, K.ultimate(r, b, [], [1, 3]).order); assert.strictEqual(new Set(u.order).size, K.N);
    for (const e of L) c[e.k] = (c[e.k] || 0) + 1; if (!L.length) { plain++; assert.deepStrictEqual(u.order, b.order); }
    const lost = all.filter(i => K.isGone(u, i, 999)); assert.strictEqual(K.FIN(u), K.N - lost.length); assert(K.FIN(u) >= 5); lost.forEach(i => { assert(u.order.indexOf(i + 1) >= K.FIN(u)); assert(K.OUT[K.goneBy(u, i, 999)]); });
    const at1 = k => L.find(x => x.k === k); let e = at1('eat'); if (e) { const x = X(u, e.t - .05), l = on(e.t - .01); assert.strictEqual(l.reduce((a, i) => x[i] < x[a] ? i : a), e.i, '最下位が襲われる'); assert(K.hitProb({ type: 'fuku', combos: [String(e.i + 1)] }, K.liveOrders(r, u, e.t + 1).ord) < 1e-9); }
    e = at1('pit'); if (e) { const x = X(u, e.t - .05), l = on(e.t - .01); assert.strictEqual(l.reduce((a, i) => x[i] > x[a] ? i : a), e.i, '先頭が落ちる'); assert(r.dist - x[e.i] < 37 && r.dist - x[e.i] > 20); }
    e = at1('boom'); if (e) assert(e.is.length === 2 || e.is.length === 3); e = at1('gate'); if (e) assert(e.t > 1 && !K.isGone(u, e.i, e.t - .05) && K.stuckAt(u) === e.i, 'スタート前には分からない'); if (e) assert.strictEqual(K.pos(r, u, e.i, 60), 0);
    if (at1('quake')) all.forEach(i => K.isGone(u, i, 999) || assert(u.sim.st[i].some(z => z.k === 'fall'), '全員が落馬')); foot += all.filter(i => K.onFoot(u, i, 999)).length;
    for (const i of all) { let p = 0; for (let t = 0; t < 90; t += .5) { const v = K.pos(r, u, i, t); assert(v >= p - 1e-3, '馬が後退'); p = v; } if (u.T[i] < 1e9) assert(Math.abs(K.pos(r, u, i, u.T[i]) - r.dist) < .05); }
    for (let t = 1; t < u.best; t += .5) { const x = X(u, t), l = on(t); for (const i of l) for (const j of l) if (i < j) { pairs++; if (Math.abs(x[i] - x[j]) < 3.5 && Math.abs(K.latAt(u, i, t) - K.latAt(u, j, t)) < .95) lap++; } }
    const T0 = b.best * .5, x = X(u, T0), i = on(T0).reduce((a, k) => x[k] > x[a] ? k : a), z = K.ultimate(r, b, [K.cleanBan({ w: 0, at: T0, s: x[i] + 4, lat: K.latAt(u, i, T0) })], [1, 3]); for (const t of [5, T0 * .5, T0 - .1]) assert.deepStrictEqual(X(z, t), X(u, t), '投げる前は同じ'); if (z.sim.log.some(q => q.k === 'slip' && q.w === 0)) hits++;
    const a = K.cleanBan({ w: 0, at: 30, rip: 0 }), q = K.ultimate(r, b, [a], []), q0 = Object.assign(K.ultimate(r, b, [], []), { race4: r }), e2 = q.sim.log.find(x => x.k === 'rip'); assert.deepStrictEqual(X(q, 29), X(q0, 29)); if (e2.ok) { assert(!K.isGone(q, e2.i, 30)); pick[e2.i]++; if (!K.isGone(q0, e2.i, 36) && K.pos(r, q, e2.i, 35) > K.pos(r, q0, e2.i, 35) + 4) boost++; } else { dud++; assert.deepStrictEqual(q.order, q0.order); }
    { const l = all.filter(i => !K.isGone(q0, i, 30)).sort((a, z) => K.pos(r, q0, z, 30) - K.pos(r, q0, a, 30)), k = l[Math.min(5, l.length - 1)], F = K.ultimate(r, b, [K.cleanBan({ w: 0, at: 30, c: 2, s: K.pos(r, q0, k, 30) + 3, lat: K.latAt(q0, k, 30) })], []), e = F.sim.log.find(x => x.k === 'chili'); assert.deepStrictEqual(X(F, 29), X(q0, 29)); if (e) { chi++; const v = F.sim.log.filter(x => x.k === 'burn'); if (v.length) burn++; for (const z of v) { assert(z.t >= e.t && z.t <= e.t1 && z.j === e.i); const g = K.pos(r, F, z.i, z.t) - K.pos(r, F, e.i, z.t); assert(g > 0 && g < K.ULT.FR + 1, '炎の届く前の馬だけ ' + g); } assert.strictEqual(new Set(v.map(z => z.i)).size, v.length); } }
    { const C = K.ultimate(r, b, [K.cleanBan({ w: 0, at: 30, c: 1, s: K.pos(r, q0, on2(q0, 30), 30) + 4, lat: K.latAt(q0, on2(q0, 30), 30) })], []), e = C.sim.log.find(x => x.k === 'carrot'); assert.deepStrictEqual(X(C, 29), X(q0, 29)); if (e) { const d = e.t1 - e.t; assert(Math.abs(d - 2 * K.playK(r, b)) < 1e-9); if (!K.isGone(q0, e.i, e.t1) && !C.sim.st[e.i].some(z => z.t0 < e.t1 && z.t1 > e.t) && !q0.sim.st[e.i].some(z => z.t0 < e.t1)) { car++; const g = K.pos(r, C, e.i, e.t1) - K.pos(r, q0, e.i, e.t1); assert(g > d * .3 * 12 && g < d * .3 * 23, '人参の効きめ ' + g); } } }
    for (const i of all) for (const f of u.sim.st[i]) if (f.k === 'foot' && f.t0 + 6 < u.T[i] && f.t0 + 6 < u.best && !u.sim.st[i].some(z => z !== f && z.t1 > f.t0 && z.t0 < f.t0 + 6)) { runs++; const g = (K.pos(r, u, i, f.t0 + 5) - K.pos(r, u, i, f.t0 + 1)) / 4 / 16.5; if (f.fast) { swift++; fs += g; } else { ns++; ng += g; } }
  }
  const p = k => (c[k] || 0) / RUN; assert(p('eat') > .4 && p('eat') < .6 && p('boom') > .06 && p('boom') < .2 && p('pit') > .08 && p('pit') < .22 && p('gate') > .08 && p('gate') < .22 && p('quake') > .01 && p('quake') < .1, JSON.stringify(c)); assert(plain > 0 && hits > RUN * .7 && c.bump > RUN * .5 && foot > RUN * .3, [plain, hits, c.bump, foot].join()); assert(boost > RUN * .35 && dud > RUN * .35, [boost, dud].join()); { const q = (fs / swift) / (ng / ns), w = K.pace2(3) / K.ULT.FOOT; assert(Math.abs(q - w) < .08, `俊足の速さ ${q} / ${w}`); } assert(chi > RUN * .5 && burn > chi * .5, `唐辛子 ${chi} 炎が当たった ${burn}`); assert(car > RUN * .5, '人参 ' + car); assert(swift / runs > .04 && swift / runs < .17, `俊足の割合 ${swift}/${runs}`); assert(Math.min(...pick) > 5 && Math.max(...pick) < 50, '速くなる馬はまんべんなく ' + pick); assert(lap / pairs < .0005, '馬が重なる ' + lap / pairs);
  assert.strictEqual(K.pace2(0), 1.2); assert(Math.abs(K.pace2(K.ULT.TIRE / 2) - 1) < 1e-9); assert(Math.abs(K.pace2(K.ULT.TIRE) - .8) < 1e-9 && Math.abs(K.pace2(99) - .8) < 1e-9, 'バテた速さ');
  assert.strictEqual(K.cleanBan({ w: 9, at: 5, s: 5, lat: 5 }), null); assert.strictEqual(K.cleanBan({ w: 1, at: NaN, s: 5, lat: 5 }), null); assert.strictEqual(K.cleanBan({ w: 1, at: 5, rip: -1 }), null);
  const r = K.makeRace(3, 1), R = K.runRace(r), bs = [{ type: 'fuku', combos: [String(R.order[0])], unit: 100 }, { type: 'fuku', combos: [String(R.order[0])], unit: 100 }], z = K.settle(bs, R, [0]); assert.strictEqual(z.stake, 200); assert(z.lines[0].rip && !z.lines[0].back && z.lines[1].back > 0 && z.back === z.lines[1].back, '破った馬券は払い戻しなし');
}
console.log('OK: レース計算');
