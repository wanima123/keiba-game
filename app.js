/* 画面と対戦の進行。S(保存データ)を書き換えて draw() で描き直す。 */
{
  const K = window.Keiba, T = K.TYPES, app = document.getElementById('app'), KEY = 'keiba-game-v1';
  const yen = n => Math.round(n).toLocaleString('ja-JP') + '円', $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const HEAT = ['シブい', 'これから', 'アツい', '激アツ'];
  const fresh = () => ({ v: 1, phase: 'lobby', n: 5, idx: 0, seed: 0, players: [], cart: [], draft: [], placed: [], rec: null, career: { m: 0, w: 0, races: 0, hit: 0, stake: 0, back: 0, best: 0 }, hist: [] });
  let S = fresh(), nav = ['menu'], cur = {}, race = null, res = null, cpu = [], gl = null;

  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { } }
  function restore(hot) { let d = hot && hot.v ? hot : null; if (!d) try { d = JSON.parse(localStorage.getItem(KEY)); } catch (e) { } if (d && d.v === 1) S = { ...fresh(), ...d }; }
  function setup() { // 対戦の seed とレース番号だけから、レースとCPUの買い目を作り直せる
    race = K.makeRace(S.seed, S.idx + 1); res = K.runRace(race);
    cpu = S.players.map((p, i) => i ? (p.start >= 100 ? K.cpuBets(race, p.kind, p.start, S.n - S.idx, i) : []) : []);
  }
  const me = () => S.players[0], left = () => me().bal - K.stake(S.cart);
  const w8 = (n, c = '') => `<span class="w8 ${c}" style="background:${WAKU[n - 1]};color:${WAKU_INK[n - 1]}">${n}</span>`;
  const ranked = () => { const v = p => S.phase === 'bet' ? p.start : p.bal, a = S.players.map((p, i) => ({ ...p, i })).sort((x, y) => v(y) - v(x) || x.i - y.i); a.forEach((p, k) => p.r = k && v(a[k - 1]) === v(p) ? a[k - 1].r : k + 1); return a; };
  const cond = () => `${race.surface}${race.dist}m・${race.venue.dir > 0 ? '左' : '右'}・${race.going}`;
  const selHTML = b => { const m = K.methods(b.type).find(x => x.name === b.method); return b.sel.map((c, i) => `${i ? '<span>–</span>' : ''}${m && m.cols.length > 1 ? `<span>${m.cols[i].l}</span>` : ''}${c.map(n => w8(n, 's')).join('')}`).join(''); };
  const tname = b => `${T[b.type].name} ${b.method}${b.multi ? '（マルチ）' : ''}`;
  const pts = b => `${b.combos.length}点×${b.unit.toLocaleString()}円`;
  const oddsTxt = o => Array.isArray(o) ? `${o[0].toFixed(1)}〜${o[1].toFixed(1)}` : o >= 1000 ? Math.round(o).toLocaleString() : o.toFixed(1);

  /* ---------- 集会所 ---------- */
  function lobby() {
    app.innerHTML = `<div class="hero" id="hero"><h1>競馬ゲーム</h1></div><div class="view lobby"><div class="in">
      <div class="seats"><div><b>あなた</b>自分の目と勘で勝負</div>${K.CPUS.map(c => `<div><b>${c.name}</b>${c.note}</div>`).join('')}</div>
      <b>レース数</b><div class="seg" id="ns">${[3, 5, 8, 12].map(n => `<button data-n="${n}" aria-pressed="${n === S.n}">${n}</button>`).join('')}</div>
      <button class="go" id="start"></button>${S.career.races ? '<button class="sec" id="rec">これまでの成績</button>' : ''}</div></div>`;
    const lab = () => $('#start').textContent = `${yen(S.n * 10000)}でゲーム開始`; lab();
    $('#ns').onclick = e => { const b = e.target.closest('button'); if (!b) return; S.n = +b.dataset.n; $$('#ns button').forEach(x => x.setAttribute('aria-pressed', x === b)); lab(); save(); };
    $('#start').onclick = () => { S.seed = Math.floor(Math.random() * 1e9); S.idx = 0; S.rc = 0; S.kn = 0; const m = S.n * 10000; S.players = [{ name: 'あなた' }, ...K.CPUS.map(c => ({ name: c.name, kind: c.kind }))].map(p => ({ ...p, bal: m, start: m })); begin(); };
    if ($('#rec')) $('#rec').onclick = () => { nav = ['career']; draw(); };
    if (gl) { const d = K.makeRace(77, 4), s = K.runRace(d); gl.stop(); gl.demo = true; gl.load(d, s); gl.preset = 'pack'; gl.t = 14; gl.dy = .25; gl.place(9); gl.cx = null; gl.mount($('#hero')); if (matchMedia('(prefers-reduced-motion:reduce)').matches) { gl.step(1); gl.r.render(gl.scene, gl.cam); } else gl.play(() => { gl.dy = .25 + Math.sin(gl.t * .12) * .5; if (gl.lead > d.dist - 80) { gl.t = 14; gl.place(9); gl.cx = null; } }); }
  }
  function begin() { S.phase = 'bet'; S.cart = []; S.draft = []; S.placed = []; S.rec = null; S.players.forEach(p => p.start = p.bal); setup(); nav = ['menu']; cur = {}; save(); draw(); }

  /* ---------- 投票（通常投票・オッズ投票・照会・情報・入出金） ---------- */
  const go = p => { nav.push(p); draw(); }, goto = (...a) => { nav = a; draw(); };
  const pad = n => String(n).padStart(2, '0'), day = '（木）', mt = id => K.methods(cur.type).find(m => m.id === id);
  const post = i => { const m = 605 + i * 35; return `${Math.floor(m / 60)}:${pad(m % 60)}`; };
  const TITLE = { menu: 'トップメニュー', place: '競馬場名', race: 'レース', type: '式別', method: '方式', okind: 'オッズ選択', otype: '式別', omethod: '方式', horses: '馬番', olist: 'オッズ', amt: '金額入力', oamt: '金額入力', cart: '投票一覧', edit: '投票内容', refer: '照会メニュー', info: '情報メニュー', money: '入出金メニュー' };
  const label = s => { const [a, b] = s.split(':'); return a === 'pick' || a === 'opick' ? cur.m.cols[b].l : TITLE[a] || '戻る'; };
  const red = (o, one) => { const v = Array.isArray(o) ? o[0] : o; return one ? (v < 10 ? 'or' : v < 100 ? 'ob' : '') : v < 100 ? 'or' : 'ob'; };
  /* 結果画面用の見出し */
  function top() {
    const r = ranked().find(p => p.i === 0).r;
    return `<div class="top"><div class="in"><div class="r"><b class="race">${race.venue.name} ${S.idx + 1}R</b><b class="num" style="margin-left:auto">${yen(me().bal)}</b></div><div class="r"><small>${cond()}</small><small>第${S.idx + 1}/${S.n}戦・いま${r}位</small></div></div></div>`;
  }
  const shell = (body, foot = '') => { app.innerHTML = `${top()}<div class="view"><div class="in">${body}</div></div>${foot ? `<div class="foot"><div class="in">${foot}</div></div>` : ''}`; };
  /* 投票画面の共通の枠: 上に見出し、左上に戻る、灰色のパンくず、下に黒い帯 */
  function scr(title, crumb, body, o = {}) {
    const back = o.back === undefined ? (nav.length > 1 ? label(nav[nav.length - 2]) : '') : o.back;
    app.innerHTML = `<div class="pat"><header>${back ? `<button class="bk" id="back">${back}</button>` : '<i></i>'}<h1>${title}</h1>${o.right ? `<button class="rt" id="right">${o.right}</button>` : '<i></i>'}</header><div class="pv"><div class="pw">${crumb ? `<div class="cr"><span>${crumb}</span>${o.cr || ''}</div>` : ''}${body}</div></div><footer><button id="tomenu">トップメニュー</button><span>所持金 <b class="num">${yen(me().bal)}</b></span></footer></div>`;
    if (back) $('#back').onclick = o.onback || (() => { nav.pop(); draw(); });
    if (o.right) $('#right').onclick = o.onright; $('#tomenu').onclick = () => goto('menu');
  }
  const base = () => `${race.venue.name}${day} ＞ ${S.idx + 1}R`;
  const crumb = (...a) => [base(), ...a].filter(Boolean).join(' ＞ ');
  const rows = l => `<div class="rows">${l.map(([d, t, s, c]) => `<button ${d ? `data-g="${d}"` : 'disabled'} class="${c || ''}"><b>${t}</b><span>${s || ''}</span></button>`).join('')}</div>`;
  const G = (t, id, c = 'g1') => `<button class="bt ${c}" id="${id}">${t}</button>`;
  const onRows = f => $$('[data-g]').forEach(b => b.onclick = () => f(b.dataset.g));
  const nums = b => { // 買い目を「01－02,03」の形で書く
    const j = c => c.map(pad).join(','), o = T[b.type].ordered;
    if (b.combos.length === 1) return b.combos[0].split(/[->]/).map(n => pad(+n)).join(o ? '→' : '－');
    return b.sel.length === 1 ? j(b.sel[0]) : b.sel.map(j).join(b.method === 'フォーメーション' && o ? '→' : '－');
  };
  const mline = b => `${T[b.type].name}${b.method === '通常' ? '' : b.method}${b.multi ? 'マルチ' : ''}`;
  const vrow = (b, i, tap) => `<${tap ? `button data-e="${i}"` : 'div'} class="vr"><span>(${i + 1})</span><span><b>${race.venue.name}${day}${S.idx + 1}R</b><br>${mline(b)}</span><span class="num"><b>${nums(b)}</b><br>${b.combos.length > 1 ? `${b.combos.length}組 各` : ''}${b.unit ? yen(b.unit) : '金額未入力'}</span><em>${tap ? '›' : ''}</em></${tap ? 'button' : 'div'}>`;
  const vlist = (l, tap, t = '合計金額') => `<div class="cr"><span>投票内容</span></div>${l.map((b, i) => vrow(b, i, tap)).join('')}<div class="sum"><span>${t}</span><b class="num">${yen(K.stake(l))}</b></div>`;
  const num = e => +e.value.normalize('NFKC').replace(/\D/g, '') || 0;
  const kinds = l => l.reduce((a, b) => a + b.combos.length, 0);
  const reset = () => { cur.sel = cur.m.cols.map(() => []); cur.multi = false; cur.unit = 0; };
  const ticket = (b, btn = '') => `<div class="tk"><b>${tname(b)}</b><span>${btn}</span><span class="sel">${selHTML(b)}</span><span class="num" style="text-align:right;font-size:14px">${pts(b)}</span></div>`;
  const IC = {
    yen: '<circle cx="24" cy="24" r="15"/><path d="M18 15l6 9 6-9M24 24v10M19 26h10M19 30h10"/>', card: '<path d="M9 13h30v22H9zM9 20h30M15 26h6M15 30h10M30 25l3 3 5-6"/>',
    odds: '<path d="M9 11h30v26H9zM9 20h30M9 28h30M19 11v26M29 11v26"/>', doc: '<path d="M13 8h17l6 6v26H13zM18 20h12M18 26h12M18 32h8"/>', horse: '<path d="M12 40c1-10 3-17 10-24l-1-7 6 4c7 2 10 8 12 14l-5 4-8-4c-2 5 1 8 2 13z"/>'
  };
  const icon = (p, k, t, c) => `<button data-p="${p}" class="${c}"><i><svg viewBox="0 0 48 48" aria-hidden="true">${IC[k]}</svg></i>${t}</button>`;

  /* 馬の一覧。資料と同じ「枠番・馬名・単勝オッズ・レ点」の並び */
  const hlist = (on, off = []) => `<div class="hs"><div class="hh"><span>馬番</span><span>馬名</span><span>単勝オッズ</span><span></span></div>${race.horses.map(h => `<button data-h="${h.no}" aria-pressed="${on.includes(h.no)}" ${off.includes(h.no) ? 'disabled' : ''}>${w8(h.no)}<b>${h.name}</b><span class="num ${red(h.odds, 1)}">${h.odds.toFixed(1)}</span><i class="ck"></i></button>`).join('')}</div>`;
  function pickStep(i, next, prev) { // 1画面で1つの役割(軸・相手・1着…)だけを選ぶ
    const m = cur.m, c = m.cols[i], what = m.cols.length > 1 ? c.l : '馬', lim = m.pick || 0;
    const used = m.id === 'f' ? [] : cur.sel.flatMap((x, j) => j < i ? x : []);
    const tip = !c.multi ? '1頭選択してください。' : lim ? `${lim}頭選択してください。` : m.box ? `${T[cur.type].n}頭以上選択してください。` : '選択してください（複数可）。';
    const min = !c.multi ? 1 : lim || (m.box ? T[cur.type].n : m.rep && i === 1 ? T[cur.type].n - 1 : 1), ok = () => cur.sel[i].length >= min && (!lim || cur.sel[i].length === lim);
    scr(what === '馬' ? '馬番' : what, crumb(T[cur.type].name, m.id === 'n' ? '' : m.name), `<p class="tip">${what === '馬' ? '馬番' : what}を${tip}</p>${hlist(cur.sel[i], used)}${c.multi ? G('決定', 'ok') : ''}`);
    const sync = () => { $$('[data-h]').forEach(b => b.setAttribute('aria-pressed', cur.sel[i].includes(+b.dataset.h))); if (c.multi) $('#ok').disabled = !ok(); };
    $$('[data-h]').forEach(b => b.onclick = () => {
      const h = +b.dataset.h, s = cur.sel[i];
      if (!c.multi) { cur.sel[i] = [h]; if (m.id !== 'f') cur.sel.forEach((o, j) => { if (j > i) cur.sel[j] = o.filter(x => x !== h); }); return next(); }
      cur.sel[i] = s.includes(h) ? s.filter(x => x !== h) : (lim && s.length >= lim ? [...s.slice(1), h] : [...s, h]).sort((a, b) => a - b); sync();
    });
    if (c.multi) $('#ok').onclick = next; sync();
  }
  function chooseMethod(id, pick, end) { cur.m = mt(id); reset(); go(cur.m ? pick + ':0' : end); }
  const okey = (t, k) => t + '|' + k, oc = t => (cur.os || []).filter(x => x.startsWith(t + '|')).length;
  const osum = () => `<div class="sum r"><span></span><b>合計件数：${(cur.os || []).length}件</b></div>`;
  function toAmount() { // オッズ投票で選んだ組を、1点ずつ金額入力の下書きへ
    for (const x of cur.os) { const [type, k] = x.split('|'); if (!S.draft.some(b => b.type === type && b.combos[0] === k)) S.draft.push({ type, method: '通常', multi: false, sel: T[type].ordered ? k.split('>').map(n => [+n]) : [k.split('-').map(Number)], combos: [k], unit: 0 }); }
    cur.os = []; save(); goto('menu', 'oamt');
  }
  const comboOdds = (b, k = b.combos[0]) => race.odds[b.type][k];

  const P = {
    menu() {
      const broke = me().bal < 100 && !S.placed.length, done = S.placed.length > 0, wait = S.cart.length || S.draft.length;
      scr('ゲーム内投票', '', `<div class="ic">${icon('money', 'yen', '入出金メニュー', 'c1')}<span></span><span></span><span></span>${broke ? '' : icon('place:n', 'card', '通常投票', 'c2') + icon('place:o', 'odds', 'オッズ投票', 'c2')}${icon('refer', 'doc', '照会メニュー', 'c3')}${icon('info', 'horse', '情報メニュー', 'c3')}</div>
        <div class="cr"><span>次のレース</span><span>第${S.idx + 1}戦／全${S.n}戦</span></div><div class="nx"><p><b>${race.venue.name} ${S.idx + 1}R</b><br>${cond()}</p><p class="num">締切 ${post(S.idx)}<br>いま${ranked().find(p => p.i === 0).r}位</p></div>
        ${broke ? '<p class="tip">所持金が尽きたので、このレースは観戦です。</p>' : ''}
        ${wait ? `<div class="pb">${S.cart.length ? G(`投票一覧（${S.cart.length}件・未投票）`, 'c', 'g2') : ''}${S.draft.length ? G(`オッズ投票の金額入力（${S.draft.length}件）`, 'd', 'g2') : ''}</div>` : ''}
        <div class="pb">${G(done || broke ? 'レース開始' : '買わずにレースを見る', 'run', done || broke ? 'g3' : 'g2')}</div>${done ? vlist(S.placed, false, '購入金額') : ''}`, { back: '' });
      $$('[data-p]').forEach(b => b.onclick = () => { cur = { os: [] }; go(b.dataset.p); }); $('#run').onclick = startRace;
      if ($('#c')) $('#c').onclick = () => goto('menu', 'cart'); if ($('#d')) $('#d').onclick = () => goto('menu', 'oamt');
    },
    place(w) { const vs = ['潮見', '高嶺', '白樺', '桜坂']; scr('競馬場名', '', rows(vs.map(v => v === race.venue.name ? ['race:' + w, v + day] : ['', v + day, '発売なし', 'off']))); onRows(go); },
    race(w) {
      const l = []; for (let i = 0; i < S.n; i++) { const r = i === S.idx ? race : K.makeRace(S.seed, i + 1); if (r.venue.name === race.venue.name) l.push(i === S.idx ? [w === 'o' ? 'okind' : 'type', `${i + 1}R　${r.surface}${r.dist}m`, post(i)] : ['', `${i + 1}R　${r.surface}${r.dist}m`, i < S.idx ? '確定' : '発売前', 'off']); }
      scr('レース', race.venue.name + day, rows(l), { cr: '<span>締切時刻</span>' }); onRows(go);
    },
    type() { scr('式別', crumb(), rows(Object.entries(T).map(([k, v]) => [k, v.name]))); onRows(t => { cur.type = t; const m = K.methods(t); if (m.length > 1) go('method'); else chooseMethod('n', 'pick', 'amt'); }); },
    method() { scr('方式', crumb(T[cur.type].name), rows(K.methods(cur.type).map(m => [m.id, m.name]))); onRows(id => chooseMethod(id, 'pick', 'amt')); },
    pick(i) { i = +i; pickStep(i, () => go(i + 1 < cur.m.cols.length ? 'pick:' + (i + 1) : 'amt')); },
    amt() {
      const m = cur.m, r = (g, l, v) => `<button data-g="${g}" class="kv"><span>${l}</span><b>${v}</b><em>›</em></button>`;
      const combos = () => cur.combos = K.expand(cur.type, m, cur.sel, cur.multi); combos();
      scr('金額入力', '', `<div class="rows">${r('place:n', '競馬場名', race.venue.name + day)}${r('race:n', 'レース', S.idx + 1 + 'R')}${r('type', '式別', T[cur.type].name)}${K.methods(cur.type).length > 1 ? r('method', '方式', m.name) : ''}${m.cols.map((c, i) => r('pick:' + i, m.cols.length > 1 ? c.l : '馬番', cur.sel[i].length === 1 ? w8(cur.sel[i][0], 's') + ' ' + race.horses[cur.sel[i][0] - 1].name : cur.sel[i].map(n => w8(n, 's')).join(' '))).join('')}</div>
        <div class="sum r">${m.multi ? '<label class="mu"><input type="checkbox" id="multi">マルチ</label>' : '<span></span>'}<b id="cnt"></b></div><div class="am"><label>金額 <input id="unit" type="text" inputmode="numeric" autocomplete="off" maxlength="5">00円</label></div><p class="er" id="err" role="alert"></p>
        <div class="pb">${G('セット', 'set')}<div class="half">${G('分割して展開セット', 'split')}<button class="ln" id="q">※分割して展開セットとは</button></div><p class="tip" id="qa" hidden>組み合わせを1点ずつに分けて投票一覧へ入れます。1点ごとに金額を変えたり、不要な組を消したりできます。</p></div>`);
      const sync = () => { const n = cur.combos.length, tot = n * cur.unit * 100, bad = !n ? '有効な組み合わせがありません。' : tot > left() ? `購入限度額（残り${yen(left())}）を超えています。` : ''; $('#cnt').textContent = `組数 ${n}　計 ${yen(tot)}`; $('#err').textContent = bad; $('#set').disabled = $('#split').disabled = !cur.unit || !!bad; };
      $('#unit').value = cur.unit || ''; $('#unit').oninput = e => { cur.unit = num(e.target); sync(); };
      if (m.multi) { $('#multi').checked = !!cur.multi; $('#multi').onchange = e => { cur.multi = e.target.checked; combos(); sync(); }; }
      onRows(g => { const i = nav.lastIndexOf(g); if (i >= 0) nav = nav.slice(0, i + 1); else nav.push(g); draw(); }); $('#q').onclick = () => $('#qa').hidden = !$('#qa').hidden;
      const one = { type: cur.type, method: m.name, unit: 0 }, put = l => { S.cart.push(...l); save(); goto('menu', 'cart'); };
      $('#set').onclick = () => put([{ ...one, multi: !!(cur.multi && m.multi), sel: cur.sel.map(c => [...c]), combos: cur.combos, unit: cur.unit * 100 }]);
      $('#split').onclick = () => put(cur.combos.map(k => ({ ...one, method: '通常', multi: false, sel: T[cur.type].ordered ? k.split('>').map(n => [+n]) : [k.split('-').map(Number)], combos: [k], unit: cur.unit * 100 }))); sync();
    },
    cart() {
      const last = cur.m ? cur.m.cols.length - 1 : -1, lt = last >= 0 ? (last ? cur.m.cols[last].l : '馬番') + 'から続けて入力' : '場名から続けて入力', b2 = x => `<div class="pb">${G(lt, 'k' + x, 'g2')}${G('入力終了', 'e' + x)}</div>`;
      scr('投票一覧', '', S.cart.length ? `${b2(1)}${vlist(S.cart, true)}${b2(2)}` : `<p class="tip">投票内容がありません。</p><div class="pb">${G(lt, 'k1', 'g2')}</div>`, { back: '', right: S.cart.length ? '全削除' : '', onright: () => { S.cart = []; save(); draw(); } });
      const again = () => { if (last < 0) return goto('menu', 'place:n'); const ty = K.methods(cur.type).length > 1 ? ['method'] : []; cur.sel[last] = []; goto('menu', 'place:n', 'race:n', 'type', ...ty, ...cur.m.cols.map((_, i) => 'pick:' + i)); };
      for (const x of [1, 2]) { if ($('#k' + x)) $('#k' + x).onclick = again; if ($('#e' + x)) $('#e' + x).onclick = () => goto('menu', 'cart', 'confirm'); }
      $$('[data-e]').forEach(b => b.onclick = () => go('edit:' + b.dataset.e));
    },
    edit(i) {
      const b = S.cart[i]; if (!b) return goto('menu', 'cart'); const room = left() + K.stake([b]);
      scr('投票内容', '', `<div class="rows"><div class="kv"><span>レース</span><b>${race.venue.name}${day}${S.idx + 1}R</b></div><div class="kv"><span>式別・方式</span><b>${tname(b)}</b></div><div class="kv"><span>買い目</span><b class="sel">${selHTML(b)}</b></div><div class="kv"><span>オッズ</span><b class="num">${b.combos.length === 1 ? oddsTxt(comboOdds(b)) : b.combos.length + '組'}</b></div></div><div class="am"><label>金額 <input id="unit" type="text" inputmode="numeric" autocomplete="off" maxlength="5" value="${b.unit / 100}">00円</label></div><p class="er" id="err" role="alert"></p><div class="two">${G('削除', 'del', 'g4')}${G('変更', 'chg')}</div>`);
      $('#del').onclick = () => { S.cart.splice(i, 1); save(); nav.pop(); draw(); };
      $('#chg').onclick = () => { const u = num($('#unit')) * 100; if (!u || u * b.combos.length > room) { $('#err').textContent = u ? '購入限度額を超えています。' : '金額を入力してください。'; return; } b.unit = u; save(); nav.pop(); draw(); };
    },
    confirm() {
      const tot = K.stake(S.cart);
      scr('合計金額入力', '', `<p class="tip">下記の投票内容を確認のうえ、合計金額を入力して投票してください。</p>${vlist(S.cart)}<div class="am sp"><span>合計金額</span><label><input id="sum" type="text" inputmode="numeric" autocomplete="off" style="width:150px" aria-label="合計金額">円</label></div><p class="er" id="err" role="alert"></p><p class="bx">合計金額を入れて「投票」を押すと、投票が完了します。投票後の取消や変更はできません。</p><div class="two">${G('修正', 'fix', 'g4')}${G('投票', 'vote')}</div>`, { back: '' });
      $('#fix').onclick = () => goto('menu', 'cart');
      $('#vote').onclick = () => {
        const er = t => { $('#err').textContent = t; }; if (num($('#sum')) !== tot) return er('合計金額が一致しません。'); if (tot > me().bal) return er('購入限度額を超えています。'); if (S.cart.length > 255) return er('1回に投票できるのは255件までです。');
        S.rc = (S.rc || 0) + 1; S.kn = (S.kn || 0) + S.cart.length; me().bal -= tot; S.receipt = { no: String(S.rc).padStart(4, '0'), at: new Date().toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit' }), tot, l: S.cart }; S.placed.push(...S.cart); S.cart = []; save(); goto('menu', 'receipt');
      };
    },
    receipt() {
      const r = S.receipt, kv = (a, b) => `<div><span>${a}</span><b class="num">${b}</b></div>`;
      scr('投票結果', '', `<p class="tip">投票を以下のとおり受け付けました。</p><div class="rc">${kv('受付番号', r.no)}${kv('受付時刻', r.at)}${kv('受付件数', r.l.length)}${kv('購入金額', yen(r.tot))}${kv('購入限度額', yen(me().bal))}${kv('購入可能件数', (9000 - S.kn).toLocaleString() + '件')}</div><div class="pb">${G('トップメニュー', 'a1', 'g2')}${G('続けて通常投票', 'a2', 'g2')}${G('続けてオッズ投票', 'a3', 'g2')}</div>${vlist(r.l, false, '購入金額')}<div class="pb">${G('レース開始', 'run', 'g3')}</div>`, { back: '' });
      $('#a1').onclick = () => goto('menu'); $('#a2').onclick = () => { cur = {}; goto('menu', 'place:n'); }; $('#a3').onclick = () => { cur = { os: [] }; goto('menu', 'place:o'); }; $('#run').onclick = startRace; if (me().bal < 100) $('#a2').disabled = $('#a3').disabled = true;
    },
    /* ---- オッズ投票 ---- */
    okind() { scr('オッズ選択', crumb(), rows([['t', '式別から選択'], ['p', '人気順上位から選択'], ['h', '馬から選択']])); onRows(k => { cur.kind = k; cur.os = cur.os || []; cur.hs = []; go(k === 'h' ? 'horses' : 'otype'); }); },
    horses() {
      const b = G('式別選択画面へ', 'n1'); scr('馬番', crumb('馬から'), `<div class="pb">${b}</div><p class="tip">馬番を3〜7頭選択してください。</p>${hlist(cur.hs)}<div class="pb">${b.replace('n1', 'n2')}</div>`);
      const sync = () => { $$('[data-h]').forEach(x => x.setAttribute('aria-pressed', cur.hs.includes(+x.dataset.h))); $('#n1').disabled = $('#n2').disabled = cur.hs.length < 3; };
      $$('[data-h]').forEach(x => x.onclick = () => { const h = +x.dataset.h; if (cur.hs.includes(h)) cur.hs = cur.hs.filter(y => y !== h); else if (cur.hs.length < 7) cur.hs = [...cur.hs, h].sort((a, c) => a - c); sync(); }); $('#n1').onclick = $('#n2').onclick = () => go('otype'); sync();
    },
    otype() {
      const l = Object.entries(T).filter(([k]) => cur.kind !== 'h' || k !== 'waku');
      scr('式別', crumb({ t: '式別', p: '人気順', h: `馬から ＞ ${cur.hs.length}頭` }[cur.kind]), `${rows(l.map(([k, v]) => [k, `${v.name}<small>（選択中件数：${oc(k)}）</small>`]))}${osum()}<p class="tip" style="color:var(--red)">※合計件数は、このレースで選択中の件数の合計です。</p><div class="pb">${G('金額入力画面へ', 'am')}</div>`);
      onRows(t => { cur.type = t; cur.sort = cur.kind === 'h' ? 'n' : 'o'; cur.pg = 0; cur.m = null; if (cur.kind === 't' && K.methods(t).length > 1) go('omethod'); else go('olist'); }); $('#am').disabled = !cur.os.length; $('#am').onclick = toAmount;
    },
    omethod() { scr('方式', crumb(T[cur.type].name), rows(K.methods(cur.type).map(m => [m.id, m.name]))); onRows(id => { if (id === 'n') { cur.m = null; go('olist'); } else chooseMethod(id, 'opick', 'olist'); }); },
    opick(i) { i = +i; cur.pg = 0; pickStep(i, () => go(i + 1 < cur.m.cols.length ? 'opick:' + (i + 1) : 'olist')); },
    olist() {
      const od = race.odds[cur.type], lo = k => Array.isArray(od[k]) ? od[k][0] : od[k], n = T[cur.type].n, sz = 50; let ks = cur.m ? K.expand(cur.type, cur.m, cur.sel, cur.multi) : Object.keys(od);
      if (cur.kind === 'h') ks = ks.filter(k => k.split(/[->]/).every(x => cur.hs.includes(+x))); if (cur.kind === 'p') ks = ks.sort((a, b) => lo(a) - lo(b)).slice(0, 100);
      ks = [...ks].sort(cur.sort === 'o' ? (a, b) => lo(a) - lo(b) : (a, b) => a < b ? -1 : 1); const pages = Math.ceil(ks.length / sz), pg = ks.slice(cur.pg * sz, (cur.pg + 1) * sz), ov = nav.indexOf('otype');
      scr('オッズ選択', crumb({ t: '式別', p: '人気順', h: '馬から' }[cur.kind], T[cur.type].name, cur.m && cur.m.name), `<div class="pb">${G('金額入力画面へ', 'am')}${G('式別選択画面へ戻る', 'bt', 'g4')}<div class="two in0">${G('ページ内全選択', 'al', 'g2')}${G('ページ内クリア', 'cl', 'g2')}</div></div>${cur.m && cur.m.multi ? '<div class="sum r"><label class="mu"><input type="checkbox" id="multi">マルチ</label><b></b></div>' : ''}<div class="sum r"><span></span><b id="tc"></b></div>
        <div class="tb"><div class="sg"><button data-s="n" aria-pressed="${cur.sort === 'n'}">馬番順</button><button data-s="o" aria-pressed="${cur.sort === 'o'}">オッズ順</button></div><b id="nc"></b></div><div class="ol">${pg.map((k, i) => `<button data-k="${k}"><span>(${cur.pg * sz + i + 1})</span><b class="num">${k.split(/[->]/).map(x => pad(+x)).join(T[cur.type].ordered ? '→' : '－')}</b><span class="num ${red(od[k], n === 1)}">${oddsTxt(od[k])}</span><i class="ck rd"></i></button>`).join('') || '<p class="tip">該当する組み合わせがありません。</p>'}</div>${pages > 1 ? `<div class="two">${G('前の50件', 'pv', 'g2')}${G('次の50件', 'nxp', 'g2')}</div>` : ''}`);
      const has = k => cur.os.includes(okey(cur.type, k)), sync = () => { $$('[data-k]').forEach(b => b.setAttribute('aria-pressed', has(b.dataset.k))); $('#tc').textContent = `合計件数：${cur.os.length}件`; $('#nc').textContent = `件数：${oc(cur.type)}件`; $('#am').disabled = !cur.os.length; };
      const set = (k, v) => { const x = okey(cur.type, k); cur.os = v ? (cur.os.includes(x) ? cur.os : [...cur.os, x]) : cur.os.filter(y => y !== x); };
      $$('[data-k]').forEach(b => b.onclick = () => { set(b.dataset.k, !has(b.dataset.k)); sync(); }); $('#al').onclick = () => { pg.forEach(k => set(k, 1)); sync(); }; $('#cl').onclick = () => { pg.forEach(k => set(k, 0)); sync(); };
      $$('[data-s]').forEach(b => b.onclick = () => { cur.sort = b.dataset.s; cur.pg = 0; draw(); }); $('#bt').onclick = () => { nav = nav.slice(0, ov + 1); draw(); }; $('#am').onclick = toAmount;
      if ($('#multi')) { $('#multi').checked = !!cur.multi; $('#multi').onchange = e => { cur.multi = e.target.checked; cur.pg = 0; draw(); }; }
      if (pages > 1) { $('#pv').disabled = !cur.pg; $('#nxp').disabled = cur.pg + 1 >= pages; $('#pv').onclick = () => { cur.pg--; draw(); }; $('#nxp').onclick = () => { cur.pg++; draw(); }; } sync();
    },
    oamt() {
      const D = S.draft, tab = cur.tab || '1', ed = cur.ed, add = x => G('式別から投票追加', 's' + x, 'g2') + G('場名から投票追加', 'b' + x, 'g2');
      if (!D.length) { scr('金額入力', '', `<p class="tip">投票内容がありません。</p><div class="pb">${add(1)}</div>`, { back: '' }); }
      else scr('金額入力', '', `<div class="pb">${add(1)}</div><div class="cr"><span>投票内容</span></div><p class="tip">金額を入力してセットしてください。</p><div class="sg w3">${[['1', '1件ごと'], ['2', '一括'], ['3', '予算']].map(([k, l]) => `<button data-t="${k}" aria-pressed="${tab === k}">${l}</button>`).join('')}</div>
        ${tab === '1' ? '' : `<p class="tip">${tab === '2' ? '入力した金額を、すべての投票に同じ額でセットします。' : '入力した予算を、どれが的中しても払い戻しがおおむね同じになるように配分します。'}</p><div class="am sp"><label>${tab === '2' ? '金額' : '予算'} <input id="all" type="text" inputmode="numeric" autocomplete="off" maxlength="5">00円</label>${G('セット', 'as', 'g2')}</div>`}<p class="er" id="err" role="alert"></p>${tab === '1' ? '' : `<div class="pb">${G('入力終了', 'e1')}</div>`}
        <div class="tb"><b>件数：${D.length}件</b><button class="bt g2 sm" id="clr">全クリア</button></div>${D.map((b, i) => `<div class="od"><span>(${i + 1})</span><span><b>${race.venue.name}${day}${S.idx + 1}R</b><br>${T[b.type].name}<br><b class="num ${red(comboOdds(b), T[b.type].n === 1)}">${oddsTxt(comboOdds(b))}</b></span><b class="num">${nums(b)}</b>${ed ? `<button class="bt g4 sm" data-x="${i}">削除</button>` : `<label><input data-u="${i}" type="text" inputmode="numeric" autocomplete="off" maxlength="5" aria-label="${nums(b)}の金額（百円単位）" value="${b.unit / 100 || ''}">00円</label>`}</div>`).join('')}<div class="sum"><span>合計金額</span><b class="num" id="tot"></b></div><div class="pb">${add(2)}${G('入力終了', 'e2')}</div>`, { back: '', right: ed ? '完了' : '編集', onright: () => { cur.ed = !ed; draw(); } });
      const sync = () => { if ($('#tot')) $('#tot').textContent = yen(K.stake(D)); };
      for (const x of [1, 2]) { if ($('#s' + x)) $('#s' + x).onclick = () => { cur = { ...cur, kind: cur.kind || 't', hs: cur.hs || [], os: [], ed: false }; goto('menu', 'place:o', 'race:o', 'okind', ...(cur.kind === 'h' ? ['horses'] : []), 'otype'); }; if ($('#b' + x)) $('#b' + x).onclick = () => { cur = { os: [] }; goto('menu', 'place:o'); };
        if ($('#e' + x)) $('#e' + x).onclick = () => { const er = t => { $('#err').textContent = t; $('#err').scrollIntoView({ block: 'center' }); }; if (D.some(b => !b.unit)) return er('金額が未入力の投票があります。'); if (K.stake(D) > left()) return er(`購入限度額（残り${yen(left())}）を超えています。`); S.cart.push(...D); S.draft = []; cur = {}; save(); goto('menu', 'cart', 'confirm'); }; }
      if (!D.length) return; $$('[data-t]').forEach(b => b.onclick = () => { cur.tab = b.dataset.t; draw(); }); $$('[data-u]').forEach(e => e.oninput = () => { D[e.dataset.u].unit = num(e) * 100; save(); sync(); }); $$('[data-x]').forEach(b => b.onclick = () => { D.splice(+b.dataset.x, 1); save(); draw(); }); $('#clr').onclick = () => { D.forEach(b => b.unit = 0); save(); draw(); };
      if ($('#as')) $('#as').onclick = () => {
        const v = num($('#all')); if (!v) return $('#err').textContent = '金額を入力してください。';
        if (tab === '2') D.forEach(b => b.unit = v * 100); else { const u = K.budget(D.map(b => { const o = comboOdds(b); return Array.isArray(o) ? o[0] : o; }), v); if (!u) return $('#err').textContent = `予算が足りません。${yen(D.length * 100)}以上を入力してください。`; D.forEach((b, i) => b.unit = u[i] * 100); }
        save(); draw();
      }; sync();
    },
    /* ---- 照会・情報・入出金 ---- */
    info() {
      const bar = (l, v) => `<div>${l}<i style="--p:${v}%"></i><b>${v}</b></div>`;
      scr('情報メニュー', crumb('出馬表'), `<div class="in"><p style="margin:0">${race.venue.name}は${race.venue.late > 0 ? '直線が長く、差し・追込が届きやすいコース' : race.venue.late < 0 ? '直線が短く、逃げ・先行が残りやすいコース' : '脚質による有利不利が少ないコース'}です。${race.dist >= 2000 ? 'スタミナが重要な距離です。' : race.dist <= 1200 ? 'スピードがものを言う距離です。' : ''}${race.surface === 'ダート' ? 'ダートはパワーも効きます。' : race.going === '良' ? '' : '芝が湿っているので、パワーも効きます。'}</p>
      ${race.horses.map(h => `<div class="card"><header>${w8(h.no)}<b>${h.name}</b><span class="odds">${h.odds.toFixed(1)}</span></header><div class="bars">${bar('スピード', h.spd)}${bar('スタミナ', h.sta)}${bar('パワー', h.pow)}${bar('根性', h.gut)}</div><footer><span>${h.pop}番人気</span><span>脚質 <b>${K.STYLES[h.style]}</b></span><span>調子 <b>${K.CONDS[h.cond]}</b></span><span>近走 <b>${h.recent.join('-')}</b>着</span><span>複勝 <b>${oddsTxt(h.place)}</b></span></footer></div>`).join('')}</div>`);
    },
    refer() { scr('照会メニュー', '', `${S.placed.length ? vlist(S.placed, false, '購入金額') : ''}<div class="in">${record()}</div>`); },
    career() { app.innerHTML = `<div class="top"><div class="in"><button class="back" id="back">‹ 戻る</button></div></div><div class="view"><div class="in">${record()}</div></div>`; $('#back').onclick = () => goto('menu'); },
    money() { scr('入出金メニュー', '', `<div class="sum"><span>購入限度額（所持金）</span><b class="num">${yen(me().bal)}</b></div><p class="tip">対戦中の入金はありません。所持金が尽きると、残りのレースは観戦になります。</p><div class="cr"><span>順位</span></div><div class="in">${ranks(p => p.i ? K.CPUS[p.i - 1].note : '')}</div>`); }
  };
  function record() {
    const c = S.career; return `<h2>通算成績</h2><div class="grid2"><div>対戦<b>${c.m}回・優勝${c.w}回</b></div><div>的中率（買ったレース）<b>${c.races ? Math.round(c.hit / c.races * 100) : 0}%</b></div><div>回収率<b>${c.stake ? Math.round(c.back / c.stake * 100) : 0}%</b></div><div>最高払い戻し<b>${yen(c.best)}</b></div></div>
    <h2>レース履歴</h2>${S.hist.length ? `<table><tr><th>レース</th><th>1–2–3着</th><th class="r">収支</th></tr>${S.hist.map(h => `<tr><td>${h.r}<br><small>${h.c}</small></td><td>${h.o.map(n => w8(n, 's')).join(' ')}</td><td class="r" style="font-weight:900;color:${h.d > 0 ? 'var(--red)' : 'inherit'}">${h.s ? (h.d > 0 ? '+' : '') + h.d.toLocaleString() : '見送り'}</td></tr>`).join('')}</table>` : '<p>まだレースがありません。</p>'}`;
  }

  /* ---------- レース ---------- */
  function startRace() { S.cart = []; S.draft = []; S.phase = 'race'; save(); draw(); }
  function finish() { // 精算は1レースにつき1回だけ
    if (S.rec) return; const out = S.players.map((p, i) => { const b = i ? cpu[i] : S.placed, z = K.settle(b, res); if (i) p.bal -= z.stake; p.bal += z.back; return { stake: z.stake, back: z.back }; });
    S.rec = out; const m = out[0], c = S.career; if (m.stake) { c.races++; if (m.back) c.hit++; c.stake += m.stake; c.back += m.back; c.best = Math.max(c.best, m.back); }
    S.hist.unshift({ r: `${race.venue.name}${S.idx + 1}R`, c: `${race.surface}${race.dist}m`, o: res.order.slice(0, 3), s: m.stake, d: m.back - m.stake }); S.hist.length = Math.min(60, S.hist.length);
    if (S.idx + 1 >= S.n) { c.m++; if (ranked().find(p => p.i === 0).r === 1) c.w++; }
    S.phase = 'result'; save();
  }
  /* 左上のミニマップ。3Dと同じコース座標をそのまま縮めて描く */
  function drawMap(mine) {
    const v = race.venue, W = v.L + 2 * v.R + 56, H = 2 * v.R + 56, svg = $('#map'), P = (s, l) => { const p = gl.at(s, l); return p.x.toFixed(1) + ',' + p.z.toFixed(1); };
    const ring = []; for (let i = 0; i < 90; i++) ring.push(P(gl.lap * i / 90, 8)); const run = []; for (let i = 0; i <= 60; i++) run.push(P(gl.start + Math.min(race.dist, gl.lap) * i / 60, 8));
    svg.setAttribute('viewBox', `${-W / 2} ${-H / 2} ${W} ${H}`); svg.style.aspectRatio = W / H;
    const a = gl.at(gl.fin, -12), b = gl.at(gl.fin, 28), ar = v.dir;
    svg.innerHTML = `<polygon points="${ring.join(' ')}" fill="none" stroke="#ffffff55" stroke-width="17"/><polyline points="${run.join(' ')}" fill="none" stroke="${race.surface === '芝' ? '#9bd487' : '#d9b48a'}" stroke-width="13"/><path d="M${a.x} ${a.z}L${b.x} ${b.z}" stroke="#ff3b46" stroke-width="8"/><path d="M${-38 * ar} ${v.R - 42}h${64 * ar}m${-16 * ar} -13l${16 * ar} 13l${-16 * ar} 13" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>` + race.horses.map((h, i) => `<circle r="${mine.includes(h.no) ? 16 : 13}" fill="${WAKU[i]}" stroke="${mine.includes(h.no) ? '#ff3b46' : '#10241a'}" stroke-width="${mine.includes(h.no) ? 6 : 3}"/>`).join('');
    const c = $$('circle', svg), ln = $('#line'); let top = -1, span = 22;
    // 隊列図: 先頭からの差(横)と、内外の位置(縦)を拡大して見せる
    ln.innerHTML = `<path d="M3 1.5H109" stroke="#fff" stroke-width="1.5" opacity=".7"/>` + race.horses.map((h, i) => `<g><circle r="6.6" fill="${WAKU[i]}" stroke="${mine.includes(h.no) ? '#ff3b46' : '#10241a'}" stroke-width="${mine.includes(h.no) ? 2 : .8}"/><text y="3.4" text-anchor="middle" font-size="9.5" font-weight="900" fill="${WAKU_INK[i]}">${h.no}</text></g>`).join(''); const g = $$('g', ln);
    return () => { const x = gl.x, lead = Math.max(...x); span += (Math.max(22, lead - Math.min(...x)) - span) * .06; g.forEach((e, i) => { const q = (lead - x[i]) / span * 92, y = 10 + Math.max(0, Math.min(1, (gl.lat[i] - 1.5) / 11)) * 18; e.setAttribute('transform', `translate(${(v.dir > 0 ? 102 - q : 10 + q).toFixed(1)} ${y.toFixed(1)})`); });
      c.forEach((e, i) => { const p = gl.at(gl.start + gl.x[i], 8 + (gl.lat[i] - 6) * 1.6); e.setAttribute('cx', p.x.toFixed(1)); e.setAttribute('cy', p.z.toFixed(1)); }); const f = gl.focus >= 0 ? gl.focus : gl.rank[0]; if (f !== top) { top = f; svg.append(c[f]); ln.append(g[f]); } };
  }
  function raceView() {
    const mine = [...new Set(S.placed.flatMap(b => b.combos.flatMap(k => k.split(/[->]/).map(Number))))], nm = i => race.horses[i].name;
    app.innerHTML = `<div id="race"><div class="order"><div class="o">${race.horses.map(h => w8(h.no, mine.includes(h.no) ? 'me' : '')).join('')}</div><div class="t"><b id="rem" class="num"></b><br><span id="clk" class="num"></span></div></div>
      <div id="stage"><div id="mp"><svg id="map" role="img" aria-label="コース上の馬群の位置"></svg><svg id="line" viewBox="0 0 112 36" role="img" aria-label="馬群の隊列"></svg></div><button id="fchip" hidden></button><div class="zoom"><button id="zi" aria-label="ズームイン">＋</button><button id="zo" aria-label="ズームアウト">−</button></div><div id="telop" aria-live="polite"></div></div>
      <div class="cams">${[['tv', '中継カメラ'], ['pack', '馬群アップ'], ['top', '俯瞰']].map(([k, l]) => `<button data-v="${k}" aria-pressed="${k === 'tv'}">${l}</button>`).join('')}<button id="vr">リセット</button><button id="skip">結果へ</button></div>
      <div id="mine">${S.placed.map((b, i) => `<div class="bk1 k1" data-b="${i}"><div class="stub">これから</div><div class="bd"><p><b>${tname(b)}</b></p><p class="num tx">${nums(b)}</p><div class="hz">${[...new Set(b.combos.flatMap(k => k.split(/[->]/).map(Number)))].sort((x, y) => x - y).map(n => `<button data-f="${n}" aria-label="${n}番 ${nm(n - 1)}を追う">${w8(n, 's')}<small class="num"></small></button>`).join('')}</div><p class="num am1">${b.combos.length > 1 ? `${b.combos.length}組 各` : ''}${yen(b.unit)}</p></div></div>`).join('') || '<p class="none">このレースは馬券なし</p>'}</div></div>`;
    const chips = $$('.order .w8'), bdg = $$('[data-b]'), stub = bdg.map(e => $('.stub', e)), hz = bdg.map(e => $$('[data-f]', e)), strip = $('#mine'), tel = $('#telop'), say = s => { if (tel.textContent !== s) tel.textContent = s; };
    const p0 = S.placed.map(b => K.hitProb(b, race.ord)), sm = [...p0], done = S.placed.map(() => false);
    gl.demo = false; gl.stop(); gl.load(race, res, mine); gl.mount($('#stage'));
    const views = $$('[data-v]'), ctl = [...views, $('#vr'), $('#zi'), $('#zo')]; const mark = () => views.forEach(b => b.setAttribute('aria-pressed', b.dataset.v === gl.preset));
    views.forEach(b => b.onclick = () => { gl.setPreset(b.dataset.v); mark(); }); $('#vr').onclick = () => { gl.resetView(); gl.setFocus(-1); }; $('#zi').onclick = () => gl.setZoom(gl.zoom * .8); $('#zo').onclick = () => gl.setZoom(gl.zoom * 1.25);
    const fc = $('#fchip'); gl.onFocus = i => { fc.hidden = i < 0; if (i >= 0) fc.textContent = `${i + 1} ${nm(i)}　✕`; }; fc.onclick = () => gl.setFocus(-1);
    strip.onclick = e => { const b = e.target.closest('[data-f]'); if (b && !gl.slow) { const i = b.dataset.f - 1; gl.setFocus(gl.focus === i ? -1 : i); } };
    const mapDots = drawMap(mine); let touched = 0; strip.onpointerdown = () => { touched = performance.now(); };
    // 熱い馬券ほど左へ。指で動かした直後は並べ替えない
    const setTk = (i, k, text) => { bdg[i].className = 'bk1 k' + k; stub[i].textContent = text; const o = { w: 0, 3: 1, 2: 2, 1: 3, 0: 4, l: 5 }[k]; if (performance.now() - touched > 3000) { bdg[i].style.order = o; if (o < 2) strip.scrollTo({ left: 0, top: 0, behavior: 'smooth' }); } };
    const end = () => { gl.stop(); finish(); draw(); }; $('#skip').onclick = end;
    const gapX = Math.min(33, ($('.order .o').clientWidth - 29) / 7);
    let acc = 1, ended = 0, slow = null, lastLead = -1, phase = '';
    const line = lead => {
      const D = race.dist, rem = D - lead, a = gl.rank, S2 = { ...race.venue, lap: gl.lap }, at = (((gl.start + lead) % S2.lap) + S2.lap) % S2.lap, A = Math.PI * S2.R;
      if (gl.crossed.length) { const c = gl.crossed; return c.length < 3 ? `${nm(c[0] - 1)}、先頭でゴールイン！` : `1着 ${nm(c[0] - 1)}　2着 ${nm(c[1] - 1)}　3着 ${nm(c[2] - 1)}`; }
      if (gl.t < .4) return `${race.venue.name}${S.idx + 1}R、各馬ゲートに収まりました`; if (lead < 60) return 'スタートしました！';
      if (rem < 60) return `${nm(a[0])}か！${nm(a[1])}か！`; if (rem < 220) return `残り200！${nm(a[0])}先頭、${nm(a[1])}が迫る！`; if (rem < race.venue.L * .76) return `直線に向いた！先頭は${nm(a[0])}！`;
      if (rem < race.venue.L * .76 + A * .5) return `4コーナーへ。${nm(a[0])}、${nm(a[1])}、外から${nm(a[3])}`; if (rem < race.venue.L * .76 + A) return `3コーナーに入って、${nm(a[0])}がペースを握ります`;
      const q = Math.floor(lead / 130) % 3; return q === 0 ? `先頭は${nm(a[0])}、2番手に${nm(a[1])}` : q === 1 ? `中団に${nm(a[3])}、${nm(a[4])}がつけています` : `最後方は${nm(a[7])}、ここから追い込めるか`;
    };
    gl.play(dt => {
      acc += dt; gl.rank.forEach((i, r) => { const x = `translateX(${Math.round(r * gapX)}px)`; if (chips[i].dataset.x !== x) chips[i].style.transform = chips[i].dataset.x = x; });
      const rem = Math.max(0, race.dist - gl.lead), tt = Math.min(gl.t, res.best); $('#rem').textContent = rem > 0 ? `残り${Math.ceil(rem)}m` : 'ゴール'; $('#clk').textContent = `${Math.floor(tt / 60)}:${(tt % 60).toFixed(1).padStart(4, '0')}`;
      const lk = !!gl.slow; if (lk !== slow) { slow = lk; ctl.forEach(b => b.disabled = lk); $('#mp').style.opacity = lk ? 0 : 1; if (lk && gl.focus >= 0) gl.setFocus(-1); }
      if (acc > .35) {
        acc = 0; say(line(gl.lead)); const L = K.liveOrders(race, res, Math.min(gl.t, res.best));
        S.placed.forEach((b, i) => { if (done[i]) return; sm[i] += (K.hitProb(b, L.ord) - sm[i]) * .45; const h = K.heat(sm[i], p0[i], L.prog); if (+bdg[i].dataset.h !== h) { bdg[i].dataset.h = h; setTk(i, h, HEAT[h]); } });
        const rk = []; gl.rank.forEach((x, r) => rk[x] = r + 1); S.placed.forEach((b, i) => { if (!done[i]) hz[i].forEach(e => { const r = rk[e.dataset.f - 1]; e.lastChild.textContent = r + '番手'; e.classList.toggle('in', r <= T[b.type].need); }); });
      }
      S.placed.forEach((b, i) => { if (done[i] || gl.crossed.length < T[b.type].need) return; done[i] = true; const z = K.settle([b], res); setTk(i, z.back ? 'w' : 'l', z.back ? '当選' : '落選'); if (z.back) $('.am1', bdg[i]).textContent = '払戻 ' + yen(z.back);
        hz[i].forEach(e => { const r = res.order.indexOf(+e.dataset.f) + 1; e.lastChild.textContent = r + '着'; e.classList.toggle('in', r <= T[b.type].need); }); });
      mapDots();
      if (gl.crossed.length === 8 && (ended += dt) > 2.6) end();
    });
  }

  /* ---------- 結果 ---------- */
  function ranks(sub, d) { return ranked().map(p => `<div class="rankrow ${p.i ? '' : 'me'}"><span class="d">${p.r}</span><p>${p.name}<small>${sub(p)}</small></p><span class="m num">${yen(p.bal)}${d ? `<small>${d(p)}</small>` : ''}</span></div>`).join(''); }
  function result() {
    const m = S.rec[0], z = K.settle(S.placed, res), diff = m.back - m.stake, last = S.idx + 1 >= S.n, sg = n => (n > 0 ? '+' : n < 0 ? '−' : '±') + Math.abs(n).toLocaleString();
    nav = ['menu']; shell(`<div class="big ${m.back ? 'win' : ''}"><div class="d">${!m.stake ? 'レース確定' : m.back ? yen(m.back) + '払い戻し' : 'はずれ'}</div>${m.stake ? `<p>購入 ${yen(m.stake)}・収支 ${sg(diff)}円</p>` : ''}</div>
      <table><tr><th>着</th><th></th><th>馬名</th><th class="r">タイム</th><th class="r">着差</th></tr>${res.order.map((n, k) => { const t = res.T[n - 1]; return `<tr><td><b>${k + 1}</b></td><td>${w8(n, 's')}</td><td style="font-weight:700">${race.horses[n - 1].name}<br><small>${race.horses[n - 1].pop}番人気</small></td><td class="r">${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}</td><td class="r">${k ? K.margin(t - res.T[res.order[k - 1] - 1]) : ''}</td></tr>`; }).join('')}</table>
      ${S.placed.length ? `<h2 style="margin-top:22px">あなたの馬券</h2>${S.placed.map((b, i) => ticket(b, `<span class="ht ${z.lines[i].back ? 'hw' : 'hl'}">${z.lines[i].back ? '当選 ' + yen(z.lines[i].back) : '落選'}</span>`)).join('')}` : ''}
      <h2 style="margin-top:22px">払い戻し（100円あたり）</h2><table>${Object.entries(T).flatMap(([k, v]) => Object.entries(res.pay[k]).map(([c, o], i) => `<tr><td>${i ? '' : v.name}</td><td>${c.split(/[->]/).map(n => w8(+n, 's')).join(c.includes('>') ? '→' : ' ')}</td><td class="r">${yen(o * 100)}</td></tr>`)).join('')}</table>
      <h2 style="margin-top:22px">${last ? '最終' : ''}順位</h2>${ranks(p => { const b = p.i ? cpu[p.i] : S.placed; return b.length ? b.map(x => T[x.type].name).filter((x, i, a) => a.indexOf(x) === i).join('・') + 'を購入' : '見送り'; }, p => sg(S.rec[p.i].back - S.rec[p.i].stake))}`,
      `<button class="go" id="nx">${last ? '最終結果を見る' : '次のレースへ'}</button>`);
    $('#nx').onclick = () => { if (last) { S.phase = 'final'; save(); draw(); } else { S.idx++; begin(); } };
  }
  function final() {
    const r = ranked(), my = r.find(p => p.i === 0); app.innerHTML = `<div class="view lobby"><div class="in" style="padding-top:32px"><div class="big"><div class="d">${my.r === 1 ? '優勝！' : my.r + '位'}</div><p>全${S.n}戦・元手 ${yen(S.n * 10000)}</p></div><div style="color:var(--ink)">${ranks(p => `元手の${(p.bal / (S.n * 10000) * 100).toFixed(0)}%`)}</div><button class="go" id="again" style="margin-top:20px">集会所へ戻る</button></div></div>`;
    $$('.rankrow.me').forEach(e => { e.style.background = '#fff'; e.style.color = 'var(--turf)'; }); $('#again').onclick = () => { S.phase = 'lobby'; save(); draw(); };
  }
  function draw() {
    if (S.phase !== 'race' && gl) { gl.stop(); }
    if (S.phase === 'lobby') return nav[0] === 'career' ? P.career() : lobby();
    if (S.phase === 'bet') { const [p, arg] = nav[nav.length - 1].split(':'); return P[p](arg); } if (S.phase === 'race') return raceView(); if (S.phase === 'result') return result(); final();
  }
  function boot(hot) {
    restore(hot); if (!window.THREE || !window.Race3D) { $('#bootmsg').textContent = '3D表示の部品を読み込めませんでした。通信状況を確認して、ページを開き直してください。'; return; }
    try { gl = new Race3D(); } catch (e) { $('#bootmsg').textContent = 'この端末では3D表示を使えないようです。別のブラウザでお試しください。'; return; }
    if (S.phase !== 'lobby') { if (!S.players.length) S.phase = 'lobby'; else setup(); } draw();
  }
  const hot = window.claude && window.claude.hot; if (hot && hot.snapshot) hot.snapshot(() => S);
  if (hot && hot.ready) hot.ready(boot); else boot(hot && hot.data);
}
