// 実況の台本の検算。言うべきことを言い、結果を先に漏らさず、いつ作っても同じ台本になることを確かめる
const assert = require('assert'), K = require('../engine.js'), { payLines, yenParts, script, span, yomi } = require('../voice.js'), ix = require('../voice/index.js'), show = process.argv[2];
const used = new Set(), pres = new Set();
for (let s = 1; s <= 150; s++) {
  const r = K.makeRace(s * 7, s % 12 + 1), x = K.runRace(r), sc = script(r, x), all = sc.run.map(u => u.text).join('\n');
  assert.deepStrictEqual(sc, script(K.makeRace(s * 7, s % 12 + 1), x), '全員に同じ台本'); assert(sc.pre[0].at + span(r, sc.pre[0]) <= sc.fan && sc.fan + 3.2 <= sc.pre[1].at && sc.pre[1].at + span(r, sc.pre[1]) <= sc.go, '出走前の順番'); assert(sc.go < 15, '待ち時間 ' + sc.go); pres.add(sc.pre[0].text.split('、')[0]);
  for (const w of ['スタート', '直線', 'ゴールイン', '1着']) assert(all.includes(w), `${s}: ${w}がない\n${all}`); assert(!/undefined|NaN|あなた/.test(all), all);
  for (const u of [...sc.pre, ...sc.run]) { assert(u.text.length <= 48, u.text); assert(u.parts && u.parts.length, '声の部品がない: ' + u.text); u.parts.forEach(p => used.add(typeof p === 'string' ? p : '#' + p[1])); }
  for (const u of sc.run) if (/1着|人気に|激走/.test(u.text)) assert(u.at >= x.T[x.order[2] - 1], '結果を先に漏らしている'); assert(sc.run.every((u, i) => !i || u.text !== sc.run[i - 1].text));
  if (show == s) console.log([...sc.pre.map(u => u.at.toFixed(1) + '秒 ' + u.text), `(ファンファーレ ${sc.fan.toFixed(1)}秒 / 出走 ${sc.go.toFixed(1)}秒)`, ...sc.run.map(u => u.at.toFixed(1) + ' ' + u.text)].join('\n'));
}
// 払戻金: 式別の順番と、金額の部品を元の数字に戻せること
const back = p => { let v = 0, m = 0; for (const x of p) { if (x === 'man' || x === 'myen') { m = v * 10000; v = 0; } else v += +x.slice(-1) * { s: 1000, h: 100, j: 10, q: 1 }[x[0]]; } return v + m; };
for (let n = 100; n < 9999990; n = Math.ceil(n * 1.013 / 10) * 10) { const p = yenParts(n); assert.strictEqual(back(p), n); assert(/^([shj]y\d|myen)$/.test(p[p.length - 1]), n + p.join()); assert.strictEqual(p.filter(x => /y/.test(x)).length, 1); p.forEach(x => used.add(x)); }
for (let s = 1; s < 60; s++) { const l = payLines(K.runRace(K.makeRace(s, 1))); assert.strictEqual(l.length, 14); assert.deepStrictEqual(l.map(u => u.text.match(/^(単勝|複勝|枠連|馬連|ワイド|馬単|3連複|3連単)/)?.[0]).filter(Boolean), ['単勝', '複勝', '枠連', '馬連', 'ワイド', '馬単', '3連複', '3連単']); l.flatMap(u => u.parts).forEach(p => typeof p === 'string' && used.add(p)); if (s == 1 && show) console.log(l.map(u => u.text).join('\n')); }
for (const p of used) assert(p[0] === '#' ? ix.clips[0][p.slice(1)] : ix.clips.fix[p], '音声がない: ' + p); assert.strictEqual(pres.size, 8, '空模様のセリフ');
for (const d of new Set(K.VENUES.flatMap(v => v.dist.芝))) assert(ix.clips.fix['T' + d]); for (const d of new Set(K.VENUES.flatMap(v => v.dist.ダート))) assert(ix.clips.fix['D' + d]);
assert.deepStrictEqual(ix.names, K.NAMES, '馬名を変えたら tools/voice/build.py で音声を作り直す'); assert.strictEqual(yomi('後方にA、最後方はB'), 'こうほうにA、さいこうほうはB'); console.log('OK: 実況');
