// スマホ幅で1戦(3レース)を最後まで遊ぶ。初回は npx playwright install chromium
const assert = require('assert'), path = require('path'), { chromium } = require('playwright'), { start } = require('../tools/serve.js');
(async () => {
  const srv = await start(8123), b = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
  const p = await b.newPage({ viewport: { width: 375, height: 720 }, hasTouch: true }), err = []; p.setDefaultTimeout(60000); p.on('pageerror', e => err.push(e.stack));
  await p.route(/jsdelivr.*three/, r => r.fulfill({ path: path.join(path.dirname(require.resolve('three')), 'three.min.js'), contentType: 'text/javascript' })); await p.route(/fonts\.g/, r => r.abort());
  const g = x => p.click(`[data-g="${x}"]`), c = s => p.click(s), S = () => p.evaluate(() => JSON.parse(localStorage['keiba-game-v1']));
  await p.goto('http://localhost:8123/'); await c('#how'); assert.strictEqual(await p.locator('.hw4').count(), 6); for (const x of await p.locator('.hw4 summary').all()) if (!await x.evaluate(e => e.parentElement.open)) await x.click(); assert(!/undefined|NaN|\$\{/.test(await p.textContent('#app'))); assert(await p.evaluate(() => document.documentElement.scrollWidth) <= 375); await c('#back'); await c('#solo'); await c('[data-n="3"]'); await c('#start');
  { // パドックの小窓: 動かす、別の画面へ移っても残る、選んだ馬が映る、消す、戻す
    await p.waitForSelector('#pip canvas'); const b0 = await p.locator('#pip').boundingBox(); await p.mouse.move(b0.x + 90, b0.y + 70); await p.mouse.down(); await p.mouse.move(b0.x + 20, b0.y - 130, { steps: 5 }); await p.mouse.up(); const b1 = await p.locator('#pip').boundingBox(); assert(Math.abs(b1.x - b0.x + 70) < 3 && Math.abs(b1.y - b0.y + 200) < 3, '動かせる');
    await c('#pip [data-m="j"]'); const seen = new Set(), who = new Set(); for (let k = 0; k < 12; k++) { seen.add(await p.getAttribute('.scn', 'aria-label')); who.add(await p.textContent('.pc b')); await c('#pip [data-a="1"]'); } assert.strictEqual(seen.size, 9, '9種類とも出る'); assert.strictEqual(who.size, 12); await c('#pip [data-m="h"]'); assert(await p.isHidden('.pj'));
    await c('#pip [data-a="x"]'); assert.strictEqual(await p.locator('#pip').count(), 0); await c('[data-p="info"]'); await c('#back'); assert.strictEqual(await p.locator('#pip').count(), 0, '消したまま'); await c('.padbtn'); await p.waitForSelector('#pip canvas'); await c('#pip [data-a="x"]');
  }
  { // 式別の説明
    await c('[data-p="place:n"]'); await g('race:n'); await g('type'); assert.strictEqual(await p.locator('.ib').count(), 8); await c('[data-i="wide"]'); assert.match(await p.textContent('#tip'), /ワイド.*3着まで.*66通り.*約5%/s); assert.strictEqual(await p.locator('.wn>span').count(), 3); await c('#tx'); assert.strictEqual(await p.locator('#tip').count(), 0); await c('[data-i="tan3"]'); await p.mouse.click(5, 5); assert.strictEqual(await p.locator('#tip').count(), 0); assert.strictEqual(await p.textContent('.pat h1'), '式別');
    let seen = 0; for (const [t, want] of [['waku', 4], ['uren', 4], ['utan', 5], ['fuku3', 5], ['tan3', 9]]) { await g(t); const n = await p.locator('.ib').count(); assert.strictEqual(n, want); for (let k = 0; k < n; k++) { await p.locator('.ib').nth(k).click(); const x = await p.textContent('#tip'); assert(!/undefined|NaN/.test(x), x); const m = +x.match(/点数(\d+)点/)[1], shown = await p.locator('.wn>span').count(), more = +(x.match(/ほか(\d+)組/) || [0, 0])[1]; assert.strictEqual(shown + more, m, x); seen++; await c('#tx'); } await c('#back'); } assert.strictEqual(seen, 27); await c('#tomenu');
  }
  { // 馬番の画面のオッズが、選んでいる式別のものになっている
    const K = require('../engine.js'), s = await S(), r = K.makeRace(s.seed, 1), od = n => p.textContent(`[data-o="${n}"]`), low = o => Array.isArray(o) ? o[0] : o, f = o => o >= 1000 ? Math.round(o).toLocaleString() : o.toFixed(1), rng = o => `${f(o[0])}〜${f(o[1])}`, to = async t => { await c('#tomenu'); await c('[data-p="place:n"]'); await g('race:n'); await g('type'); await g(t); };
    await to('tan'); assert.strictEqual(await od(3), f(r.odds.tan[3])); await to('fuku'); assert.strictEqual(await od(3), rng(r.odds.fuku[3]));
    await to('uren'); await g('a'); assert.strictEqual(await od(1), f(Math.min(...Object.entries(r.odds.uren).filter(([k]) => k.split('-').includes('1')).map(x => x[1]))) + '〜'); await c('[data-h="4"]'); assert.strictEqual(await od(2), f(r.odds.uren['2-4'])); assert.strictEqual(await od(4), '－');
    await to('utan'); await g('a2'); await c('[data-h="5"]'); assert.strictEqual(await od(7), f(r.odds.utan['7>5']), '2着ながしは相手が1着'); await to('wide'); await g('b'); await c('[data-h="6"]'); assert.strictEqual(await od(8), rng(r.odds.wide['6-8']));
    await to('fuku3'); await g('b'); await c('[data-h="1"]'); await c('[data-h="2"]'); assert.strictEqual(await od(3), f(r.odds.fuku3['1-2-3'])); await to('tan3'); await g('n'); await c('[data-h="1"]'); await c('[data-h="2"]'); assert.strictEqual(await od(3), f(r.odds.tan3['1>2>3']));
    await to('tan3'); await g('x3'); await c('[data-h="1"]'); assert.strictEqual(await od(2), f(Math.min(...Object.entries(r.odds.tan3).filter(([k]) => />1$/.test(k) && k.split('>').includes('2')).map(x => low(x[1])))) + '〜'); await c('#tomenu');
  }
  { // 枠連: 8つの枠から選ぶ。2頭いる枠は同じ枠どうしでも買え、1頭の枠では買えない
    const K = require('../engine.js'), s = await S(), r = K.makeRace(s.seed, 1); await c('[data-p="place:n"]'); await g('race:n'); await g('type'); await g('waku'); await g('n'); assert.strictEqual(await p.locator('[data-h]').count(), 8); assert.match(await p.textContent('[data-h="7"]'), new RegExp(`9 ${r.horses[8].name}.*10 ${r.horses[9].name}`));
    await c('[data-h="3"]'); assert(await p.isDisabled('[data-h="3"]')); await c('#back'); await c('[data-h="7"]'); assert.strictEqual(+(await p.textContent('[data-o="7"]')).replace(/,/g, ''), r.odds.waku['7-7'] >= 1000 ? Math.round(r.odds.waku['7-7']) : r.odds.waku['7-7']); await c('[data-h="7"]'); await p.fill('#unit', '1'); await c('#set'); assert.match(await p.textContent('.vr'), /枠連.*7－7.*9・10番/s); await c('#right'); await c('#tomenu');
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
  await c('#again'); await p.waitForSelector('#solo'); assert.strictEqual((await S()).career.m, 1);
  { // アルティメットモード: スワイプでバナナを1回だけ投げられ、ホームに戻って再開しても残る。成績は別
    const K = require('../engine.js'); await c('#solo'); await c('[data-u4="1"]'); await c('[data-n="3"]'); await c('#start');
    for (let i = 0; i < 3; i++) {
      await c('[data-p="place:n"]'); await g('race:n'); await g('type'); await g('fuku'); await c('[data-h="1"]'); await c('#ok'); await p.fill('#unit', '5'); await c('#set'); await c('#e1'); await p.fill('#sum', '500'); await c('#vote'); await c('#run'); await p.waitForSelector('#ban');
      if (i === 0) {
        await p.waitForSelector('#ban:not(:disabled)', { timeout: 120000 }); await p.click('#ban'); assert.strictEqual((await S()).bans.length, 0, '押しただけでは投げない');
        const fling = async id => { const r = await p.locator(id).boundingBox(); await p.mouse.move(r.x + 40, r.y + 30); await p.mouse.down(); await p.mouse.move(r.x + 95, r.y - 40, { steps: 4 }); await p.mouse.up(); }; assert.strictEqual(await p.textContent('#ban em'), '×2');
        await fling('#ban'); assert.strictEqual((await S()).bans.length, 1); await p.waitForFunction(() => document.querySelector('#ban em').textContent === '×1'); for (let k = 0; k < 4; k++) { await fling('#pen'); await p.waitForTimeout(260); } assert.strictEqual((await S()).bans.length, 1, 'ペンギンは結果に入らない'); assert(await p.isVisible('#pen')); assert.strictEqual(await p.textContent('#pen em'), '∞'); for (const k of ['#car', '#chi', '#ban', '#car']) { await fling(k); await p.waitForTimeout(150); } for (const k of ['#ban', '#car', '#chi']) await p.waitForSelector(k, { state: 'hidden' }); const s = await S(); assert.deepStrictEqual(s.bans.map(x => K.kindOf(x)), ['ban', 'car', 'chi', 'ban', 'car']);
        await c('.mb'); await c('#mhome'); await p.reload(); await c('#cont'); await p.waitForSelector('#skip'); assert.deepStrictEqual((await S()).bans, s.bans); }
      if (i === 1) { // 馬券を破る: 馬を選んで1回だけ。払い戻しは無くなる
        await p.waitForSelector('[data-rip]:not(:disabled)', { timeout: 120000 }); await c('[data-rip="0"]'); assert(!/選んで/.test(await p.textContent('#tip'))); await c('#tx'); assert.strictEqual((await S()).bans.length, 0); await c('[data-rip="0"]'); await c('#rgo'); assert.strictEqual((await S()).bans[0].rip, 0); await p.waitForSelector('.torn', { timeout: 60000 }); assert.strictEqual(await p.locator('[data-rip]:not(:disabled)').count(), 0); }
      await c('#skip'); await p.waitForSelector('#nx'); const s = await S(), r = K.makeRace(s.seed, i + 1), u = K.ultimate(r, K.runRace(r), s.bans, [1, 2, 3]); assert.deepStrictEqual(s.hist[0].o, u.order.slice(0, 3)); assert.strictEqual(s.rec[0].back, K.settle(s.placed, u, K.torn(s.bans, 0)).back); if (i === 1) { assert.strictEqual(s.rec[0].back, 0); assert.match(await p.textContent('#app'), /破棄/); } if (K.FIN(u) < 12) assert.match(await p.textContent('#app'), /競走中止/); await c('#nx');
    }
    await c('#again'); await p.waitForSelector('#solo'); const s = await S(); assert.strictEqual(s.careerU.m, 1); assert.strictEqual(s.career.m, 1); await c('#rec'); assert.match(await p.textContent('#app'), /アルティメットの成績/); await c('#back');
  } assert.deepStrictEqual(err, []);
  await b.close(); srv.close(); console.log('OK: 通しプレイ');
})().catch(e => { console.error(e); process.exit(1); });
