// 2台のブラウザを本当につないで、1戦(3レース)を最後まで遊ぶ。合言葉のサーバーもこの中で立てる
const assert = require('assert'), path = require('path'), { chromium } = require('playwright'), { PeerServer } = require('peer'), { start } = require('../tools/serve.js');
(async () => {
  const srv = await start(8124), ps = PeerServer({ port: 9124, host: '127.0.0.1', path: '/' }), b = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox', '--disable-features=WebRtcHideLocalIpsWithMdns'] }), err = [], url = 'http://localhost:8124/?peerport=9124';
  const open = async (hash = '') => { const x = await b.newContext({ viewport: { width: 375, height: 720 }, hasTouch: true, reducedMotion: 'reduce' }), p = await x.newPage(); p.setDefaultTimeout(45000); p.on('pageerror', e => err.push(e.stack)); await p.route(/jsdelivr.*three/, r => r.fulfill({ path: path.join(path.dirname(require.resolve('three')), 'three.min.js'), contentType: 'text/javascript' })); await p.route(/fonts\.g/, r => r.abort()); await p.goto(url + hash); return p; };
  const S = p => p.evaluate(() => JSON.parse(localStorage['keiba-game-v1'])), shot = async (p, n) => process.env.SHOTS && p.screenshot({ path: `${process.env.SHOTS}/${n}.png` });
  const vote = async (p, h, unit) => { for (const s of ['[data-p="place:n"]', '[data-g="race:n"]', '[data-g="type"]', '[data-g="tan"]', `[data-h="${h}"]`, '#ok']) await p.click(s); await p.fill('#unit', String(unit)); await p.click('#set'); await p.click('#e1'); await p.fill('#sum', String(unit * 100)); await p.click('#vote'); };
  const h = await open(); await shot(h, 'home'); await h.click('#multi'); await h.fill('#name', 'ワニ'); await shot(h, 'multi'); await h.click('#mk'); await h.waitForSelector('.code'); const code = await h.textContent('.code'); assert.match(code, /^\d{4}$/);
  const g = await open('#room-' + code); await g.fill('#name', 'トモ'); assert.strictEqual(await g.inputValue('#code'), code); await g.click('#jo'); await g.waitForSelector('.hm >> nth=1'); await h.waitForSelector('.hm >> nth=1');
  await h.click('[data-n="3"]'); await g.waitForFunction(() => /全3レース/.test(document.body.textContent)); await shot(h, 'room-host'); await shot(g, 'room-guest'); await h.click('#st');
  for (let i = 0; i < 3; i++) {
    await g.waitForSelector('[data-p="place:n"]'); await vote(h, 1, 10); await vote(g, 2, 20);
    if (i === 0) { await g.reload(); await g.waitForSelector('[data-p="place:n"]'); await g.click('#run'); await g.click('#un'); await vote(g, 3, 5); } // 投票の途中で再読み込みし、準備を取り消して買い足す
    if (i === 1) { await h.reload(); await h.waitForSelector('[data-p="place:n"]'); await g.waitForFunction(() => !document.querySelector('#netbar') || document.querySelector('#netbar').hidden, null, { timeout: 90000 }); } // ホストが再読み込みしても続けられる
    await h.click('#run'); await h.waitForSelector('#who'); if (!i) { await h.waitForTimeout(500); await shot(h, 'wait'); } await g.click('#run');
    await Promise.all([h, g].map(p => p.waitForSelector('#skip'))); await h.click('#skip'); await g.click('#skip'); const a = await S(h), z = await S(g);
    const by = s => Object.fromEntries(s.players.map(p => [p.name, p.bal])); assert.deepStrictEqual(by(a), by(z), '2台の所持金が一致'); assert.strictEqual(a.seed, z.seed); assert.strictEqual(z.placed.length, i ? 1 : 2);
    if (i < 2) { await h.click('#nx'); if (!i) { await h.waitForFunction(() => /1\/2人/.test(document.querySelector('#nx').textContent)); await shot(h, 'result'); } await g.click('#nx'); } else { await h.click('#nx'); await g.click('#nx'); await shot(g, 'final'); }
  }
  await g.click('#again'); await g.waitForFunction(() => /待っています/.test(document.body.textContent)); await h.click('#again'); await g.waitForSelector('.hm >> nth=1'); await h.click('#st'); await g.waitForSelector('[data-p="place:n"]'); // もう1戦
  await h.click('#out'); await h.click('#out'); await g.waitForFunction(() => /部屋が閉じられました/.test(document.body.textContent)); await h.waitForSelector('#solo');
  await g.fill('#code', '0000' === code ? '1111' : '0000'); await g.click('#jo'); await g.waitForFunction(() => /部屋が見つかりません/.test(document.body.textContent)); assert.deepStrictEqual(err, []);
  await b.close(); srv.close(); console.log('OK: 2台での対戦'); process.exit();
})().catch(e => { console.error(e); process.exit(1); });
