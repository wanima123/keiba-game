// 部屋の進行の検算。画面も通信も使わない。
const assert = require('assert'), K = require('../engine.js'), { Room, cleanView } = require('../room.js');
const A = 'aaaaaaaa', B = 'bbbbbbbb', C = 'cccccccc', bet = (t, m, sel, unit) => ({ type: t, method: m, sel, unit });
// 馬券の検査: CPUの買い目はそのまま通り、壊れたものは通らない
for (let s = 1; s < 500; s++) { const r = K.makeRace(s, 1); for (const c of K.CPUS) { const b = K.cpuBets(r, c.kind, 30000, 3, 2), z = K.cleanBets(JSON.parse(JSON.stringify(b)), 30000); assert(z); assert.deepStrictEqual(z.map(x => x.combos), b.map(x => x.combos)); } }
for (const bad of [bet('tan', '通常', [[13]], 100), bet('waku', '通常', [[9], [1]], 100), bet('waku', '通常', [[2], [2]], 100), bet('tan', '通常', [[1]], 150), bet('tan', '通常', [[1]], -100), bet('uren', '通常', [[1]], 100), bet('constructor', '通常', [[1]], 100), bet('tan', '通常', [[1]], 60000), bet('utan', '通常', [[1, 2], [3]], 100), null]) assert.strictEqual(K.cleanBets([bad], 50000), null, JSON.stringify(bad));

