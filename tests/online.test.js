// 2台のブラウザを本当につないで、1戦(3レース)を最後まで遊ぶ。合言葉のサーバーもこの中で立てる
const assert = require('assert'), path = require('path'), { chromium } = require('playwright'), { PeerServer } = require('peer'), { start } = require('../tools/serve.js');
(async () => {
  const srv = await start(8124), ps = PeerServer({ port: 9124, host: '127.0.0.1', path: '/' }), b = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox', '--disable-features=WebRtcHideLocalIpsWithMdns'] }), err = [], url = 'http://localhost:8124/?peerport=9124';
  const open = async (hash = '') => { const x = await b.newContext({ viewport: { width: 375, height: 720 }, hasTouch: true, reducedMotion: 'reduce' }), p = await x.newPage(); p.setDefaultTimeout(45000); p.on('pageerror', e => err.push(e.stack)); await p.route(/jsdelivr.*three/, r => r.fulfill({ path: path.join(path.dirname(require.resolve('three')), 'three.min.js'), contentType: 'text/javascript' })); await p.route(/fonts\.g/, r => r.abort()); await p.goto(url + hash); return p; };
  const S = p => p.evaluate(() => JSON.parse(localStorage['keiba-game-v1'])), shot = async (p, n) => process.env.SHOTS && p.screenshot({ path: `${process.env.SHOTS}/${n}.png` });
  const vote = async (p, h, unit) => { for (const s of ['[data-p="place:n"]', '[data-g="race:n"]', '[data-g="type"]', '[data-g="tan"]', `[data-h="${h}"]`, '#ok']) await p.click(s); await p.fill('#unit', String(unit)); await p.click('#set'); await p.click('#e1'); await p.fill('#sum', String(unit * 100)); await p.click('#vote'); };
  const h = await open(); await shot(h, 'home'); await h.click('#multi'); await h.fill('#name', 'ワニ'); await h.click('[data-ch="1"]'); await shot(h, 'multi'); await h.click('#mk'); await h.waitForSelector('.code'); const code = await h.textContent('.code'); assert.match(code, /^\d{4}$/);
  const g = await open('#room-' + code); await g.fill('#name', 'トモ'); await g.click('[data-ch="3"]'); assert.strictEqual(await g.inputValue('#code'), code); await g.click('#jo'); await g.waitForSelector('.hm >> nth=1'); await h.waitForSelector('.hm >> nth=1');
  await h.fill('#lim', '600'); await h.press('#lim', 'Enter'); await g.waitForFunction(() => /600秒/.test(document.body.textContent)); await h.click('[data-n="3"]'); await g.waitForFunction(() => /全3レース/.test(document.body.textContent)); await shot(h, 'room-host'); await shot(g, 'room-guest'); await h.click('#st');
  for (let i = 0; i < 3; i++) {
    await g.waitForSelector('[data-p="place:n"]'); await vote(h, 1, 10); await vote(g, 2, 20);
    if (i === 0) { await g.reload(); await g.waitForSelector('[data-p="place:n"]'); await g.click('#run'); await g.click('#un'); await vote(g, 3, 5); } // 投票の途中で再読み込みし、準備を取り消して買い足す
    if (i === 1) { await h.reload(); await h.waitForSelector('[data-p="place:n"]'); await g.waitForFunction(() => !document.querySelector('#netbar') || document.querySelector('#netbar').hidden, null, { timeout: 90000 }); } // ホストが再読み込みしても続けられる
    await h.click('#run'); await h.waitForSelector('#who'); if (!i) { await h.waitForTimeout(500); await shot(h, 'wait'); } await g.click('#run');
    await Promise.all([h, g].map(p => p.waitForSelector('#skip')));
    if (i === 0) { // レースが始まったら、友達の馬券を名前の札で切り替えて見られる
      assert.strictEqual(await h.locator('[data-t4]').count(), 4); assert.strictEqual(await h.locator('.mine:visible .bk1').count(), 1); await shot(h, 'race-own'); await h.click('[data-t4]:has-text("トモ")'); assert.strictEqual(await h.locator('.mine:visible .bk1').count(), 2); assert.match(await h.textContent('.mine:not([hidden])'), /単勝.*2,000円.*単勝.*500円/s); await h.waitForTimeout(1500); await shot(h, 'race-friend');
      for (const k of [2, 3]) { await h.click(`[data-t4="${k}"]`); assert(await h.locator('.mine:visible .bk1').count()); } await shot(h, 'race-cpu'); await h.click('[data-t4="0"]');
    }
    await h.click('#skip'); await g.click('#skip'); if (i === 0) { await h.click('.ob4:has-text("トモ") summary'); assert.strictEqual(await h.locator('.ob4[open] .tk').count(), 2); await shot(h, 'result-friend'); } const a = await S(h), z = await S(g);
    const by = s => Object.fromEntries(s.players.map(p => [p.name, p.bal])); assert.deepStrictEqual(by(a), by(z), '2台の所持金が一致'); assert.strictEqual(a.seed, z.seed); assert.strictEqual(z.placed.length, i ? 1 : 2);
    if (i < 2) { await h.click('#nx'); if (!i) { await h.waitForFunction(() => /1\/2人/.test(document.querySelector('#nx').textContent)); await shot(h, 'result'); } await g.click('#nx'); } else { await h.click('#nx'); await g.click('#nx'); await shot(g, 'final'); }
  }
  await g.click('#again'); await g.waitForFunction(() => /待っています/.test(document.body.textContent)); await h.click('#again'); await g.waitForSelector('.hm >> nth=1'); await h.fill('#lim', '5'); await h.press('#lim', 'Enter'); await g.waitForFunction(() => /30秒/.test(document.body.textContent)); await h.click('#st'); await g.waitForSelector('[data-p="place:n"]'); assert.deepStrictEqual((await S(g)).players.slice(0, 2).map(p => p.ch), [3, 1]);
  await vote(g, 1, 10); await shot(g, 'limit'); await Promise.all([h, g].map(p => p.waitForSelector('#skip', { timeout: 40000 }))); assert.strictEqual((await S(g)).placed.length, 1); assert.strictEqual((await S(h)).bets[1].length, 1, '時間切れ: 押さなくても始まり、買った分は残る'); // もう1戦
  await h.click('.mb'); await h.click('#mhome'); await h.click('#mhome'); await g.waitForFunction(() => /部屋が閉じられました/.test(document.body.textContent)); await h.waitForSelector('#solo');
  { // アルティメットモード: 片方が投げたバナナが両方に届き、全員が投げ終わるまで結果を待ち、所持金も一致する
    await h.click('#multi'); await h.click('#mk'); await h.waitForSelector('.code'); const c2 = await h.textContent('.code'); await g.fill('#code', c2); await g.click('#jo'); await h.waitForSelector('.hm >> nth=1'); await h.click('[data-u4="1"]'); await g.waitForFunction(() => /アルティメットモード/.test(document.body.textContent)); await h.click('[data-n="3"]'); await g.waitForFunction(() => /全3レース/.test(document.body.textContent)); await h.click('#st');
    for (let i = 0; i < 3; i++) {
      await g.waitForSelector('[data-p="place:n"]'); await vote(h, 1, 10); await vote(g, 2, 20); await h.click('#run'); await g.click('#run'); await Promise.all([h, g].map(p => p.waitForSelector('#skip')));
      if (i === 0) {
        await g.waitForSelector('#ban:not(:disabled)', { timeout: 120000 }); await h.evaluate(() => { const o = Race3D.prototype.addPen; window.pens = []; Race3D.prototype.addPen = function (p) { window.pens.push(p); return o.call(this, p); }; }); for (let k = 0; k < 2; k++) { await g.focus('#pen'); await g.keyboard.press('Enter'); await g.waitForTimeout(400); } await h.waitForFunction(() => window.pens.length === 2); assert.strictEqual(await h.evaluate(() => window.pens[0].w), 1, 'ペンギンが友達の画面に届く'); await h.click('#skip'); await h.waitForFunction(() => /待っています/.test(document.querySelector('#telop').textContent)); assert.strictEqual((await S(h)).phase, 'race', '友達が投げ終わるまで結果を出さない');
        for (const k of ['#ban', '#car', '#chi', '#ban', '#car']) { await g.focus(k); await g.keyboard.press('Enter'); await g.waitForTimeout(400); } await g.waitForSelector('[data-rip]:not(:disabled)'); await g.click('[data-rip]'); await g.click('#rgo'); await h.waitForSelector('#nx'); assert.strictEqual((await S(h)).bans.length, 6, 'バナナ2本、人参2本、唐辛子、破った馬券が届く'); await g.click('#skip');
      } else await Promise.all([h.click('#skip'), g.click('#skip')]);
      await Promise.all([h, g].map(p => p.waitForSelector('#nx'))); const a = await S(h), z = await S(g), by = s => Object.fromEntries(s.players.map(p => [p.name, p.bal])); assert.deepStrictEqual(a.bans, z.bans); assert.deepStrictEqual(a.hist[0].o, z.hist[0].o, '着順が一致'); assert.deepStrictEqual(by(a), by(z), '所持金が一致'); await h.click('#nx'); await g.click('#nx');
      if (i < 2) { await g.waitForSelector('[data-p="place:n"]'); assert.deepStrictEqual(by(await S(h)), by(a), 'ホストの精算とも一致'); }
    }
    await g.click('#again'); await h.click('#again'); await g.waitForSelector('.hm >> nth=1'); await h.click('#lv'); await g.waitForFunction(() => /部屋が閉じられました/.test(document.body.textContent));
  }
  await g.fill('#code', '0000' === code ? '1111' : '0000'); await g.click('#jo'); await g.waitForFunction(() => /部屋が見つかりません/.test(document.body.textContent)); assert.deepStrictEqual(err, []);
  await b.close(); srv.close(); console.log('OK: 2台での対戦'); process.exit();
})().catch(e => { console.error(e); process.exit(1); });
