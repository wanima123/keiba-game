// 実況の検算。声の長さを見積もりながら1レース分を流し、言うべきことを言い、結果を先に漏らさないことを確かめる
const assert = require('assert'), K = require('../engine.js'), { Caster, yomi } = require('../voice.js'), show = process.argv[2];
let leaks = 0; for (let s = 1; s <= 120; s++) {
  const r = K.makeRace(s * 7, 1), x = K.runRace(r), c = new Caster(r, s % 3 ? [2, 5] : []), k = Math.max(1.25, x.best * (1 - 95 / r.dist) / (r.dist * .025 + 9)), out = []; let t = 0, real = 0, until = 0; const third = x.T[x.order[2] - 1];
  while (t < x.T[x.order[7] - 1] + 2 && real < 200) {
    const pos = r.horses.map((_, i) => K.pos(r, x, i, t)), lead = Math.max(...pos), rem = r.dist - lead, rank = pos.map((_, i) => i).sort((a, b) => pos[b] - pos[a]), wait = real < 3.5;
    const u = c.next({ lead, x: pos, rank, crossed: x.order.filter(n => t >= x.T[n - 1]), slow: rem < 95, wait, busy: real < until, dt: 1 / 30 });
    if (u) { out.push([real.toFixed(1), u.text]); until = real + .67 + u.text.length * .135 / 1.3; assert(!/undefined|NaN/.test(u.text), u.text); assert(u.text.length <= 48, u.text); if (/1着|勝/.test(u.text) && t < x.T[x.order[0] - 1]) leaks++; }
    real += 1 / 30; if (!wait) t += (t > third + .06 ? k * (.16 + .39 * K.ss(0, .5, t - third - .06)) : k * (1 - .84 * K.ss(75, 12, rem))) / 30;
  }
  const all = out.map(o => o[1]).join('\n'); for (const w of ['スタート', '直線', 'ゴールイン', '1着']) assert(all.includes(w), `${s}: ${w}がない\n${all}`); assert(out.every((o, i) => !i || o[1] !== out[i - 1][1]));
  const gaps = out.slice(1).map((o, i) => o[0] - out[i][0]); assert(Math.max(...gaps) < 9, `${s}: ${Math.max(...gaps)}秒の沈黙\n` + out.map(o => o.join(' ')).join('\n')); if (show && s == show) console.log(r.dist + 'm\n' + out.map(o => o.join('秒 ')).join('\n'));
}
assert.strictEqual(yomi('後方にA、最後方はB'), 'こうほうにA、さいこうほうはB'); assert.strictEqual(leaks, 0); console.log('OK: 実況');
