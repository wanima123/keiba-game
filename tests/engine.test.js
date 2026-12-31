// レース計算の検算。画面は使わない。
const assert = require('assert'), K = require('../engine.js'), RUNS = 20000;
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
console.log('OK: レース計算');
