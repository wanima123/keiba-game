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
{ // アルティメットモード: 同じバナナの一覧なら同じ結果。投げる前の場面は変わらない。狼は、その瞬間の最下位を襲う
  let eat = 0, shake = 0, plain = 0, hits = 0;
  for (let s = 1; s <= 300; s++) {
    const r = K.makeRace(s * 41, s % 12 + 1), b = K.runRace(r), u = K.ultimate(r, b, [], [3, 1]), all = [...Array(K.N).keys()], X = (z, t) => all.map(i => K.pos(r, z, i, t)); assert.deepStrictEqual(u.order, K.ultimate(r, b, [], [1, 3]).order); assert.strictEqual(new Set(u.order).size, K.N);
    if (!u.sim.log.length) { plain++; assert.deepStrictEqual(u.order, b.order); }
    const e = u.sim.log.find(x => x.k === 'eat'); if (e) { eat++; const x = X(u, e.t); assert.strictEqual(x.indexOf(Math.min(...x)), e.i, '最下位が襲われる'); assert.strictEqual(u.order[11], e.i + 1); assert.strictEqual(K.FIN(u), 11); assert(!K.isGone(u, e.i, e.t - .1) && K.isGone(u, e.i, e.t)); assert(K.hitProb({ type: 'fuku', combos: [String(e.i + 1)] }, K.liveOrders(r, u, e.t + 1).ord) < 1e-9); } else assert.strictEqual(K.FIN(u), K.N);
    if (u.sim.log.some(x => x.k === 'quake')) { shake++; all.forEach(i => K.isGone(u, i, 999) || assert(u.sim.st[i].some(z => z.k === 'fall'), '全員が落馬')); }
    for (const i of all) { let p = 0; for (let t = 0; t < 90; t += .5) { const v = K.pos(r, u, i, t); assert(v >= p - 1e-3, '馬が後退'); p = v; } if (u.T[i] < 1e9) assert(Math.abs(K.pos(r, u, i, u.T[i]) - r.dist) < .05); }
    const at = b.best * .5, x = X(u, at), i = x.indexOf(Math.max(...x)), z = K.ultimate(r, b, [K.cleanBan({ w: 0, at, s: x[i] + 4, lat: K.latAt(u, i, at) })], [1, 3]); for (const t of [5, at * .5, at - .1]) assert.deepStrictEqual(X(z, t), X(u, t), '投げる前は同じ'); if (z.sim.log.some(q => q.k === 'slip' && q.w === 0)) hits++;
  }
  assert(eat > 170 && eat < 250 && shake > 3 && shake < 30 && plain > 0 && hits > 200, [eat, shake, plain, hits].join()); assert.strictEqual(K.cleanBan({ w: 9, at: 5, s: 5, lat: 5 }), null); assert.strictEqual(K.cleanBan({ w: 1, at: NaN, s: 5, lat: 5 }), null);
}
console.log('OK: レース計算');
