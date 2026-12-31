/* レースの生成・着順・オッズ・払い戻し・CPUの買い目。画面には一切触れない。
   同じ seed からは必ず同じレースになるので、将来は seed を配るだけで全員が同じレースを見られる。 */
(function (root) {
  const TYPES = {
    tan: { name: '単勝', n: 1, rate: .8, need: 1 },
    fuku: { name: '複勝', n: 1, rate: .8, need: 3, place: true },
    waku: { name: '枠連', n: 2, rate: .775, need: 2 },
    uren: { name: '馬連', n: 2, rate: .775, need: 2 },
    wide: { name: 'ワイド', n: 2, rate: .775, need: 3, place: true },
    utan: { name: '馬単', n: 2, rate: .75, need: 2, ordered: true },
    fuku3: { name: '3連複', n: 3, rate: .75, need: 3 },
    tan3: { name: '3連単', n: 3, rate: .725, need: 3, ordered: true }
  };
  const VENUES = [
    { name: '潮見', dir: 1, L: 340, R: 89, late: 1, dist: { 芝: [1400, 1600, 1800, 2400], ダート: [1400, 1600] } },
    { name: '高嶺', dir: -1, L: 270, R: 111, late: -1, dist: { 芝: [1200, 1600, 2000, 2500], ダート: [1200, 1800] } },
    { name: '白樺', dir: -1, L: 304, R: 100, late: 0, dist: { 芝: [1200, 1500, 1800, 2000], ダート: [1000, 1700] } },
    { name: '桜坂', dir: 1, L: 320, R: 95, late: 0, dist: { 芝: [1000, 1600, 2000, 2200], ダート: [1200, 1400, 1800] } }
  ];
  const STYLES = ['逃げ', '先行', '差し', '追込'], CONDS = ['不調', 'やや不調', '普通', '好調', '絶好調'];
  const HEAD = 'ヨフカシ ネボスケ オカワリ ハラペコ コタツ ツユダク ニドネ シメキリ ユウヤケ ミカヅキ ドンブリ ワサビ サンダル ヨリミチ モフモフ ハツユメ カツカレー ユデタマゴ ヒルサガリ ポケット'.split(' ');
  const TAIL = 'キング ダッシュ ロケット エース ハヤテ ドリーム ボンバー スター ジェット マーチ ノオト ゴロウ'.split(' ');
  const NAMES = HEAD.flatMap(h => TAIL.map(t => h + t)); // 並び順は voice/ の音声の番号と対応する。変えたら音声も作り直す
  /* 騎手。power=腕前の倍率、style=得意な脚質、surf=得意な馬場 */
  const JOCKEYS = [['手綱 さばき', 1.42, 1, '芝'], ['鞍馬 乗ノ助', 1.5, 2, ''], ['駆流 はやて', 1.3, 0, '芝'], ['追川 込太郎', 1.22, 3, 'ダート'], ['差田 キレオ', 1.12, 2, '芝'], ['逃田 しのぶ', 1.1, 0, 'ダート'], ['鐙 ふみお', 1.05, 1, ''], ['馬場 よしえ', 1, 2, 'ダート'], ['蹄 鉄平', .98, 1, 'ダート'], ['牧野 のびる', .94, 3, '芝'], ['鞭谷 しなる', .9, 0, ''], ['砂川 けむり', .88, 2, 'ダート'], ['芝浦 みどり', .86, 1, '芝'], ['人参 すきお', .8, 3, ''], ['新米 たろう', .74, 0, '芝'], ['寝坊 ゆうた', .72, 2, '']].map(([name, power, style, surf], id) => ({ id, name, power, style, surf, rate: Math.round(Math.pow(power, 1.6) * 11) }));
  const VER = 3; // レースの計算を変えたら上げる(途中の対戦を安全に作り直すため)
  const N = 12, FR = 8, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  /* 枠番。8頭までは1枠に1頭、それより多いと大きい枠から2頭ずつ入る(12頭なら1〜4枠が1頭、5〜8枠が2頭) */
  const frame = (no, n = N) => { const one = FR * 2 - Math.max(FR, n); return no <= one ? no : one + Math.ceil((no - one) / 2); };
  const inFrame = f => Array.from({ length: N }, (_, i) => i + 1).filter(no => frame(no) === f), second = no => no > 1 && frame(no - 1) === frame(no); // second=同じ枠の2頭目

  function rng(seed) {
    let a = seed >>> 0;
    const f = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    f.int = (a, b) => a + Math.floor(f() * (b - a + 1));
    f.pick = l => l[Math.floor(f() * l.length)];
    f.norm = () => Math.sqrt(-2 * Math.log(1 - f())) * Math.cos(2 * Math.PI * f());
    return f;
  }
  const softmax = v => { const m = Math.max(...v), e = v.map(x => Math.exp(x - m)), s = e.reduce((a, b) => a + b); return e.map(x => x / s); };

  /* 上位3頭の並び(12頭なら1320通り)の確率 */
  function orders(p) {
    const out = [];
    for (let a = 0; a < N; a++) for (let b = 0; b < N; b++) if (b !== a) for (let c = 0; c < N; c++) if (c !== a && c !== b)
      out.push([a, b, c, p[a] * p[b] / Math.max(1e-12, 1 - p[a]) * p[c] / Math.max(1e-12, 1 - p[a] - p[b])]);
    return out;
  }
  const byNum = (a, b) => { const x = a.split(/[->]/), y = b.split(/[->]/); for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] - y[i]; return 0; }; // 組を番号の順に並べる
  const key = (type, nums) => (TYPES[type].ordered ? nums : [...nums].sort((a, b) => a - b)).join(TYPES[type].ordered ? '>' : '-');
  /* 着順(馬番)から、その式別で当たりになる組の一覧 */
  function winners(type, t) {
    if (type === 'tan') return [key(type, [t[0]])];
    if (type === 'fuku') return t.slice(0, 3).map(x => key(type, [x]));
    if (type === 'wide') return [[0, 1], [0, 2], [1, 2]].map(([a, b]) => key(type, [t[a], t[b]]));
    if (type === 'waku') return [key(type, [frame(t[0]), frame(t[1])])];
    return [key(type, t.slice(0, TYPES[type].n))];
  }

  function makeRace(seed, no) {
    const r = rng(seed + no * 7919), v = r.pick(VENUES), surface = r() < .62 ? '芝' : 'ダート', dist = r.pick(v.dist[surface]);
    const going = r.pick(['良', '良', '良', '稍重', '重']), sky = r.pick(['day', 'day', 'dusk', 'night']);
    const names = new Set();
    while (names.size < N) { const s = r.pick(HEAD) + r.pick(TAIL); if (s.length <= 9) names.add(s); }
    const nm = [...names], far = clamp((dist - 1000) / 1500, 0, 1);
    const w = { spd: .5 - .22 * far, sta: .12 + .32 * far, pow: surface === 'ダート' ? .26 : .14 + (going === '重' ? .1 : going === '稍重' ? .05 : 0), gut: .16 };
    const deck = [0, 1, 1, 1, 2, 2, 2, 3, 3, r.pick([0, 1]), r.pick([1, 2]), r.pick([2, 3])].map(s => [r(), s]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
    const horses = nm.map((name, i) => {
      const base = 66 + r.norm() * 6, st = () => Math.round(clamp(base + r.norm() * 10, 35, 99));
      const h = { no: i + 1, name, spd: st(), sta: st(), pow: st(), gut: st(), style: deck[i], cond: r.pick([0, 1, 1, 2, 2, 2, 3, 3, 4]), coat: r.int(0, 5) };
      const late = h.style >= 2 ? 1 : -1;
      h.score = w.spd * h.spd + w.sta * h.sta + w.pow * h.pow + w.gut * h.gut + (h.cond - 2) * 2.2 + v.late * late * 1.3;
      return h;
    });
    const mean = horses.reduce((a, h) => a + h.score, 0) / N;
    const base = horses.map(h => (h.score - mean) / 8.6), ride = JOCKEYS.map(j => [r(), j]).sort((a, b) => a[0] - b[0]).slice(0, N).map(x => x[1]);
    horses.forEach((h, i) => { const j = h.jk = ride[i], a = h.fitStyle = j.style === h.style, b = h.fitSurf = j.surf === surface; h.ride = Math.round(j.power * (a ? 1.15 : 1) * (b ? 1.08 : 1) * 100) / 100; });
    const theta = base.map((t, i) => t + Math.log(horses[i].ride)); // 勝つ力 = 馬の力 × 騎手の倍率
    horses.forEach((h, i) => { h.recent = [0, 1, 2, 3].map(() => clamp(Math.round(6 - base[i] * 2.4 + r.norm() * 2.6), 1, 14)); });
    const p = softmax(theta), q = softmax(theta.map(t => t + r.norm() * .22)); // p=本当の力 q=世間の評価
    const race = { seed, no, venue: v, surface, dist, going, sky, horses, p, q };
    race.ord = orders(q);
    const by = horses.map((h, i) => i).sort((a, b) => q[b] - q[a]);
    by.forEach((i, k) => horses[i].pop = k + 1);
    buildOdds(race);
    horses.forEach(h => { h.odds = race.odds.tan[h.no]; h.place = race.odds.fuku[h.no]; });
    return race;
  }

  const cut = x => clamp(Math.floor(x * 10 + 1e-9) / 10, 1, 99999.9);
  function buildOdds(race) {
    const pr = {}, od = {};
    for (const t in TYPES) pr[t] = {};
    for (const [a, b, c, x] of race.ord) { const top = [a + 1, b + 1, c + 1]; for (const t in TYPES) for (const k of winners(t, top)) pr[t][k] = (pr[t][k] || 0) + x; }
    race.pub = pr;
    for (const t in TYPES) if (!TYPES[t].place) { od[t] = {}; for (const k in pr[t]) od[t][k] = cut(TYPES[t].rate / pr[t][k]); }
    /* 複勝・ワイドは一緒に来た馬で配当が変わるので、幅で持つ */
    for (const t of ['fuku', 'wide']) {
      od[t] = {};
      for (const [a, b, c] of race.ord) { if (!(a < b && b < c)) continue; const pay = placePay(race, t, [a + 1, b + 1, c + 1]); for (const k in pay) { const o = od[t][k] || (od[t][k] = [1e9, 0]); o[0] = Math.min(o[0], pay[k]); o[1] = Math.max(o[1], pay[k]); } }
    }
    race.odds = od;
  }
  function placePay(race, t, top) {
    const ks = winners(t, top), v = ks.map(k => race.pub[t][k] / 3), lose = 1 - v.reduce((a, b) => a + b), out = {};
    ks.forEach((k, i) => out[k] = cut(TYPES[t].rate * (v[i] + lose / 3) / v[i]));
    return out;
  }

  function payOf(race, order) {
    const pay = {}; for (const ty in TYPES) { if (TYPES[ty].place) pay[ty] = placePay(race, ty, order.slice(0, 3)); else { const k = winners(ty, order)[0]; pay[ty] = { [k]: race.odds[ty][k] }; } } return pay;
  }
  function runRace(race) {
    const r = rng(race.seed * 31 + race.no * 104729 + 17);
    const s = race.p.map(p => Math.log(p) - Math.log(-Math.log(clamp(r(), 1e-9, 1 - 1e-9)))); // この足し方で、着順の確率が p と一致する
    const idx = s.map((_, i) => i).sort((a, b) => s[b] - s[a]);
    const pace = race.surface === '芝' ? 16.9 : 16.2, best = race.dist / pace + (race.dist - 1000) / 420 + (race.going === '重' ? 1.6 : race.going === '稍重' ? .7 : 0) + r.norm() * .4;
    const T = []; let t = best;
    idx.forEach((i, k) => { if (k) t += clamp((s[idx[k - 1]] - s[i]) * .17, .012, .9); T[i] = t; });
    const order = idx.map(i => i + 1), pay = payOf(race, order);
    const off = race.horses.map(h => [9, 4, -4, -10][h.style] + r.norm() * 1.6), wob = race.horses.map(() => [r() * 6.3, r() * 6.3, .6 + r() * .9]);
    return { order, T, best, pay, off, wob };
  }
  const ss = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  const bump = u => ss(0, .22, u) * (u < .62 ? 1 : 1 - Math.pow((u - .62) / .38, 2));
  /* 時刻 t 秒での馬 i の走行距離(m)。ゴール時刻は必ず T[i] になる */
  function pos(race, res, i, t) { return res.sim ? at(res.sim, res.sim.X, i, t) : base(race, res, i, t); }
  function base(race, res, i, t) {
    const T = res.T[i], D = race.dist;
    if (t <= 0) return 0;
    if (t > T) { const v = (D - base(race, res, i, T - .05)) / .05, x = t - T; return D + v * 9 * (1 - Math.exp(-x / 9)); }
    const u = t / T, e = 1.7 / T, b = x => x - e * (1 - Math.exp(-x / e)), g = bump(u), [a1, a2, m] = res.wob[i];
    return Math.max(0, D * b(u) / b(1) + res.off[i] * g + g * m * (Math.sin(a1 + u * 11) + Math.sin(a2 + u * 19) * .6));
  }

  /* ---- アルティメットモード ----
     ふつうのレースの走りに、狼・バナナ・地震を重ねる。race と、投げられたバナナの一覧 bans だけから決まるので、
     全員が同じ一覧を持てば全員が同じ結果になる。途中でバナナが増えたら、最初から計算し直す(それより前の場面は変わらない)。
     仕組み: 馬ごとの時計 tau を遅らせると、その分だけ遅れて走る。0.05秒ごとに位置と内外の位置を記録する。
     bans: { w: 投げた人の席, at: 落ちる時刻, s: 落ちる所(スタートからのm), lat: 内ラチからのm }   cpu: バナナを投げるCPUの席 */
  const ULT = { W: 22, GW: 1.62, FLY: 1.2, CUT: 170, H: .05, LEAD: 9 };
  const at = (sim, A, i, t) => { const u = clamp(t / sim.H, 0, sim.n - 1), k = Math.min(sim.n - 2, Math.floor(u)), a = A[k * N + i]; return a + (A[(k + 1) * N + i] - a) * (u - k); };
  function ultimate(race, b0, bans = [], cpu = []) {
    bans = [...bans].sort((a, b) => a.at - b.at || a.w - b.w); cpu = [...cpu].sort((a, b) => a - b); // 並び順が端末で違っても同じ結果になるように
    const r = rng(race.seed * 57 + race.no * 7907 + 3), D = race.dist, H = ULT.H, MAX = 5000, X = new Float32Array(MAX * N), L = new Float32Array(MAX * N), T = Array(N).fill(Infinity), log = [], st = Array.from({ length: N }, () => []);
    const wolf = r() < .7, quake = r() < .05, tq = quake ? b0.best * (.22 + .4 * r()) : Infinity; let tw = wolf ? b0.best * (.32 + .4 * r()) : Infinity; if (quake && Math.abs(tw - tq) < 15) tw = tq + 15;
    const up = race.horses.map(() => 4.2 + r() * 1.8), plan = cpu.map(w => ({ w, go: r() < .5, at: b0.best * (.2 + .5 * r()), k: r.int(0, 4), dl: (r() - .5) * 13, gap: 4 + r() * 5 })).filter(p => p.go);
    const tau = Array(N).fill(0), rec = Array(N).fill(0), x = Array(N).fill(0), lat = race.horses.map((_, i) => 2 + i * ULT.GW), dead = Array(N).fill(false), now = Array(N).fill(null), fl = bans.map(b => ({ ...b, live: true, down: false })); let n = 0, fin = 0, gone = [], shook = false, ate = false, end = 0;
    for (const b of bans) log.push({ k: 'throw', t: b.at - ULT.FLY, at: b.at, w: b.w, s: b.s, lat: b.lat });
    const fall = (i, k, t, d) => { now[i] = { k, t0: t, t1: t + d }; st[i].push(now[i]); };
    for (; n < MAX; n++) {
      const t = n * H, order = x.map((_, i) => i).filter(i => !dead[i]).sort((a, b) => x[b] - x[a]), lead = x[order[0]], rem = D - lead;
      if (n) {
        if (t >= tq && !shook) { shook = true; if (rem > 150) { log.push({ k: 'quake', t }); order.forEach(i => { rec[i] = 0; fall(i, 'fall', t, up[i]); }); } }
        if (t >= tw && !ate) { ate = true; if (rem > 130) { const i = order[order.length - 1]; dead[i] = true; gone.push(i); now[i] = null; st[i].push({ k: 'eat', t0: t, t1: Infinity }); log.push({ k: 'wolf', t: t - ULT.LEAD, at: t, i }, { k: 'eat', t, i }); } }
        for (const p of plan) if (!p.done && t >= p.at) { p.done = true; if (rem < ULT.CUT) continue; const i = order[p.k], b = { w: p.w, at: t, s: x[i] + p.gap, lat: clamp(lat[i] + p.dl, 1, ULT.W - 1), live: true, down: false }; fl.push(b); log.push({ k: 'throw', t: t - ULT.FLY, at: t, w: p.w, s: b.s, lat: b.lat }); }
        const px = [...x];
        for (let i = 0; i < N; i++) {
          if (dead[i]) continue; const e = now[i]; let v = 1;
          if (e) { const u = t - e.t0, z = e.t1 - t; if (z <= 0) { now[i] = null; } else if (e.k === 'slip') v = .35; else v = Math.max(0, 1 - u / .5, 1 - z / .6); }
          else if (rec[i] > 0) { v = 1.06; rec[i] -= .06 * H; } // 転んだ馬は少しだけ追い上げる
          tau[i] += v * H; x[i] = Math.max(px[i], base(race, b0, i, tau[i]));
          if (T[i] === Infinity && x[i] >= D) { T[i] = t - H + H * (D - px[i]) / Math.max(1e-6, x[i] - px[i]); fin++; }
        }
        for (const b of fl) { // 落ちた所のそばにいる馬か、あとから踏んだ馬が滑る
          if (!b.live || t < b.at) continue; const first = !b.down; b.down = true; let hit = -1, best = 9;
          for (const i of order) { if (dead[i] || now[i] || T[i] < Infinity) continue; const dl = Math.abs(lat[i] - b.lat), dx = Math.abs(x[i] - b.s); if (dl < 1.2 && (px[i] < b.s && x[i] >= b.s || first && dx < 2.2) && dx + dl < best) { best = dx + dl; hit = i; } }
          if (hit >= 0) { b.live = false; rec[hit] = .5; fall(hit, 'slip', t, 2); log.push({ k: 'slip', t, i: hit, w: b.w, at: b.at }); }
        }
      }
      const ord = x.map((_, i) => i).filter(i => !dead[i]).sort((a, b) => x[b] - x[a]); lanes(ord, x, lat, D, n ? H / 1.7 : 0); X.set(x, n * N); L.set(lat, n * N);
      if (fin + gone.length === N && (end += H) > 14) { n++; break; }
    }
    const order = [...T.map((_, i) => i).filter(i => T[i] < Infinity).sort((a, b) => T[a] - T[b]), ...gone].map(i => i + 1);
    return { order, T, best: T[order[0] - 1], kbest: b0.best, fin, pay: payOf(race, order), sim: { X, L, n, H, st, log: log.sort((a, b) => a.t - b.t) } };
  }
  /* 内外の位置。内に寄りつつ、重なる馬は外へ。直線では広がる。ord=前から順の馬 */
  function lanes(ord, x, lat, D, dt) {
    const lead = x[ord[0]], spread = ss(420, 200, D - lead), pack = ss(10, 160, lead), mix = (a, b, t) => a + (b - a) * t;
    for (const i of ord) {
      let want = mix(2 + i * ULT.GW, 1.5, pack); if (spread) want = mix(want, 2 + ((i * 5 + 3) % N) * 1.08, spread);
      for (const j of ord) { if (j === i) break; if (Math.abs(x[j] - x[i]) < 3 && Math.abs(lat[j] - want) < 1.25) want = lat[j] + 1.3; }
      want = Math.min(want, mix(ULT.W - 2, 15.2, spread)); const sp = 1.5 * dt; lat[i] += clamp(want - lat[i], -sp, sp); // 直線では、ゴールのカメラに近づきすぎないようにする
    }
  }
  const isGone = (res, i, t) => !!res.sim && res.sim.st[i].some(e => e.k === 'eat' && t >= e.t0); // 狼に襲われた馬
  const stateAt = (res, i, t) => res.sim ? res.sim.st[i].find(e => t >= e.t0 && t < e.t1) || null : null;
  const FIN = res => res.fin || N; // ゴールする頭数
  const cleanBan = b => b && Number.isInteger(b.w) && b.w >= 0 && b.w < 4 && [b.at, b.s, b.lat].every(Number.isFinite) && b.at > 0 && b.at < 400 && b.s >= 0 && b.s < 3000 ? { w: b.w, at: Math.round(b.at * 100) / 100, s: Math.round(b.s * 10) / 10, lat: Math.round(clamp(b.lat, 1, ULT.W - 1) * 10) / 10 } : null;

  /* 買い方 → 列の定義。各列で馬を選び、直積から有効な組だけ残す */
  function methods(type) {
    const n = TYPES[type].n, o = TYPES[type].ordered, c = (l, m) => ({ l, multi: !!m });
    if (n === 1) return [{ id: 'n', name: '通常', cols: [c('選択', 1)] }];
    if (type === 'waku') return [ // 枠は2頭入ることがあるので、同じ枠どうしの組も選べるように1つずつ選ぶ
      { id: 'n', name: '通常', cols: [c('1つ目の枠'), c('2つ目の枠')] }, { id: 'a', name: 'ながし', cols: [c('軸'), c('相手', 1)] },
      { id: 'b', name: 'ボックス', cols: [c('選択', 1)], box: true }, { id: 'f', name: 'フォーメーション', cols: [c('1つ目の枠', 1), c('2つ目の枠', 1)] }];
    if (n === 2) return [
      { id: 'n', name: '通常', cols: o ? [c('1着'), c('2着')] : [c('選択', 2)], pick: o ? 0 : 2 },
      ...(o ? [{ id: 'a1', name: '1着ながし', cols: [c('軸'), c('相手', 1)], multi: true }, { id: 'a2', name: '2着ながし', cols: [c('軸'), c('相手', 1)], perm: [1, 0], multi: true }] : [{ id: 'a', name: 'ながし', cols: [c('軸'), c('相手', 1)] }]),
      { id: 'b', name: 'ボックス', cols: [c('選択', 1)], box: true },
      { id: 'f', name: 'フォーメーション', cols: o ? [c('1着', 1), c('2着', 1)] : [c('1頭目', 1), c('2頭目', 1)] }];
    if (!o) return [
      { id: 'n', name: '通常', cols: [c('選択', 1)], pick: 3 },
      { id: 'a1', name: '軸1頭ながし', cols: [c('軸'), c('相手', 1)], rep: true },
      { id: 'a2', name: '軸2頭ながし', cols: [c('軸1'), c('軸2'), c('相手', 1)] },
      { id: 'b', name: 'ボックス', cols: [c('選択', 1)], box: true },
      { id: 'f', name: 'フォーメーション', cols: [c('1頭目', 1), c('2頭目', 1), c('3頭目', 1)] }];
    return [
      { id: 'n', name: '通常', cols: [c('1着'), c('2着'), c('3着')] },
      ...[1, 2, 3].map(k => ({ id: 'x' + k, name: k + '着ながし', cols: [c('軸'), c('相手', 1)], rep: true, perm: [[0, 1, 2], [1, 0, 2], [1, 2, 0]][k - 1], multi: true })),
      ...[['1・2', [0, 1, 2]], ['1・3', [0, 2, 1]], ['2・3', [2, 0, 1]]].map(([l, p]) => ({ id: 'y' + l, name: l + '着ながし', cols: [c('軸' + l[0] + '着'), c('軸' + l[2] + '着'), c('相手', 1)], perm: p, multi: true })),
      { id: 'b', name: 'ボックス', cols: [c('選択', 1)], box: true },
      { id: 'f', name: 'フォーメーション', cols: [c('1着', 1), c('2着', 1), c('3着', 1)] }];
  }
  const perms = a => a.length < 2 ? [a] : a.flatMap((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).map(p => [x, ...p]));
  function expand(type, m, sel, multi) {
    const n = TYPES[type].n; let cols = sel;
    if (m.pick && sel[0].length !== m.pick) return [];
    if (n === 1) return sel[0].map(String).sort(byNum);
    if (m.box || m.pick) cols = Array(n).fill(sel[0]); else if (m.rep) cols = [sel[0], sel[1], sel[1]];
    const again = h => type === 'waku' && !m.box && inFrame(h).length > 1; // 2頭いる枠は、同じ枠どうしでも買える
    let out = [[]];
    for (const c of cols) out = out.flatMap(x => c.filter(h => !x.includes(h) || again(h)).map(h => [...x, h]));
    if (m.perm) out = out.map(x => m.perm.map(k => x[k]));
    if (multi && m.multi) out = out.flatMap(perms);
    return [...new Set(out.map(x => key(type, x)))].sort(byNum);
  }
  function settle(bets, res) {
    let back = 0;
    const lines = bets.map(b => { let g = 0; const hit = []; for (const k of b.combos) { const o = res.pay[b.type][k]; if (o) { g += Math.round(o * b.unit); hit.push(k); } } back += g; return { back: g, hit }; });
    return { back, lines, stake: stake(bets) };
  }
  const stake = bets => bets.reduce((a, b) => a + b.combos.length * b.unit, 0);

  /* 他人の端末から届いた馬券の検査。組は選んだ馬から計算し直す。1つでもおかしければ null */
  function cleanBets(list, limit) {
    if (!Array.isArray(list) || list.length > 2000) return null; const out = [];
    for (const b of list) {
      if (!b || !Object.prototype.hasOwnProperty.call(TYPES, b.type) || !Number.isInteger(b.unit) || b.unit < 100 || b.unit % 100 || !Array.isArray(b.sel)) return null;
      const m = methods(b.type).find(x => x.name === b.method), top = b.type === 'waku' ? FR : N; if (!m || b.sel.length !== m.cols.length || !b.sel.every((c, i) => Array.isArray(c) && c.length <= (m.cols[i].multi ? top : 1) && new Set(c).size === c.length && c.every(h => Number.isInteger(h) && h >= 1 && h <= top))) return null;
      const multi = !!(b.multi && m.multi), combos = expand(b.type, m, b.sel, multi); if (!combos.length) return null; out.push({ type: b.type, method: m.name, multi, sel: b.sel.map(c => [...c]), combos, unit: b.unit });
    }
    return stake(out) <= limit ? out : null;
  }
  /* 予算配分(百円単位)。どれが当たっても払い戻しがほぼ同じになるように、合計はちょうど予算 */
  function budget(odds, total) {
    if (total < odds.length) return null;
    const u = odds.map(() => 1); for (let k = odds.length; k < total; k++) { let m = 0; for (let i = 1; i < u.length; i++) if (u[i] * odds[i] < u[m] * odds[m]) m = i; u[m]++; }
    return u;
  }
  /* 再生の速さ。映像と実況の台本が同じものを使う。1200mで約50秒、2400mで約80秒。ゴール前は約0.16倍 */
  const playK = (race, res) => Math.max(1.25, (res.kbest || res.best) * (1 - 95 / race.dist) / (race.dist * .025 + 9));
  const playRate = (race, res, k, lead, t) => { const third = res.T[res.order[2] - 1]; return t > third + .06 ? k * (.16 + .39 * ss(0, .5, t - third - .06)) : k * (1 - .84 * ss(75, 12, race.dist - lead)); };
  /* レース中の当たりやすさ。見えている位置取りだけから出す(結果は覗かない) */
  function liveOrders(race, res, t) {
    const x = race.horses.map((h, i) => isGone(res, i, t) ? -1e5 : pos(race, res, i, t)), lead = Math.max(...x), prog = clamp(lead / race.dist, 0, 1), rem = 1 - prog;
    const style = race.horses.map(h => [9, 4, -4, -10][h.style] * bump(prog));
    return { prog, ord: orders(softmax(x.map((v, i) => (v - lead - style[i]) / (1 + 15 * rem) + Math.log(race.q[i]) * Math.min(1, rem * 1.4)))) };
  }
  function hitProb(bet, ord) { // 並びの数が多いので、買った組に印を付けた表を引いて数える
    const B = N + 1, m = new Uint8Array(B * B * B), t = bet.type, { ordered } = TYPES[t]; let p = 0;
    for (const k of bet.combos) { const a = k.split(/[->]/).map(Number); for (const x of ordered ? [a] : perms(a)) m[x.reduce((v, n) => v * B + n, 0)] = 1; }
    const f = { tan: a => m[a], fuku: (a, b, c) => m[a] || m[b] || m[c], waku: (a, b) => m[frame(a) * B + frame(b)], uren: (a, b) => m[a * B + b], utan: (a, b) => m[a * B + b], wide: (a, b, c) => m[a * B + b] || m[a * B + c] || m[b * B + c], fuku3: (a, b, c) => m[(a * B + b) * B + c], tan3: (a, b, c) => m[(a * B + b) * B + c] }[t];
    for (const [a, b, c, x] of ord) if (f(a + 1, b + 1, c + 1)) p += x;
    return p;
  }
  /* いまの位置のままゴールすれば当たる形まで、あと何m足りないか(0なら、いま当たっている)。x は各馬の見えている位置 */
  function gapNow(bet, x) {
    const s = [...x].sort((a, b) => b - a), t = bet.type, { ordered, need } = TYPES[t], back = no => Math.max(0, s[need - 1] - x[no - 1]); let g = Infinity;
    for (const k of bet.combos) {
      const a = k.split(/[->]/).map(Number); let d;
      if (t === 'waku') { d = Infinity; for (const p of inFrame(a[0])) for (const q of inFrame(a[1])) if (p !== q) d = Math.min(d, Math.max(back(p), back(q))); }
      else d = Math.max(...a.map((no, i) => ordered ? Math.abs(s[i] - x[no - 1]) : back(no)));
      if (d < g) g = d;
    }
    return g;
  }
  /* 0シブい 1これから 2アツい 3激アツ。
     p=当たりそうな度合い p0=出走前の値 prog=進み具合 gap=gapNow。「アツい」以上は、いま当たる位置か、すぐ手前(約1馬身)にいるときだけ */
  function heat(p, p0, prog, gap) {
    if (prog < .15) return 1; const rem = 1 - prog, inside = gap < .3, near = gap < (prog > .9 ? 1.2 : 2.6);
    if (inside && prog > .6 && (p >= .55 || p >= .3 && p > p0 * 6)) return 3;
    if (inside && prog > .35 && (p >= .25 || p > p0 * 1.5 || prog > .8)) return 2;
    if (near && prog > .5 && p >= .3) return 2;
    if (gap > 5 + 26 * rem || !near && prog > .7 && p < .08) return 0; // 残りの距離では届きにくい差
    return 1;
  }

  const CPUS = [
    { name: 'カタブツ源', kind: 'safe', note: '人気馬の複勝とワイドで守る' },
    { name: 'データのミオ', kind: 'data', note: '能力を読んで馬連と3連複' },
    { name: '一発屋テツ', kind: 'hole', note: '穴馬から3連単で大逆転狙い' }
  ];
  function cpuBets(race, kind, bal, left, slot) {
    const r = rng(race.seed * 13 + race.no * 997 + slot * 71), out = [];
    const rank = [...race.horses].sort((a, b) => a.pop - b.pop).map(h => h.no);
    const real = race.p.map((p, i) => [i + 1, p * Math.exp(r.norm() * .15)]).sort((a, b) => b[1] - a[1]).map(x => x[0]);
    const budget = Math.min(bal, Math.max(1000, Math.floor(bal / Math.max(1, left) * (.55 + r() * .7) / 100) * 100));
    const add = (type, id, sel, money) => { const m = methods(type).find(x => x.id === id), combos = expand(type, m, sel, false), unit = Math.floor(money / combos.length / 100) * 100; if (unit >= 100 && stake(out) + unit * combos.length <= bal) out.push({ type, method: m.name, sel, combos, unit }); };
    if (kind === 'safe') { add('fuku', 'n', [[rank[0]]], budget * .6); add('wide', 'b', [rank.slice(0, 3)], budget * .4); }
    else if (kind === 'data') { add('uren', 'a', [[real[0]], real.slice(1, 4)], budget * .5); add('fuku3', 'b', [real.slice(0, 4)], budget * .5); }
    else { const h = rank[r.int(3, 6)]; add('tan', 'n', [[h]], budget * .35); add('tan3', 'f', [[h, rank[0]], [h, rank[0], rank[1]], [rank[0], rank[1], rank[2], h]], budget * .65); }
    if (!out.length && bal >= 100) add('tan', 'n', [[rank[0]]], Math.min(bal, 500));
    return out;
  }
  function margin(sec) {
    const b = sec * 16.8 / 2.4;
    for (const [m, s] of [[.09, 'ハナ'], [.2, 'アタマ'], [.38, 'クビ'], [.63, '1/2'], [.88, '3/4'], [1.13, '1'], [1.38, '1 1/4'], [1.63, '1 1/2'], [1.88, '1 3/4']]) if (b < m) return s;
    return b < 10 ? String(Math.round(b * 2) / 2).replace('.5', ' 1/2') : '大差';
  }
  const api = { ULT, ultimate, lanes, isGone, stateAt, FIN, cleanBan, latAt: (res, i, t) => at(res.sim, res.sim.L, i, t), FR, frame, inFrame, second, byNum, playK, playRate, VENUES, NAMES, JOCKEYS, VER, budget, cleanBets, TYPES, STYLES, CONDS, CPUS, N, rng, makeRace, runRace, pos, methods, expand, settle, stake, liveOrders, hitProb, gapNow, heat, cpuBets, winners, key, margin, orders, clamp, ss };
  if (typeof module !== 'undefined') module.exports = api; else root.Keiba = api;
})(this);