const R = new Room(); assert.strictEqual(R.hello(A, 'ワニ'), ''); assert(!R.start(1), '1人では始まらない');
assert.strictEqual(R.hello(B, '<b>ワニ'), ''); assert(!/[<>]/.test(R.seat(B).name)); assert.notStrictEqual(R.seat(A).name, R.seat(B).name); R.setup(3, true); assert(R.start(123));
assert.strictEqual(R.g.seats.length, 4); assert.strictEqual(R.hello(C, 'x'), 'playing'); assert.strictEqual(R.g.seats[0].bal, 30000);
for (let i = 0; i < 3; i++) {
  const k = R.key; assert(R.bets(A, k, [bet('tan', '通常', [[1]], 1000)])); assert(!R.bets(A, k, [bet('tan', '通常', [[1]], 9e7)]), '所持金を超える馬券'); assert(!R.bets(B, 'x:0', []), '別のレースの馬券');
  R.ready(A, k, 'bet', 1); assert.strictEqual(R.g.phase, 'bet'); assert(!('bets' in R.view(B).seats[0]), '投票中に他人の馬券は見えない');
  if (i === 1) { R.offline(B, 1000); R.check(5000); assert.strictEqual(R.g.phase, 'bet', '切れてもすぐには飛ばさない'); R.check(40000); } else R.ready(B, k, 'bet', 1);
  assert.strictEqual(R.g.phase, 'race'); const v = cleanView(JSON.parse(JSON.stringify(R.view(A)))); assert(v && v.seats[0].bets.length === 1 && v.seats[2].bets.length);
  const res = K.runRace(K.makeRace(v.seed, i + 1)), want = v.seats.map(s => { const z = K.settle(s.bets, res); return s.start - z.stake + z.back; });
  R.hello(B, 'x'); R.ready(A, k, 'race', 1); R.ready(B, k, 'race', 1); if (i < 2) assert.deepStrictEqual(R.g.seats.map(s => s.start), want, '所持金の引き継ぎ');
}
assert.strictEqual(R.g.phase, 'race'); R.reopen(); assert.strictEqual(R.g.phase, 'room'); assert.strictEqual(R.g.seats.length, 2);
R.hello(C, 'c'); R.hello('dddddddd', 'd'); assert.strictEqual(R.hello('eeeeeeee', 'e'), 'full'); { const Q = new Room(JSON.parse(JSON.stringify(R.g))); Q.offline('dddddddd', 1); assert.strictEqual(Q.hello('eeeeeeee', 'e'), '', '切れた人の席は、新しい人にゆずる'); assert.strictEqual(Q.g.seats.length, 4); assert(!Q.seat('dddddddd')); assert.strictEqual(Q.hello('ffffffff', 'f'), 'full'); } R.leave(C); assert.strictEqual(R.g.seats.length, 3);
assert.strictEqual(cleanView({ ...R.view(A), n: 99 }), null);
// キャラクターと、投票の制限時間
const Q = new Room(); Q.hello(A, 'a', 3); Q.hello(B, 'b', 99); assert.deepStrictEqual(Q.view(A).seats.map(s => s.ch), [3, 0]); Q.setup(3, false, 5); assert.strictEqual(Q.g.limit, 30); Q.setup(3, false, 5000); assert.strictEqual(Q.g.limit, 999); Q.setup(3, false, 45); assert(Q.start(9));
assert(Q.view(B).remain > 44000 && Q.view(B).remain <= 45000); Q.bets(A, Q.key, [bet('tan', '通常', [[1]], 500)]); assert(!Q.check(Q.g.until - 1)); assert(Q.check(Q.g.until), '時間切れで始まる'); assert.strictEqual(Q.g.phase, 'race'); assert.strictEqual(Q.g.seats[0].bets.length, 1); assert.strictEqual(cleanView(JSON.parse(JSON.stringify(Q.view(B)))).seats[0].ch, 3);
// アルティメットモード: バナナは1人1本。全員が投げ終わるまで精算しない
const Z = new Room(); Z.hello(A, 'a'); Z.hello(B, 'b'); Z.setup(3, true, 60, true); assert(Z.start(77)); const zk = Z.key; for (const c of [A, B]) { Z.bets(c, zk, [bet('fuku', '通常', [[1, 2, 3]], 500)]); Z.ready(c, zk, 'bet', 1); }
assert.strictEqual(Z.g.phase, 'race'); assert(!Z.g.lock); assert(Z.ban(A, zk, { w: 3, at: 40, s: 640, lat: 2 })); assert.strictEqual(Z.g.bans[0].w, 0, '席はホストが決める'); assert(!Z.ban(A, zk, { at: 40, s: 640, lat: 2 }), '同じ1本が二度届いても増えない'); assert(Z.ban(A, zk, { at: 41, s: 640, lat: 2 }), '2本目'); assert(!Z.ban(A, zk, { at: 42, s: 640, lat: 2 }), 'バナナは2本まで'); assert(Z.ban(A, zk, { at: 41, s: 640, lat: 2, c: 1 }), '人参は別'); assert(Z.ban(A, zk, { at: 43, s: 640, lat: 2, c: 1 })); assert(!Z.ban(A, zk, { at: 44, s: 640, lat: 2, c: 1 }), '人参は2本まで'); assert(Z.ban(A, zk, { at: 43, s: 640, lat: 2, c: 2 })); assert(!Z.ban(A, zk, { at: 45, s: 640, lat: 2, c: 2 }), '唐辛子は1本'); assert(!Z.ban(B, 'x:0', { at: 41, s: 640, lat: 2 })); assert(!Z.ban(B, zk, { at: 'x', s: 640, lat: 2 }));
assert(Z.ban(B, zk, { at: 30, rip: 0 })); assert(!Z.ban(B, zk, { at: 31, rip: 0 }), '破るのも1回'); assert(!Z.ban(A, zk, { at: 31, rip: 4 }), '持っていない馬券'); { const e = { rs: 5, lat: 4, at: 20, s: 200 }, p = Z.pen(A, zk, { w: 3, ...e }, 1000); assert.deepStrictEqual(p, { w: 0, ...e }, '席はホストが決める'); assert.strictEqual(Z.pen(A, zk, e, 1050), null, '連投しすぎ'); assert(Z.pen(A, zk, e, 1300)); assert.strictEqual(Z.pen(B, zk, { ...e, at: NaN }, 1000), null); assert.strictEqual(Z.pen(B, 'x:0', e, 2000), null); assert.strictEqual(Z.pen('zzz', zk, e, 2000), null); }
{ // 親ペンギン: 30羽が踏まれたらレース中止。払い戻しはなく、馬券代も戻らない
  const Q = new Room(JSON.parse(JSON.stringify(Z.g))), race = K.makeRace(Q.g.seed, Q.g.idx + 1), res = Q._res(race), hit = k => { const t = 8 + k * .3, i = k % K.N; return { rs: 3, at: t, s: K.pos(race, res, i, t) + 3, lat: K.latAt(res, i, t) }; }; Q.g.pens = []; let n = 0, k = 0, now = 1e6;
  Q.pen(A, zk, { rs: 90, at: 8, s: race.dist - 1, lat: 1 }, now += 200); while (!Q.g.angry && k < 60) { const p = Q.pen(A, zk, hit(k++), now += 200); if (K.penHit(race, res, p) < res.best) n++; if (n < 30) assert(!Q.g.angry, '29羽までは中止にならない'); }
  assert.strictEqual(n, 30); assert(Q.g.angry > 8 && Q.g.angry < res.best && Q.g.lock); Q.g.seats.forEach(s => assert.strictEqual(s.next, s.start - K.settle(s.bets, res).stake, '馬券代は戻らない')); assert(!Q.ban(A, zk, { at: 30, s: 300, lat: 4 }), '中止のあとは投げられない');
  const v = cleanView(JSON.parse(JSON.stringify(Q.view(A)))); assert.strictEqual(v.angry, Q.g.angry); assert.strictEqual(cleanView({ ...v, t: 'st', angry: 'x' }).angry, 0);
}
Z.lk(A, zk); assert(!Z.g.lock); const zv = cleanView(JSON.parse(JSON.stringify(Z.view(B)))); assert(zv.ult && !zv.lock && zv.bans.length === 6); Z.lk(B, zk); assert(Z.g.lock); assert(!Z.ban(B, zk, { at: 41, s: 640, lat: 2 }), '締め切り後'); assert.strictEqual(cleanView({ ...Z.view(B), bans: [{}] }), null);
{ const r = K.makeRace(77, 1), res = K.ultimate(r, K.runRace(r), zv.bans, [2, 3]); Z.g.seats.forEach((s, i) => { const z = K.settle(s.bets, res, K.torn(zv.bans, i)); assert.strictEqual(s.next, s.start - z.stake + z.back); }); }
console.log('OK: 部屋の進行');
