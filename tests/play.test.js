// スマホ幅で1戦(3レース)を最後まで遊ぶ。初回は npx playwright install chromium
const assert = require('assert'), path = require('path'), { chromium } = require('playwright'), { start } = require('../tools/serve.js');
(async () => {
  const srv = await start(8123), b = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
  const p = await b.newPage({ viewport: { width: 375, height: 720 }, hasTouch: true }), err = []; p.setDefaultTimeout(60000); p.on('pageerror', e => err.push(e.stack));
  await p.route(/jsdelivr.*three/, r => r.fulfill({ path: path.join(path.dirname(require.resolve('three')), 'three.min.js'), contentType: 'text/javascript' })); await p.route(/fonts\.g/, r => r.abort());
  const g = x => p.click(`[data-g="${x}"]`), c = s => p.click(s), S = () => p.evaluate(() => JSON.parse(localStorage['keiba-game-v1']));
  await p.goto('http://localhost:8123/'); await c('#solo'); await c('[data-n="3"]'); await c('#start');
  { // パドックの小窓: 動かす、別の画面へ移っても残る、選んだ馬が映る、消す、戻す
    await p.waitForSelector('#pip canvas'); const b0 = await p.locator('#pip').boundingBox(); await p.mouse.move(b0.x + 90, b0.y + 70); await p.mouse.down(); await p.mouse.move(b0.x + 20, b0.y - 130, { steps: 5 }); await p.mouse.up(); const b1 = await p.locator('#pip').boundingBox(); assert(Math.abs(b1.x - b0.x + 70) < 3 && Math.abs(b1.y - b0.y + 200) < 3, '動かせる');
    await c('#pip [data-a="x"]'); assert.strictEqual(await p.locator('#pip').count(), 0); await c('[data-p="info"]'); await c('#back'); assert.strictEqual(await p.locator('#pip').count(), 0, '消したまま'); await c('.padbtn'); await p.waitForSelector('#pip canvas'); await c('#pip [data-a="x"]');
  }
  for (let i = 0; i < 3; i++) {
    // 通常投票: 馬連ながし 1−2,3 を300円ずつ
    await c('[data-p="place:n"]'); await g('race:n'); await g('type'); await g('uren'); await g('a'); await c('[data-h="1"]'); assert(await p.isDisabled('[data-h="1"]'), '軸は相手に選べない');
    await c('[data-h="2"]'); await c('[data-h="3"]'); await c('#ok'); await p.fill('#unit', '3'); await c('#set'); await c('#e1');
    await p.fill('#sum', '1'); await c('#vote'); assert.match(await p.textContent('#err'), /一致しません/); await p.fill('#sum', '600'); await c('#vote');
    // オッズ投票: 馬から選択 → 3連複 → 一括200円
    await c('#a3'); await g('race:o'); await g('okind'); await g('h'); for (const h of [1, 2, 3, 4]) await c(`[data-h="${h}"]`); await c('#n1'); await g('fuku3'); assert.strictEqual(await p.locator('[data-k]').count(), 4);
    await c('#al'); await c('#am'); await c('[data-t="2"]'); await p.fill('#all', '2'); await c('#as'); await c('#e1'); await p.fill('#sum', '800'); await c('#vote');
    const before = (await S()).players.map(x => x.bal); await c('#run'); await p.waitForSelector('#map circle'); assert.strictEqual(await p.locator('.bk1').count(), 5);
    if (i === 1) { const b0 = await S(); await c('.mb'); await c('#mhome'); await p.reload(); await c('#cont'); await p.waitForSelector('#skip'); const b1 = await S(); assert.strictEqual(b1.held, null); assert.deepStrictEqual([b1.players, b1.placed, b1.seed, b1.idx], [b0.players, b0.placed, b0.seed, b0.idx], '続きから'); } // 途中でホームに戻って再開
    await c('#skip'); await p.waitForSelector('#nx'); const s = await S(); assert.strictEqual(s.rec[0].stake, 1400);
    s.players.forEach((x, k) => assert.strictEqual(x.bal, before[k] - (k ? s.rec[k].stake : 0) + s.rec[k].back, '残高'));
    await p.reload(); await p.waitForSelector('#nx'); assert.deepStrictEqual((await S()).players.map(x => x.bal), s.players.map(x => x.bal), '再読み込みで二重に払わない'); await c('#nx');
  }
  await c('#again'); await p.waitForSelector('#solo'); assert.strictEqual((await S()).career.m, 1); assert.deepStrictEqual(err, []);
  await b.close(); srv.close(); console.log('OK: 通しプレイ');
})().catch(e => { console.error(e); process.exit(1); });
