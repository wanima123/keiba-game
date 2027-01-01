/* 画面と対戦の進行。S(保存データ)を書き換えて draw() で描き直す。 */
{
  const K = window.Keiba, T = K.TYPES, app = document.getElementById('app'), KEY = 'keiba-game-v1';
  const yen = n => Math.round(n).toLocaleString('ja-JP') + '円', $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const snd = window.KeibaSound, vo = window.KeibaVoice, mb = '<button class="mb" aria-label="メニュー"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6.5h16M4 12h16M4 17.5h16"/></svg></button>';
  addEventListener('click', e => { if (e.target.closest('.mb')) menuOpen(); });
  const HEAT = ['シブい', 'これから', 'アツい', '激アツ'];
  const fresh = () => ({ v: 1, phase: 'lobby', n: 5, idx: 0, seed: 0, players: [], cart: [], draft: [], placed: [], rec: null, career: { m: 0, w: 0, races: 0, hit: 0, stake: 0, back: 0, best: 0 }, careerU: null, ult: false, bans: [], pens: [], angry: 0, hist: [] });
  let S = fresh(), nav = ['menu'], cur = {}, race = null, res = null, cpu = [], gl = null, NET = null, netErr = '', pre = '';

  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { } }
  function restore(hot) { let d = hot && hot.v ? hot : null; if (!d) try { d = JSON.parse(localStorage.getItem(KEY)); } catch (e) { } if (d && d.v === 1) S = { ...fresh(), ...d }; }
  function setup() { // 対戦の seed とレース番号だけから、レースとCPUの買い目を作り直せる。みんなで遊ぶときの他の人の買い目は S.bets
    race = K.makeRace(S.seed, S.idx + 1); calc();
    cpu = S.online ? S.players.map((p, i) => (S.bets || [])[i] || []) : S.players.map((p, i) => i ? (p.start >= 100 ? K.cpuBets(race, p.kind, p.start, S.n - S.idx, i) : []) : []);
  }
  /* アルティメットモードでは、投げた物や破った馬券(S.bans)が増えるたびに結果を計算し直す */
  function calc() { const b = K.runRace(race); res = S.ult ? K.ultimate(race, b, S.bans || [], S.players.flatMap((p, i) => p.kind ? [p.seat ?? i] : [])) : b; }
  const voids = i => S.angry ? (i ? cpu[i] : S.placed).map((_, n) => n) : S.ult ? K.torn(S.bans, S.players[i].seat ?? i) : []; // その人の無効になった馬券(破ったもの。レース中止なら全部で、お金は戻らない)
  const myW = () => S.online ? me().seat : 0; let RV = null; // RV=表示中のレース画面。結果が変わったことを伝える
  const me = () => S.players[0], left = () => me().bal - K.stake(S.cart);
  const sq = (n, f, c) => `<span class="w8 ${c}" style="background:${WAKU[f - 1]};color:${WAKU_INK[f - 1]}">${n}</span>`;
  const w8 = (n, c = '', tot) => sq(n, K.frame(n, tot), c); // 馬番。色はその馬の枠の色
  const f8 = (f, c = '') => sq(f, f, c + ' fr'); // 枠番(枠連だけで使う)
  const chip = (type, n, c) => type === 'waku' ? f8(n, c) : w8(n, c), who1 = (type, n) => type === 'waku' ? `${n}枠<small>（${K.inFrame(n).join('・')}番）</small>` : race.horses[n - 1].name;
  const horsesOf = b => [...new Set(b.combos.flatMap(k => k.split(/[->]/).map(Number)))].flatMap(n => b.type === 'waku' ? K.inFrame(n) : [n]).sort((x, y) => x - y); // その馬券にからむ馬
  const ranked = () => { const v = p => S.phase === 'bet' ? p.start : p.bal, a = S.players.map((p, i) => ({ ...p, i })).sort((x, y) => v(y) - v(x) || x.i - y.i); a.forEach((p, k) => p.r = k && v(a[k - 1]) === v(p) ? a[k - 1].r : k + 1); return a; };
  const cond = () => `${race.surface}${race.dist}m・${race.venue.dir > 0 ? '左' : '右'}・${race.going}`;
  const selHTML = b => { const m = K.methods(b.type).find(x => x.name === b.method); return b.sel.map((c, i) => `${i ? '<span>–</span>' : ''}${m && m.cols.length > 1 ? `<span>${m.cols[i].l}</span>` : ''}${c.map(n => `<span class="hn">${chip(b.type, n, 's')}${who1(b.type, n)}</span>`).join('')}`).join(''); };
  const tname = b => `${T[b.type].name} ${b.method}${b.multi ? '（マルチ）' : ''}`;
  const pts = b => `${b.combos.length}点×${b.unit.toLocaleString()}円`;
  const oddsTxt = o => Array.isArray(o) ? `${o[0].toFixed(1)}〜${o[1].toFixed(1)}` : o >= 1000 ? Math.round(o).toLocaleString() : o.toFixed(1);

  /* ---------- 集会所 ---------- */
  const HOME = () => goto('home'), hero = body => `<div class="hero" id="hero"><h1>競馬ロワイヤル</h1>${mb}</div><div class="view lobby"><div class="in">${body}</div></div>`;
  function demo() { // 集会所の背景。集会所の中で画面が変わっても、映像はそのまま続ける
    if (gl.demo && gl.on) return gl.mount($('#hero'));
    const d = K.makeRace(77, 4), s = K.runRace(d); gl.stop(); gl.demo = true; gl.load(d, s); gl.preset = 'pack'; gl.t = 14; gl.dy = .25; gl.place(9); gl.cx = null; gl.mount($('#hero'));
    if (matchMedia('(prefers-reduced-motion:reduce)').matches) { gl.step(1); gl.r.render(gl.scene, gl.cam); } else gl.play(() => { gl.dy = .25 + Math.sin(gl.t * .12) * .5; if (gl.lead > d.dist - 80) { gl.t = 14; gl.place(9); gl.cx = null; } });
  }
  function lobby() {
    if (nav[0] === 'solo') solo(); else if (nav[0] === 'multi') multi(); else {
      app.innerHTML = hero(`<div class="modes">${S.held ? `<button id="cont"><b>続きから</b>第${S.held.idx + 1}戦／全${S.held.n}戦・所持金 ${yen(S.held.players[0].bal)}</button>` : ''}<button id="solo"><b>ひとりで遊ぶ</b>CPU 3人と対戦</button><button id="multi"><b>みんなで遊ぶ</b>合言葉で集まって、最大4人</button></div><button class="sec" id="how">遊び方</button>${S.career.races || S.careerU ? '<button class="sec" id="rec">これまでの成績</button>' : ''}`);
      if ($('#cont')) $('#cont').onclick = resume; $('#solo').onclick = () => goto('solo'); $('#how').onclick = () => goto('howto'); $('#multi').onclick = () => { netErr = ''; goto('multi'); }; if ($('#rec')) $('#rec').onclick = () => goto('career');
    }
    demo();
  }
  /* 途中の対戦は S.held にまるごと取っておき、最初の画面の「続きから」で戻る */
  const KEEP = ['phase', 'n', 'idx', 'seed', 'players', 'cart', 'draft', 'placed', 'rec', 'receipt', 'rc', 'kn', 'ev', 'ult', 'bans'];
  function goHome() { if (S.phase !== 'final') { S.held = {}; for (const k of KEEP) S.held[k] = S[k]; } S.phase = 'lobby'; save(); HOME(); }
  function resume() { const h = S.held; S.held = null; S.online = null; S.key = ''; Object.assign(S, h); setup(); nav = ['menu']; cur = {}; save(); draw(); }
  /* 右上のメニュー。ひとりで遊ぶときは、開いている間レースを止める */
  function menuOpen() {
    if ($('#sheet')) return; const inGame = S.phase !== 'lobby', racing = S.phase === 'race', d = document.createElement('div'); d.id = 'sheet'; if (racing && !S.online) { gl.pause = true; vo.stop(); snd.hush(); }
    const close = () => { d.remove(); removeEventListener('keydown', esc); if (gl) gl.pause = false; }, esc = e => { if (e.key === 'Escape') close(); }; addEventListener('keydown', esc);
    const esc2 = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
    const sw = (id, t, on) => `<button class="sw" id="${id}" role="switch" aria-checked="${on}"><span>${t}</span><i></i></button>`;
    const paint = msg => {
      d.innerHTML = `<div class="sb" role="dialog" aria-modal="true" aria-label="メニュー"><header><b>メニュー</b><button id="mx" aria-label="閉じる">✕</button></header>${sw('msn', '音', snd.on)}${sw('mvo', '音声の実況', vo.on)}
        ${S.phase === 'bet' ? sw('mpd', 'パドックの小窓', pip.on) : ''}${vo.on && snd.on ? `<button class="bt g2" id="mtry">声を試す</button><p class="vm" role="status">${esc2(msg || '')}</p>` : ''}
        ${inGame ? `<button class="bt g2" id="mhome">ホームに戻る</button><p>${S.online ? 'みんなとの対戦から抜けます。' : S.phase === 'final' ? '' : 'この対戦は保存され、「続きから」で再開できます。'}</p>` : ''}</div>`;
      $('#mx', d).onclick = close; $('#msn', d).onclick = () => { snd.toggle(); if (!snd.on) vo.stop(); paint(); }; if ($('#mpd', d)) $('#mpd', d).onclick = () => { pip.set(!pip.on); paint(); }; if ($('#mvo', d)) $('#mvo', d).onclick = () => { vo.toggle(); paint(); };
      if ($('#mtry', d)) $('#mtry', d).onclick = () => { const m = $('.vm', d); m.textContent = '話しています…'; vo.test((ok, why) => { m.textContent = ok ? '聞こえないときは、音量とマナーモードを確かめてください。' : `声を出せませんでした（理由：${why || '不明'}）`; }); };
      const h = $('#mhome', d); if (h) h.onclick = () => { if (S.online) { if (!h.dataset.y) { h.dataset.y = 1; h.className = 'bt g4'; h.textContent = S.online.host ? '本当に戻る（全員の対戦が終わります）' : '本当に戻る（この対戦には戻れません）'; return; } close(); return leave(); } close(); goHome(); };
    };
    d.onclick = e => { if (e.target === d) close(); }; paint(); document.body.append(d); $('#mx', d).focus();
  }
  const segN = () => `<b>レース数</b><div class="seg" id="ns">${[3, 5, 8, 12].map(n => `<button data-n="${n}" aria-pressed="${n === S.n}">${n}</button>`).join('')}</div>`;
  const segU = () => `<b>モード</b><div class="seg m2" id="us">${['通常', 'アルティメット'].map((t, i) => `<button data-u4="${i}" aria-pressed="${!!i === !!S.ult}">${t}</button>`).join('')}</div>${S.ult ? '<p class="fine ud">何が起こるか分からない競馬です。狼、隕石、落とし穴、地震…。バナナで転ばせたり、人参で加速させたり、唐辛子で火を吹かせたり、馬券を破って馬を速くしたりできます。</p>' : ''}`;
  function solo() {
    app.innerHTML = hero(`<div class="seats"><div><b>あなた</b>自分の目と勘で勝負</div>${K.CPUS.map(c => `<div><b>${c.name}</b>${c.note}</div>`).join('')}</div>
      ${segU()}${segN()}<button class="go" id="start"></button>${S.held ? '<p class="fine">新しく始めると、途中の対戦は消えます。</p>' : ''}<button class="sec" id="home">戻る</button>`);
    const lab = () => $('#start').textContent = `${yen(S.n * 10000)}でゲーム開始`; lab();
    $$('[data-u4]').forEach(b => b.onclick = () => { S.ult = b.dataset.u4 === '1'; save(); draw(); }); $('#ns').onclick = e => { const b = e.target.closest('button'); if (!b) return; S.n = +b.dataset.n; $$('#ns button').forEach(x => x.setAttribute('aria-pressed', x === b)); lab(); save(); };
    $('#home').onclick = HOME; $('#start').onclick = () => { S.held = null; S.online = null; S.key = ''; S.seed = Math.floor(Math.random() * 1e9); S.idx = 0; S.rc = 0; S.kn = 0; const m = S.n * 10000; S.players = [{ name: 'あなた', ch: S.ch || 0 }, ...K.CPUS.map(c => ({ name: c.name, kind: c.kind, ch: 5 }))].map(p => ({ ...p, bal: m, start: m })); begin(); };
  }
  function begin() { S.phase = 'bet'; S.cart = []; S.draft = []; S.placed = []; S.rec = null; S.bans = []; S.pens = []; S.angry = 0; S.lock = false; S.lk = ''; S.players.forEach(p => p.start = p.bal); S.ev = K.VER; setup(); nav = ['menu']; cur = {}; save(); draw(); }

  /* ---------- パドックの小窓 ---------- */
  const pip = (() => {
    const PK = 'keiba-paddock', LOOK = ['元気がない様子', '少し気配が薄い', '落ち着いて歩いている', '足取りが軽い', '気合十分、首を上げている']; let c = { on: true, big: false, who: 'h', x: null, y: null }, el = null, timer = 0, of = null; try { c = { ...c, ...JSON.parse(localStorage.getItem(PK)) }; } catch (e) { }
    const keep = () => { try { localStorage.setItem(PK, JSON.stringify(c)); } catch (e) { } }, W = () => Math.min(c.big ? 320 : 172, innerWidth - 12);
    const place = () => { if (!el) return; el.style.width = W() + 'px'; const w = el.offsetWidth, h = el.offsetHeight, x = c.x ?? innerWidth - w - 8, y = c.y ?? innerHeight - h - 62; el.style.left = Math.max(4, Math.min(innerWidth - w - 4, x)) + 'px'; el.style.top = Math.max(4, Math.min(innerHeight - h - 4, y)) + 'px'; document.body.style.setProperty('--pip', Math.max(0, Math.min(innerHeight * .6, innerHeight - el.offsetTop - 40)) + 'px'); }; // 小窓に隠れた所まで、下の内容をスクロールできるように余白を足す
    // 騎手のようすはレースの番号から決まるので、みんなで遊ぶときも全員に同じものが見える。9種類を出し切ってから、2回目に入る
    const scene = i => { const r = K.rng(race.seed * 3 + race.no * 101), a0 = [...Array(SCENE_COUNT).keys()].map(k => [r(), k]).sort((x, y) => x[0] - y[0]).map(x => x[1]), a = [...a0, ...a0.filter(k => k !== 2)].slice(0, K.N), z = race.horses.findIndex(h => h.jk.id === 15), n = a.indexOf(2); if (z >= 0) { const t = a[z]; a[z] = 2; a[n] = t; } return a[i]; }; // 寝坊 ゆうたは、いつも寝ている
    let at = 0; const cap = () => {
      const h = race.horses[at], j = c.who === 'j', v = $('.pj', el); let t = LOOK[h.cond], n = h.name; if (j) { const q = jockeyScene(h.jk.id, K.frame(h.no) - 1, scene(at), K.second(h.no)); v.innerHTML = q.svg; t = q.text; n = h.jk.name; } v.hidden = !j; $('.pc', el).innerHTML = `${w8(h.no, 's')}<span><b>${n}</b>${t}</span>`; $$('[data-m]', el).forEach(b => b.setAttribute('aria-pressed', b.dataset.m === c.who));
      if (j) gl.stop(); else if (!gl.on) gl.play(); // 騎手を見ている間は3Dを止めて電池を節約
    }, go3 = (i, hold) => { at = (i + K.N) % K.N; gl.show(at); cap(); clearInterval(timer); timer = setInterval(() => go3(at + 1), hold ? 14000 : 6500); };
    const hide = () => { if (!el) return; clearInterval(timer); el.remove(); el = null; document.body.style.setProperty('--pip', '0px'); of = null; if (gl && gl.pad) { gl.stop(); gl.pad = null; } };
    function open() {
      el = document.createElement('section'); el.id = 'pip'; el.setAttribute('aria-label', 'パドックの小窓'); el.innerHTML = '<div class="ps"><div class="pj" hidden></div><div class="pg"></div><b class="pt">パドック</b><button class="pb1" data-a="size" aria-label="大きさを変える"><svg viewBox="0 0 24 24"><path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7"/></svg></button><button class="pb1" data-a="x" aria-label="パドックを閉じる"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button><button class="pn" data-a="-1" aria-label="前の馬">‹</button><button class="pn r" data-a="1" aria-label="次の馬">›</button><div class="pm"><button data-m="h">馬</button><button data-m="j">騎手</button></div></div><div class="pc"></div>';
      document.body.append(el); const d = $('.pg', el), pc = $('.pc', el); let s = null;
      for (const t of [d, pc]) { t.onpointerdown = e => { const b = el.getBoundingClientRect(); s = [e.clientX - b.left, e.clientY - b.top]; t.setPointerCapture(e.pointerId); el.classList.add('mv'); }; t.onpointermove = e => { if (!s) return; c.x = e.clientX - s[0]; c.y = e.clientY - s[1]; place(); }; t.onpointerup = t.onpointercancel = () => { if (!s) return; s = null; el.classList.remove('mv'); c.x = el.offsetLeft; c.y = el.offsetTop; keep(); }; }
      el.onclick = e => { const m = e.target.closest('[data-m]'); if (m) { c.who = m.dataset.m; keep(); return go3(at, true); } const b = e.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a; if (a === 'x') api.set(false); else if (a === 'size') { const o = el.offsetWidth, r = el.offsetLeft + o / 2 > innerWidth / 2; c.big = !c.big; if (c.x !== null && r) c.x += o - W(); place(); keep(); } else go3(at + +a, true); };
    }
    const api = {
      get on() { return c.on; },
      sync() { if (!gl || S.phase !== 'bet' || !c.on || !race) return hide(); if (el && of === race) return; if (!el) open(); of = race; gl.paddock(race); gl.mount($('.ps', el)); place(); go3(0); },
      set(v) { c.on = v; keep(); if (!v) hide(); else { c.x = c.y = null; api.sync(); } $$('.padbtn').forEach(b => b.setAttribute('aria-pressed', v)); }, show(n) { if (el) go3(n - 1, true); }
    };
    addEventListener('resize', place); addEventListener('click', e => { const h = e.target.closest('[data-h]'), b = e.target.closest('.padbtn'); if (h) api.show(+(h.dataset.s || h.dataset.h)); if (b) api.set(!c.on); }); return api;
  })();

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
    return `<div class="top"><div class="in"><div class="r"><b class="race">${race.venue.name} ${S.idx + 1}R</b><b class="num" style="margin-left:auto">${yen(me().bal)}</b>${mb}</div><div class="r"><small>${cond()}</small><small>第${S.idx + 1}/${S.n}戦・いま${r}位</small></div></div></div>`;
  }
  const shell = (body, foot = '') => { app.innerHTML = `${top()}<div class="view"><div class="in">${body}</div></div>${foot ? `<div class="foot"><div class="in">${foot}</div></div>` : ''}`; };
  /* 投票画面の共通の枠: 上に見出し、左上に戻る、灰色のパンくず、下に黒い帯 */
  function scr(title, crumb, body, o = {}) {
    const back = o.back === undefined ? (nav.length > 1 ? label(nav[nav.length - 2]) : '') : o.back;
    app.innerHTML = `<div class="pat"><header>${back ? `<button class="bk" id="back">${back}</button>` : '<i></i>'}<h1>${title}</h1><div class="hr">${o.right ? `<button class="rt" id="right">${o.right}</button>` : ''}${mb}</div></header><div class="pv"><div class="pw">${crumb ? `<div class="cr"><span>${crumb}</span>${o.cr || ''}</div>` : ''}${body}</div></div><footer><button id="tomenu">トップメニュー</button>${S.online ? `<span id="cd" class="num" role="timer">${cdText()}</span>` : ''}<span>所持金 <b class="num">${yen(me().bal)}</b></span></footer></div>`;
    if (back) $('#back').onclick = o.onback || (() => { nav.pop(); draw(); });
    if (o.right) $('#right').onclick = o.onright; $('#tomenu').onclick = () => goto('menu');
  }
  const base = () => `${race.venue.name}${day} ＞ ${S.idx + 1}R`;
  const crumb = (...a) => [base(), ...a].filter(Boolean).join(' ＞ ');
  const ibtn = (k, name) => `<button class="ib" data-i="${k}" aria-label="${name}の説明"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.2"/><path d="M12 11v5.4M12 7.4v.2"/></svg></button>`; // 式別と方式の右の小さな「i」
  const trows = l => `<div class="rows">${l.map(([k, t, i, n]) => `<div class="rw"><button data-g="${k}"><b>${t}</b></button>${ibtn(i || k, n || T[k].name)}</div>`).join('')}</div>`, mrows = () => trows(K.methods(cur.type).map(m => [m.id, m.name, 'm:' + m.id, m.name]));
  const rows = l => `<div class="rows">${l.map(([d, t, s, c]) => `<button ${d ? `data-g="${d}"` : 'disabled'} class="${c || ''}"><b>${t}</b><span>${s || ''}</span></button>`).join('')}</div>`;
  const G = (t, id, c = 'g1') => `<button class="bt ${c}" id="${id}">${t}</button>`;
  const onRows = f => $$('[data-g]').forEach(b => b.onclick = () => f(b.dataset.g));
  const nums = b => { // 買い目を「01－02,03」の形で書く
    const wk = b.type === 'waku', pd = n => wk ? String(n) : pad(n), j = c => c.map(pd).join(','), o = T[b.type].ordered;
    if (b.combos.length === 1) return b.combos[0].split(/[->]/).map(n => pd(+n)).join(o ? '→' : '－');
    return b.sel.length === 1 ? j(b.sel[0]) : b.sel.map(j).join(b.method === 'フォーメーション' && o ? '→' : '－');
  };
  const mline = b => `${T[b.type].name}${b.method === '通常' ? '' : b.method}${b.multi ? 'マルチ' : ''}`;
  const vrow = (b, i, tap) => `<${tap ? `button data-e="${i}"` : 'div'} class="vr"><span>(${i + 1})</span><span><b>${race.venue.name}${day}${S.idx + 1}R</b><br>${mline(b)}</span><span class="num"><b>${nums(b)}</b><br>${b.combos.length > 1 ? `${b.combos.length}組 各` : ''}${b.unit ? yen(b.unit) : '金額未入力'}<br>${rangeTxt(b.type, b.combos)}倍</span><em>${tap ? '›' : ''}</em><span class="nz">${[...new Set(b.sel.flat())].sort((x, y) => x - y).map(n => `<span class="hn">${chip(b.type, n, 's')}${who1(b.type, n)}</span>`).join('')}</span></${tap ? 'button' : 'div'}>`;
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

  /* 馬番を選ぶ画面のオッズ。選んでいる式別で、その馬がからむ組のうち一番低いオッズを出す。すでに選んだ馬があれば、その馬との組に絞る。
     戻り値 { v: 表示, c: 色 }。組が1つに決まればそのままのオッズ、複数あれば「最低〜」 */
  const lowO = o => Array.isArray(o) ? o[0] : o, highO = o => Array.isArray(o) ? o[1] : o;
  function pickOdds(i, h) {
    const m = cur.m, type = cur.type, od = race.odds[type], n = T[type].n, all = cur.type === 'waku' ? [1, 2, 3, 4, 5, 6, 7, 8] : race.horses.map(x => x.no), has = k => k.split(/[->]/).map(Number).includes(h), rest = cur.sel[i].filter(x => x !== h); let ks;
    if (n === 1) ks = [String(h)];
    else if (m.box || m.pick) ks = Object.keys(od).filter(k => { const x = k.split(/[->]/).map(Number); return x.includes(h) && (rest.length < n ? rest.every(y => x.includes(y)) : x.every(y => y === h || rest.includes(y))); });
    else if (m.rep && i === 1) ks = K.expand(type, m, [cur.sel[0], rest.length ? [...rest, h] : all], false).filter(has);
    else ks = K.expand(type, m, m.cols.map((_, j) => j < i ? cur.sel[j] : j === i ? [h] : all), false);
    if (!ks.length) return { v: '－', c: '' }; const lo = Math.min(...ks.map(k => lowO(od[k]))); return ks.length === 1 ? { v: oddsTxt(od[ks[0]]), c: red(od[ks[0]], n === 1) } : { v: oddsTxt(lo) + '〜', c: red(lo, false) };
  }
  const rangeO = (type, ks) => { const od = race.odds[type], lo = Math.min(...ks.map(k => lowO(od[k]))), hi = Math.max(...ks.map(k => highO(od[k]))); return [lo, hi]; }, rangeTxt = (type, ks) => { const [a, b] = rangeO(type, ks); return a === b ? oddsTxt(a) : `${oddsTxt(a)}〜${oddsTxt(b)}`; };
  /* 馬の一覧。資料と同じ「枠番・馬名・単勝オッズ・レ点」の並び */
  const fno = n => `<span class="wn1"><small>${K.frame(n)}枠</small>${w8(n)}</span>`, hlist = (on, off = [], step = -1) => `<div class="hs wide"><div class="hh"><span>枠・馬番</span><span>馬名</span><span>${step < 0 ? '単勝' : T[cur.type].name}オッズ</span><span></span></div>${race.horses.map(h => `<button data-h="${h.no}" aria-pressed="${on.includes(h.no)}" ${off.includes(h.no) ? 'disabled' : ''}>${fno(h.no)}<b>${h.name}</b>${(o => `<span class="num ${o.c}" data-o="${h.no}">${o.v}</span>`)(step < 0 ? { v: h.odds.toFixed(1), c: red(h.odds, 1) } : off.includes(h.no) ? { v: '－', c: '' } : pickOdds(step, h.no))}<i class="ck"></i></button>`).join('')}</div>`;
  /* 枠の一覧。その枠に入っている馬の名前も出す */
  const flist = (on, off, step) => `<div class="hs"><div class="hh"><span>枠番</span><span>入っている馬</span><span>枠連オッズ</span><span></span></div>${[1, 2, 3, 4, 5, 6, 7, 8].map(f => { const o = off.includes(f) ? { v: '－', c: '' } : pickOdds(step, f), hs = K.inFrame(f); return `<button class="fw" data-h="${f}" data-s="${hs[0]}" aria-pressed="${on.includes(f)}" ${off.includes(f) ? 'disabled' : ''}>${f8(f)}<b>${hs.map(h => `<span>${h} ${race.horses[h - 1].name}</span>`).join('')}</b><span class="num ${o.c}" data-o="${f}">${o.v}</span><i class="ck"></i></button>`; }).join('')}</div>`;
  function pickStep(i, next, prev) { // 1画面で1つの役割(軸・相手・1着…)だけを選ぶ
    const m = cur.m, c = m.cols[i], wk = cur.type === 'waku', dbl = h => wk && K.inFrame(h).length > 1, unit = wk ? '枠' : '頭', what = m.cols.length > 1 ? c.l : '馬', lim = m.pick || 0;
    const used = m.id === 'f' ? [] : cur.sel.flatMap((x, j) => j < i ? x : []).filter(h => !dbl(h)); // 2頭いる枠は、同じ枠どうしの組でも買える
    const tip = !c.multi ? (wk ? '1つ選択してください。' : '1頭選択してください。') : lim ? `${lim}頭選択してください。` : m.box ? `${T[cur.type].n}${unit}以上選択してください。` : '選択してください（複数可）。';
    const min = !c.multi ? 1 : lim || (m.box ? T[cur.type].n : m.rep && i === 1 ? T[cur.type].n - 1 : 1), ok = () => cur.sel[i].length >= min && (!lim || cur.sel[i].length === lim);
    const ti = what === '馬' ? (wk ? '枠番' : '馬番') : what; scr(ti, crumb(T[cur.type].name, m.id === 'n' ? '' : m.name), `<p class="tip">${ti}を${tip}</p>${(wk ? flist : hlist)(cur.sel[i], used, i)}${c.multi ? G('決定', 'ok') : ''}${T[cur.type].n > 1 ? `<p class="tip">${T[cur.type].name}のオッズです。「〜」は、選んだ${wk ? '枠' : '馬'}と組んだ中で一番低いオッズです。${wk ? (m.box ? '同じ枠どうしの組は、ボックスには入りません。' : '2頭いる枠は、同じ枠どうしの組も選べます。') : ''}</p>` : ''}`);
    const sync = () => { $$('[data-h]').forEach(b => b.setAttribute('aria-pressed', cur.sel[i].includes(+b.dataset.h))); $$('[data-o]').forEach(e => { const n = +e.dataset.o; if (used.includes(n)) return; const o = pickOdds(i, n); e.textContent = o.v; e.className = 'num ' + o.c; }); if (c.multi) $('#ok').disabled = !ok(); };
    $$('[data-h]').forEach(b => b.onclick = () => {
      const h = +b.dataset.h, s = cur.sel[i];
      if (!c.multi) { cur.sel[i] = [h]; if (m.id !== 'f' && !dbl(h)) cur.sel.forEach((o, j) => { if (j > i) cur.sel[j] = o.filter(x => x !== h); }); return next(); }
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

  /* 式別の説明。例は「1着3番・2着7番・3着5番」で決まったレース */
  const HELP = {
    tan: ['1着になる馬を当てます。', '選ぶのは1頭。一番シンプルな買い方です。'], fuku: ['3着までに入る馬を当てます。', '1着でも3着でも当たりです。当たりやすいぶん、払い戻しは少なめです。'],
    waku: ['1着と2着の「枠」の組み合わせを当てます。', '馬番ではなく枠番で選びます。5〜8枠には2頭ずつ入っていて、同じ枠のどちらの馬が来ても当たりです。馬連より当たりやすく、払い戻しは控えめです。'], uren: ['1着と2着の2頭を当てます。', 'どちらが1着でも当たりです。'],
    wide: ['3着までに入る2頭を当てます。', '2頭とも3着以内なら、順番は問いません。当たりの組が3つあります。'], utan: ['1着と2着の2頭を、順番どおりに当てます。', '馬連より難しいぶん、払い戻しは多めです。'],
    fuku3: ['1着から3着までの3頭を当てます。', '順番は問いません。'], tan3: ['1着から3着までの3頭を、順番どおりに当てます。', '一番難しく、一番大きな払い戻しが狙えます。']
  };
  function popup(title, html, onClose) {
    if ($('#tip')) return; const d = document.createElement('div'), from = document.activeElement; d.id = 'tip'; d.innerHTML = `<div class="tb1" role="dialog" aria-modal="true" aria-label="${title}の説明"><header><b>${title}</b><button id="tx" aria-label="閉じる">✕</button></header>${html}</div>`;
    const close = () => { d.remove(); onClose?.(); removeEventListener('keydown', esc); from?.focus?.({ preventScroll: true }); }, esc = e => { if (e.key === 'Escape') close(); }; d.onclick = e => { if (e.target === d || e.target.closest('#tx')) close(); }; addEventListener('keydown', esc); document.body.append(d); $('#tx', d).focus();
  }
  const combo = (type, w) => `<span>${w.split(/[->]/).map(n => chip(type, +n)).join(T[type].ordered ? '<i>→</i>' : '<i>－</i>')}</span>`, dl = l => `<dl>${l.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl>`;
  function typeHelp(k) {
    const top = [3, 7, 5], win = K.winners(k, top), all = Object.keys(race.odds[k]).length;
    popup(T[k].name, `<p class="t1">${HELP[k][0]}</p><p>${HELP[k][1]}</p><div class="ex"><p>たとえば、こう決まったら</p><div class="po">${top.map((n, i) => `<span>${i + 1}着${w8(n)}${k === 'waku' ? K.frame(n) + '枠' : ''}</span>`).join('')}</div><p>当たりの馬券</p><div class="wn">${win.map(w => combo(k, w)).join('')}</div></div>${dl([['組み合わせ', all + '通り'], ['勘で1点買って当たる確率', `約${(win.length / all * 100).toFixed(win.length / all < .01 ? 1 : 0)}%`]])}`);
  }
  /* 方式の説明。例の点数と組は、実際の買い目の計算(K.expand)から出す */
  function methodHelp(type, id) {
    const m = K.methods(type).find(x => x.id === id), { n, ordered: o, name } = T[type], pos = id.slice(1).split('・'), two = m.cols.length === 3 && /^[ay]/.test(id);
    const [a, b, sel] = type === 'waku' ? {
      n: ['枠を2つ選びます。', '買うのは1組だけです。2頭いる枠なら「7－7」のように、同じ枠を2回選べます。その枠の2頭が1着と2着になれば当たりです。', [[3], [7]]],
      a: ['軸の枠1つと、相手の枠を組み合わせて買います。', '軸の枠の馬が2着までに入り、相手の枠の馬も入れば当たりです。2頭いる枠は、相手にも同じ枠を選べます。', [[7], [3, 5, 7]]],
      b: ['選んだ枠の組み合わせを、全部まとめて買います。', '選んだ枠どうしで決まれば当たりです。「7－7」のような同じ枠どうしの組は入らないので、欲しいときは通常かながしで足します。', [[1, 3, 5, 7]]],
      f: ['1つ目と2つ目の枠の候補を、いくつでも選べます。', 'できる組み合わせを全部買います。両方で同じ枠を選ぶと、2頭いる枠なら同じ枠どうしの組も入ります。', [[3, 7], [1, 5, 7]]]
    }[id] : id === 'n' ? [o ? '着順ごとに1頭ずつ選びます。' : `${n}頭を選びます。`, '買うのは1組だけです。お金をかけずに、1点で勝負したいときに向いています。', o ? [[3], [7], [5]].slice(0, n) : [[3, 7, 5].slice(0, n)]]
      : id === 'b' ? ['選んだ馬の組み合わせを、全部まとめて買います。', o ? '順番違いもすべて買うので、選んだ馬どうしで決まれば必ず当たります。そのぶん点数は多くなります。' : '選んだ馬どうしで決まれば当たりです。本命を1頭に絞れないときに向いています。', [n === 3 && o ? [3, 5, 7] : [1, 3, 5, 7]]]
      : id === 'f' ? [o ? '着順ごとに、候補の馬を何頭でも選べます。' : `1頭目${n === 3 ? '、2頭目、3頭目' : 'と2頭目'}の候補を、何頭でも選べます。`, `できる組み合わせを全部買います。「${o ? '1着はこの馬、2着は手広く' : '本命は絞って、相手は手広く'}」のように、細かく決めたいときに向いています。`, n === 2 ? [[3, 7], [1, 5, 7]] : [[3], [5, 7], [1, 5, 7]]]
      : two ? [id === 'a2' ? '軸の2頭と、相手の馬を1頭ずつ組み合わせます。' : `軸の2頭の着順を、${pos[0]}着と${pos[1]}着に決めます。`, id === 'a2' ? '軸の2頭がどちらも3着までに入り、相手の1頭も入れば当たりです。' : `残りの${[1, 2, 3].find(x => !pos.includes(String(x)))}着に、相手のどれかが入れば当たりです。`, [[3], [7], [1, 5, 8]]]
      : ['軸の馬1頭と、相手の馬を組み合わせて買います。', o ? `軸の馬が${{ a1: 1, a2: 2, x1: 1, x2: 2, x3: 3 }[id]}着になり、残りに相手の馬が入れば当たりです。` : `軸の馬が${type === 'wide' || n === 3 ? '3着まで' : '2着まで'}に入り、${n === 3 ? '残りの2頭も相手の中から出れば' : '相手の馬も入れば'}当たりです。「この馬は来る」と思うときに向いています。`, [[3], [1, 5, 7]]];
    const ks = K.expand(type, m, sel, false), mk = m.multi ? K.expand(type, m, sel, true).length : 0;
    popup(m.name, `<p class="t1">${a}</p><p>${b}</p><div class="ex"><p>たとえば、${name}でこう選ぶと</p><div class="ps2">${m.cols.map((c, i) => `<span><b>${c.l}</b>${sel[i].map(x => chip(type, x)).join('')}</span>`).join('')}</div><p>買うことになる馬券</p><div class="wn sm2">${ks.slice(0, 6).map(w => combo(type, w)).join('')}${ks.length > 6 ? `<em>ほか${ks.length - 6}組</em>` : ''}</div></div>${dl([['点数', ks.length + '点'], ['1点100円ずつ買うと', yen(ks.length * 100)]])}${mk ? `<p class="mn"><b>マルチ</b>を付けると、軸の馬の着順を問わなくなります。この例では${ks.length}点が${mk}点に増えます。</p>` : ''}`);
  }
  addEventListener('click', e => { const b = e.target.closest('.ib'); if (!b) return; const k = b.dataset.i; if (k.startsWith('m:')) methodHelp(cur.type, k.slice(2)); else typeHelp(k); });

  const P = {
    menu() {
      const broke = me().bal < 100 && !S.placed.length, done = S.placed.length > 0, wait = S.cart.length || S.draft.length;
      scr('ゲーム内投票', '', `<div class="ic">${icon('money', 'yen', '入出金メニュー', 'c1')}<button class="padbtn c4" aria-pressed="${pip.on}"><i><svg viewBox="0 0 48 48" aria-hidden="true"><path d="M7 11h34v26H7zM25 24h12v9H25z"/></svg></i>パドック</button><span></span><span></span>${broke ? '' : icon('place:n', 'card', '通常投票', 'c2') + icon('place:o', 'odds', 'オッズ投票', 'c2')}${icon('refer', 'doc', '照会メニュー', 'c3')}${icon('info', 'horse', '情報メニュー', 'c3')}</div>
        <div class="cr"><span>次のレース${S.ult ? '（アルティメット）' : ''}</span><span>第${S.idx + 1}戦／全${S.n}戦</span></div><div class="nx"><p><b>${race.venue.name} ${S.idx + 1}R</b><br>${cond()}</p><p class="num">締切 ${post(S.idx)}<br>いま${ranked().find(p => p.i === 0).r}位</p></div>
        ${broke ? '<p class="tip">所持金が尽きたので、このレースは観戦です。</p>' : ''}
        ${wait ? `<div class="pb">${S.cart.length ? G(`投票一覧（${S.cart.length}件・未投票）`, 'c', 'g2') : ''}${S.draft.length ? G(`オッズ投票の金額入力（${S.draft.length}件）`, 'd', 'g2') : ''}</div>` : ''}
        <div class="pb">${G(S.online ? (done || broke ? '投票を終えて待つ' : '買わずに待つ') : done || broke ? 'レース開始' : '買わずにレースを見る', 'run', done || broke ? 'g3' : 'g2')}</div>${done ? vlist(S.placed, false, '購入金額') : ''}${S.online ? `<div class="cr"><span>みんなの状況</span><span>合言葉 ${S.online.code}</span></div><div id="who">${who()}</div><div class="pb">${G('部屋を出る', 'out', 'g2')}</div>` : ''}`, { back: '' });
      bindOut();
      $$('[data-p]').forEach(b => b.onclick = () => { cur = { os: [] }; go(b.dataset.p); }); $('#run').onclick = ready;
      if ($('#c')) $('#c').onclick = () => goto('menu', 'cart'); if ($('#d')) $('#d').onclick = () => goto('menu', 'oamt');
    },
    place(w) { const vs = ['潮見', '高嶺', '白樺', '桜坂']; scr('競馬場名', '', rows(vs.map(v => v === race.venue.name ? ['race:' + w, v + day] : ['', v + day, '発売なし', 'off']))); onRows(go); },
    race(w) {
      const l = []; for (let i = 0; i < S.n; i++) { const r = i === S.idx ? race : K.makeRace(S.seed, i + 1); if (r.venue.name === race.venue.name) l.push(i === S.idx ? [w === 'o' ? 'okind' : 'type', `${i + 1}R　${r.surface}${r.dist}m`, post(i)] : ['', `${i + 1}R　${r.surface}${r.dist}m`, i < S.idx ? '確定' : '発売前', 'off']); }
      scr('レース', race.venue.name + day, rows(l), { cr: '<span>締切時刻</span>' }); onRows(go);
    },
    type() { scr('式別', crumb(), trows(Object.entries(T).map(([k, v]) => [k, v.name]))); onRows(t => { cur.type = t; const m = K.methods(t); if (m.length > 1) go('method'); else chooseMethod('n', 'pick', 'amt'); }); },
    method() { scr('方式', crumb(T[cur.type].name), mrows()); onRows(id => chooseMethod(id, 'pick', 'amt')); },
    pick(i) { i = +i; pickStep(i, () => go(i + 1 < cur.m.cols.length ? 'pick:' + (i + 1) : 'amt')); },
    amt() {
      const m = cur.m, r = (g, l, v) => `<button data-g="${g}" class="kv"><span>${l}</span><b>${v}</b><em>›</em></button>`;
      const combos = () => cur.combos = K.expand(cur.type, m, cur.sel, cur.multi); combos();
      scr('金額入力', '', `<div class="rows">${r('place:n', '競馬場名', race.venue.name + day)}${r('race:n', 'レース', S.idx + 1 + 'R')}${r('type', '式別', T[cur.type].name)}${K.methods(cur.type).length > 1 ? r('method', '方式', m.name) : ''}${m.cols.map((c, i) => r('pick:' + i, m.cols.length > 1 ? c.l : cur.type === 'waku' ? '枠番' : '馬番', cur.sel[i].length === 1 ? chip(cur.type, cur.sel[i][0], 's') + ' ' + who1(cur.type, cur.sel[i][0]) : cur.sel[i].map(n => chip(cur.type, n, 's')).join(' '))).join('')}</div>
        <div class="sum r">${m.multi ? '<label class="mu"><input type="checkbox" id="multi">マルチ</label>' : '<span></span>'}<b id="cnt"></b></div><div class="sum r2"><span>${T[cur.type].name}オッズ</span><b class="num" id="od"></b></div><div class="sum r2" id="pyr" hidden><span>当たったときの払い戻し</span><b class="num" id="py"></b></div><div class="am"><label>金額 <input id="unit" type="text" inputmode="numeric" autocomplete="off" maxlength="5">00円</label></div><p class="er" id="err" role="alert"></p>
        <div class="pb">${G('セット', 'set')}<div class="half">${G('分割して展開セット', 'split')}<button class="ln" id="q">※分割して展開セットとは</button></div><p class="tip" id="qa" hidden>組み合わせを1点ずつに分けて投票一覧へ入れます。1点ごとに金額を変えたり、不要な組を消したりできます。</p></div>`);
      const sync = () => { const n = cur.combos.length, tot = n * cur.unit * 100, bad = !n ? '有効な組み合わせがありません。' : tot > left() ? `購入限度額（残り${yen(left())}）を超えています。` : ''; $('#cnt').textContent = `組数 ${n}　計 ${yen(tot)}`; $('#od').textContent = n ? rangeTxt(cur.type, cur.combos) + '倍' : '－'; $('#pyr').hidden = !n || !cur.unit; if (n && cur.unit) { const [a, b] = rangeO(cur.type, cur.combos).map(x => Math.round(x * cur.unit * 100)); $('#py').textContent = a === b ? yen(a) : `${a.toLocaleString()}〜${yen(b)}`; } $('#err').textContent = bad; $('#set').disabled = $('#split').disabled = !cur.unit || !!bad; };
      $('#unit').value = cur.unit || ''; $('#unit').oninput = e => { cur.unit = num(e.target); sync(); };
      if (m.multi) { $('#multi').checked = !!cur.multi; $('#multi').onchange = e => { cur.multi = e.target.checked; combos(); sync(); }; }
      onRows(g => { const i = nav.lastIndexOf(g); if (i >= 0) nav = nav.slice(0, i + 1); else nav.push(g); draw(); }); $('#q').onclick = () => $('#qa').hidden = !$('#qa').hidden;
      const one = { type: cur.type, method: m.name, unit: 0 }, put = l => { S.cart.push(...l); save(); goto('menu', 'cart'); };
      $('#set').onclick = () => put([{ ...one, multi: !!(cur.multi && m.multi), sel: cur.sel.map(c => [...c]), combos: cur.combos, unit: cur.unit * 100 }]);
      $('#split').onclick = () => put(cur.combos.map(k => ({ ...one, method: '通常', multi: false, sel: T[cur.type].ordered ? k.split('>').map(n => [+n]) : [k.split('-').map(Number)], combos: [k], unit: cur.unit * 100 }))); sync();
    },
    cart() {
      const last = cur.m ? cur.m.cols.length - 1 : -1, lt = last >= 0 ? (last ? cur.m.cols[last].l : cur.type === 'waku' ? '枠番' : '馬番') + 'から続けて入力' : '場名から続けて入力', b2 = x => `<div class="pb">${G(lt, 'k' + x, 'g2')}${G('入力終了', 'e' + x)}</div>`;
      scr('投票一覧', '', S.cart.length ? `${b2(1)}${vlist(S.cart, true)}${b2(2)}` : `<p class="tip">投票内容がありません。</p><div class="pb">${G(lt, 'k1', 'g2')}</div>`, { back: '', right: S.cart.length ? '全削除' : '', onright: () => { S.cart = []; save(); draw(); } });
      const again = () => { if (last < 0) return goto('menu', 'place:n'); const ty = K.methods(cur.type).length > 1 ? ['method'] : []; cur.sel[last] = []; goto('menu', 'place:n', 'race:n', 'type', ...ty, ...cur.m.cols.map((_, i) => 'pick:' + i)); };
      for (const x of [1, 2]) { if ($('#k' + x)) $('#k' + x).onclick = again; if ($('#e' + x)) $('#e' + x).onclick = () => goto('menu', 'cart', 'confirm'); }
      $$('[data-e]').forEach(b => b.onclick = () => go('edit:' + b.dataset.e));
    },
    edit(i) {
      const b = S.cart[i]; if (!b) return goto('menu', 'cart'); const room = left() + K.stake([b]);
      scr('投票内容', '', `<div class="rows"><div class="kv"><span>レース</span><b>${race.venue.name}${day}${S.idx + 1}R</b></div><div class="kv"><span>式別・方式</span><b>${tname(b)}</b></div><div class="kv"><span>買い目</span><b class="sel">${selHTML(b)}</b></div><div class="kv"><span>オッズ</span><b class="num">${rangeTxt(b.type, b.combos)}倍${b.combos.length > 1 ? `（${b.combos.length}組）` : ''}</b></div></div><div class="am"><label>金額 <input id="unit" type="text" inputmode="numeric" autocomplete="off" maxlength="5" value="${b.unit / 100}">00円</label></div><p class="er" id="err" role="alert"></p><div class="two">${G('削除', 'del', 'g4')}${G('変更', 'chg')}</div>`);
      $('#del').onclick = () => { S.cart.splice(i, 1); save(); nav.pop(); draw(); };
      $('#chg').onclick = () => { const u = num($('#unit')) * 100; if (!u || u * b.combos.length > room) { $('#err').textContent = u ? '購入限度額を超えています。' : '金額を入力してください。'; return; } b.unit = u; save(); nav.pop(); draw(); };
    },
    confirm() {
      const tot = K.stake(S.cart);
      scr('合計金額入力', '', `<p class="tip">下記の投票内容を確認のうえ、合計金額を入力して投票してください。</p>${vlist(S.cart)}<div class="am sp"><span>合計金額</span><label><input id="sum" type="text" inputmode="numeric" autocomplete="off" style="width:150px" aria-label="合計金額">円</label></div><p class="er" id="err" role="alert"></p><p class="bx">合計金額を入れて「投票」を押すと、投票が完了します。投票後の取消や変更はできません。</p><div class="two">${G('修正', 'fix', 'g4')}${G('投票', 'vote')}</div>`, { back: '' });
      $('#fix').onclick = () => goto('menu', 'cart');
      $('#vote').onclick = () => {
        const er = t => { $('#err').textContent = t; }; if (num($('#sum')) !== tot) return er('合計金額が一致しません。'); if (tot > me().bal) return er('購入限度額を超えています。'); if (S.cart.length > 255) return er('1回に投票できるのは255件までです。');
        S.rc = (S.rc || 0) + 1; S.kn = (S.kn || 0) + S.cart.length; me().bal -= tot; S.receipt = { no: String(S.rc).padStart(4, '0'), at: new Date().toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit' }), tot, l: S.cart }; S.placed.push(...S.cart); S.cart = []; save(); tellBets(); snd.ticket(); goto('menu', 'receipt');
      };
    },
    receipt() {
      const r = S.receipt, kv = (a, b) => `<div><span>${a}</span><b class="num">${b}</b></div>`;
      scr('投票結果', '', `<p class="tip">投票を以下のとおり受け付けました。</p><div class="rc">${kv('受付番号', r.no)}${kv('受付時刻', r.at)}${kv('受付件数', r.l.length)}${kv('購入金額', yen(r.tot))}${kv('購入限度額', yen(me().bal))}${kv('購入可能件数', (9000 - S.kn).toLocaleString() + '件')}</div><div class="pb">${G('トップメニュー', 'a1', 'g2')}${G('続けて通常投票', 'a2', 'g2')}${G('続けてオッズ投票', 'a3', 'g2')}</div>${vlist(r.l, false, '購入金額')}<div class="pb">${G(S.online ? '投票を終えて待つ' : 'レース開始', 'run', 'g3')}</div>`, { back: '' });
      $('#a1').onclick = () => goto('menu'); $('#a2').onclick = () => { cur = {}; goto('menu', 'place:n'); }; $('#a3').onclick = () => { cur = { os: [] }; goto('menu', 'place:o'); }; $('#run').onclick = ready; if (me().bal < 100) $('#a2').disabled = $('#a3').disabled = true;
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
      scr('式別', crumb({ t: '式別', p: '人気順', h: `馬から ＞ ${cur.hs.length}頭` }[cur.kind]), `${trows(l.map(([k, v]) => [k, `${v.name}<small>（選択中件数：${oc(k)}）</small>`]))}${osum()}<p class="tip" style="color:var(--red)">※合計件数は、このレースで選択中の件数の合計です。</p><div class="pb">${G('金額入力画面へ', 'am')}</div>`);
      onRows(t => { cur.type = t; cur.sort = cur.kind === 'h' ? 'n' : 'o'; cur.pg = 0; cur.m = null; if (cur.kind === 't' && K.methods(t).length > 1) go('omethod'); else go('olist'); }); $('#am').disabled = !cur.os.length; $('#am').onclick = toAmount;
    },
    omethod() { scr('方式', crumb(T[cur.type].name), mrows()); onRows(id => { if (id === 'n') { cur.m = null; go('olist'); } else chooseMethod(id, 'opick', 'olist'); }); },
    opick(i) { i = +i; cur.pg = 0; pickStep(i, () => go(i + 1 < cur.m.cols.length ? 'opick:' + (i + 1) : 'olist')); },
    olist() {
      const od = race.odds[cur.type], lo = k => Array.isArray(od[k]) ? od[k][0] : od[k], n = T[cur.type].n, sz = 50; let ks = cur.m ? K.expand(cur.type, cur.m, cur.sel, cur.multi) : Object.keys(od);
      if (cur.kind === 'h') ks = ks.filter(k => k.split(/[->]/).every(x => cur.hs.includes(+x))); if (cur.kind === 'p') ks = ks.sort((a, b) => lo(a) - lo(b)).slice(0, 100);
      ks = [...ks].sort(cur.sort === 'o' ? (a, b) => lo(a) - lo(b) : K.byNum); const pages = Math.ceil(ks.length / sz), pg = ks.slice(cur.pg * sz, (cur.pg + 1) * sz), ov = nav.indexOf('otype');
      scr('オッズ選択', crumb({ t: '式別', p: '人気順', h: '馬から' }[cur.kind], T[cur.type].name, cur.m && cur.m.name), `<div class="pb">${G('金額入力画面へ', 'am')}${G('式別選択画面へ戻る', 'bt', 'g4')}<div class="two in0">${G('ページ内全選択', 'al', 'g2')}${G('ページ内クリア', 'cl', 'g2')}</div></div>${cur.m && cur.m.multi ? '<div class="sum r"><label class="mu"><input type="checkbox" id="multi">マルチ</label><b></b></div>' : ''}<div class="sum r"><span></span><b id="tc"></b></div>
        <div class="tb"><div class="sg"><button data-s="n" aria-pressed="${cur.sort === 'n'}">馬番順</button><button data-s="o" aria-pressed="${cur.sort === 'o'}">オッズ順</button></div><b id="nc"></b></div><div class="ol">${pg.map((k, i) => `<button data-k="${k}"><span>(${cur.pg * sz + i + 1})</span><b class="num">${k.split(/[->]/).map(x => cur.type === 'waku' ? x : pad(+x)).join(T[cur.type].ordered ? '→' : '－')}</b><span class="num ${red(od[k], n === 1)}">${oddsTxt(od[k])}</span><i class="ck rd"></i></button>`).join('') || '<p class="tip">該当する組み合わせがありません。</p>'}</div>${pages > 1 ? `<div class="two">${G('前の50件', 'pv', 'g2')}${G('次の50件', 'nxp', 'g2')}</div>` : ''}`);
      const has = k => cur.os.includes(okey(cur.type, k)), sync = () => { $$('[data-k]').forEach(b => b.setAttribute('aria-pressed', has(b.dataset.k))); $('#tc').textContent = `合計件数：${cur.os.length}件`; $('#nc').textContent = `${pages > 1 ? `${cur.pg + 1}/${pages}ページ・` : ''}件数：${oc(cur.type)}件`; $('#am').disabled = !cur.os.length; };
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
      const pic = gl.photos(race), bar = (l, v) => `<div>${l}<i style="--p:${v}%"></i><b>${v}</b></div>`;
      scr('情報メニュー', crumb('出馬表'), `<div class="in"><p style="margin:0">${race.venue.name}は${race.venue.late > 0 ? '直線が長く、差し・追込が届きやすいコース' : race.venue.late < 0 ? '直線が短く、逃げ・先行が残りやすいコース' : '脚質による有利不利が少ないコース'}です。${race.dist >= 2000 ? 'スタミナが重要な距離です。' : race.dist <= 1200 ? 'スピードがものを言う距離です。' : ''}${race.surface === 'ダート' ? 'ダートはパワーも効きます。' : race.going === '良' ? '' : '芝が湿っているので、パワーも効きます。'}<br>勝ちやすさは、馬の能力と騎手の腕で決まります。◎は、騎手の得意がこのレースに合っている印です。</p>
      ${race.horses.map((h, i) => `<div class="card"><header><span class="wn1"><small>${K.frame(h.no)}枠</small>${w8(h.no)}</span><b>${h.name}</b><span class="odds"><small>単勝オッズ</small>${h.odds.toFixed(1)}倍</span></header><div class="pix"><img src="${pic[i]}" alt="${h.name}" width="380" height="250"><div>${jockeyArt(h.jk.id, K.frame(h.no) - 1, K.second(h.no))}<b>${h.jk.name}</b></div></div><div class="bars">${bar('スピード', h.spd)}${bar('スタミナ', h.sta)}${bar('パワー', h.pow)}${bar('根性', h.gut)}</div><footer><span>${h.pop}番人気</span><span>脚質 <b>${K.STYLES[h.style]}</b></span><span>調子 <b>${K.CONDS[h.cond]}</b></span><span>近走 <b>${h.recent.join('-')}</b>着</span><span>複勝オッズ <b>${oddsTxt(h.place)}倍</b></span></footer><div class="jk"><p>騎手 <b>${h.jk.name}</b>　騎手の勝率 <b>${h.jk.rate}%</b><br>得意 <span class="${h.fitStyle ? 'fit' : ''}">${K.STYLES[h.jk.style]}${h.fitStyle ? '◎' : ''}</span>${h.jk.surf ? `<span class="${h.fitSurf ? 'fit' : ''}">${h.jk.surf}${h.fitSurf ? '◎' : ''}</span>` : ''}</p></div></div>`).join('')}</div>`);
    },
    refer() { scr('照会メニュー', '', `${S.placed.length ? vlist(S.placed, false, '購入金額') : ''}<div class="in">${record()}</div>`); },
    career() { app.innerHTML = `<div class="top"><div class="in"><button class="back" id="back">‹ 戻る</button></div></div><div class="view"><div class="in">${record()}</div></div>`; $('#back').onclick = HOME; },
    howto() {
      const sec = (t, b, o) => `<details class="hw4" ${o ? 'open' : ''}><summary>${t}</summary><div>${b}</div></details>`, step = l => `<ol class="st4">${l.map(([a, b]) => `<li><b>${a}</b>${b}</li>`).join('')}</ol>`, li = l => `<dl class="dl4">${l.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl>`, pc = v => Math.round(v * 100);
      app.innerHTML = `<div class="top"><div class="in"><button class="back" id="back">‹ 戻る</button></div></div><div class="view"><div class="in"><h2>遊び方</h2><p class="ld4">馬券を買ってレースを見守り、最後に一番お金を持っていた人の勝ちです。</p>
      ${sec('遊びの流れ', step([['レース数を選ぶ', '3・5・8・12レースから選びます。はじめに「レース数×1万円」が配られます。'], ['馬券を買う', 'トップメニューの「通常投票」から、レース、式別（馬券の種類）、馬、金額の順に選びます。「投票一覧」で合計金額を入れて「投票」を押すと、購入完了です。'], ['レースを見る', '「レース開始」を押すと実況つきで始まります。急ぐときは「結果へ」。'], ['くり返す', '全レースが終わったときの所持金で順位が決まります。お金がなくなると、残りは観戦です。']]), true)}
      ${sec('馬券の種類', `<p>上から順に当たりやすく、下ほど払い戻しが大きくなりやすい並びです。迷ったら「複勝」か「単勝」からどうぞ。</p>${li(['fuku', 'tan', 'wide', 'waku', 'uren', 'utan', 'fuku3', 'tan3'].map(k => [T[k].name, HELP[k][0]]))}<p>くわしい例は、式別を選ぶ画面の右の「i」で見られます。</p>`)}
      ${sec('馬の選び方', li([['オッズ', '当たったときに何倍になるかです。低いほど人気があります。'], ['馬の力', '「情報メニュー」に、スピードなどの能力、調子、最近の着順が出ます。長い距離ほどスタミナが大切です。'], ['騎手', '勝率の高い騎手ほど馬の力を引き出します。◎は、その騎手の得意がこのレースに合っている印です。'], ['脚質', '「逃げ・先行」は前で、「差し・追込」は後ろから走ります。どちらが有利かは競馬場で変わります。'], ['パドック', '馬券を買っている間の小窓で、歩き方から調子が分かります。騎手のようすは、お楽しみです。']]))}
      ${sec('レース中にできること', li([['視点を変える', '下のボタンで切り替え。指でなぞると回り、2本指で拡大できます。'], ['馬を追う', '馬か、馬券の馬名を押すと、その馬を映し続けます。'], ['馬券の状態', 'シブい → これから → アツい → 激アツ。いまの位置で、当たりにどれだけ近いかを表します。']]))}
      ${sec('みんなで遊ぶ', step([['1人が部屋を作る', '4桁の合言葉が出ます。モード、レース数、馬券を買う時間もこの人が決めます。'], ['友達が合言葉で入る', '最大4人。足りない分はCPUが入ります。'], ['同時にスタート', '全員が「投票を終えて待つ」を押すか、時間が来ると始まります。レースが始まると、名前の札を押して友達の馬券も見られます。']]) + '<p>部屋を作った人がページを閉じると、対戦が止まります。</p>')}
      ${sec('アルティメットモード', `<p>何が起こるか分からないモードです。レース中に、次の5つを使えます。</p>${li([[`バナナを投げる（1レースに${K.MAXACT.ban}回）`, '左下のバナナをスワイプ。黄色い輪の所に落ち、踏んだ馬が滑ります。すぐ後ろの馬がぶつかって巻き込まれることもあります。'], [`人参を投げる（1レースに${K.MAXACT.car}回）`, `投げ方はバナナと同じ。最初に当たった馬が、${K.ULT.CS}秒間${K.ULT.CAR}倍の速さになります。応援している馬の前をねらいましょう。`], [`唐辛子を投げる（1レースに${K.MAXACT.chi}回）`, `食べた馬が${K.ULT.FS}秒間、前へ炎を吐きます。炎が届いた前の馬は、熱がって少し遅れます。`], ['ペンギンを投げる（何度でも）', `馬の速さには影響しません。馬に踏まれるとボコボコになります。1レースで、全員合わせて${K.ULT.PEN}羽が踏まれると、親ペンギンがブチギレてレースは中止。払い戻しはなく、買った馬券のお金も戻りません。`], ['馬券を破る（1レースに1回）', `馬券の「破る」を押すと、約${pc(K.ULT.RIP)}%の確率で、走っている馬のどれか1頭がしばらく1.1倍の速さになります。どの馬になるかは運しだいです。破った馬券は、当たっても払い戻しがありません。`]])}<p><b>レース中に起きること</b></p>${li([['狼', '後ろから現れ、そのとき最下位の馬を襲います。'], ['隕石', '落ちた所の近くの2〜3頭が脱落します。'], ['落とし穴', 'ゴール手前で、先頭の馬が落ちます。'], ['開かないゲート', '1頭が出走できません。'], ['地震', 'ごくまれ。全員が一度落馬します。'], ['走る騎手', `落馬した騎手が、自分の足でゴールを目指すことがあります。まれに、馬の${K.ULT.SWIFT}倍の速さで飛び出す騎手がいますが、だんだんバテて、最後は${K.ULT.TIRED}倍まで遅くなります。`]])}<p>脱落した馬や、出走できなかった馬の馬券は戻ってきません。</p>`)}
      </div></div>`; $('#back').onclick = HOME;
    },
    wait() {
      scr('投票の待ち合わせ', crumb(), `<p class="tip">全員の準備ができるか時間が来ると、同時にレースが始まります。</p><div id="who">${who()}</div>${S.placed.length ? vlist(S.placed, false, '購入金額') : ''}<div class="pb">${me().start >= 100 ? G('投票に戻る', 'un', 'g2') : ''}${S.online.host ? G('全員を待たずに始める', 'force', 'g4') : ''}</div>`, { back: '' });
      if ($('#un')) $('#un').onclick = () => { S.rdy = ''; save(); tell({ t: 'ready', key: S.key, ph: 'bet', v: 0 }); goto('menu'); }; if ($('#force')) $('#force').onclick = () => { NET.room.check(Date.now(), true); cast(); };
    },
    money() { scr('入出金メニュー', '', `<div class="sum"><span>購入限度額（所持金）</span><b class="num">${yen(me().bal)}</b></div><p class="tip">対戦中の入金はありません。所持金が尽きると、残りのレースは観戦になります。</p><div class="cr"><span>順位</span></div><div class="in">${ranks(p => (K.CPUS.find(c => c.kind === p.kind) || { note: p.i ? 'プレイヤー' : 'あなた' }).note)}</div>`); }
  };
  function record() {
    const tab = (c, t) => `<h2>${t}</h2><div class="grid2"><div>対戦<b>${c.m}回・優勝${c.w}回</b></div><div>的中率（買ったレース）<b>${c.races ? Math.round(c.hit / c.races * 100) : 0}%</b></div><div>回収率<b>${c.stake ? Math.round(c.back / c.stake * 100) : 0}%</b></div><div>最高払い戻し<b>${yen(c.best)}</b></div></div>`;
    return `${tab(S.career, '通算成績')}${S.careerU ? tab(S.careerU, 'アルティメットの成績') : ''}
    <h2>レース履歴</h2>${S.hist.length ? `<table><tr><th>レース</th><th>1–2–3着</th><th class="r">収支</th></tr>${S.hist.map(h => `<tr><td>${h.r}<br><small>${h.c}</small></td><td>${h.x ? '中止' : h.o.map(n => w8(n, 's', h.f || 8)).join(' ')}</td><td class="r" style="font-weight:900;color:${h.d > 0 ? 'var(--red)' : 'inherit'}">${h.s ? (h.d > 0 ? '+' : '') + h.d.toLocaleString() : '見送り'}</td></tr>`).join('')}</table>` : '<p>まだレースがありません。</p>'}`;
  }

  /* ---------- レース ---------- */
  /* ---------- みんなで遊ぶ ---------- */
  const MSG = { load: '通信の部品を読み込めませんでした。電波のよい場所で、もう一度お試しください。', server: '合言葉のサーバーにつながりません。少し待ってから、もう一度お試しください。', noroom: '部屋が見つかりません。合言葉と、部屋を作った人が画面を開いたままにしているかを確認してください。', timeout: '時間内につながりませんでした。もう一度お試しください。', nat: '相手の端末と直接つながりませんでした。Wi-Fiとモバイル通信を切り替えると、つながることがあります。', browser: 'このブラウザでは使えません。SafariかChromeで開いてください。', moved: '別の画面で同じ部屋に入ったので、こちらの接続を終わりました。', full: 'この部屋は満員です（4人まで）。', playing: 'この部屋はもう対戦が始まっています。終わってから入ってください。', version: 'ゲームの版が違います。全員がページを再読み込みしてください。', end: '部屋が閉じられました。', lost: 'つながらない状態が続いたため、部屋から離れました。', bad: '部屋に入れませんでした。もう一度お試しください。' };
  const RKEY = 'keiba-room-v1', cid = () => { const a = crypto.getRandomValues(new Uint8Array(12)); return [...a].map(x => x.toString(16).padStart(2, '0')).join(''); };
  let held = ''; const myCid = async () => { const v = myCid0(); if (!navigator.locks) return v; return held === v ? v : new Promise(ok => navigator.locks.request(v, { ifAvailable: true }, l => { if (!l) return ok(cid()); held = v; ok(v); return new Promise(() => { }); }).catch(() => ok(v))); }; // 同じブラウザの2つの画面から入ったら、別の人として扱う
  const myCid0 = () => { const k = 'keiba-cid-v1'; try { const v = localStorage.getItem(k); if (/^[0-9a-f]{24}$/.test(v)) return v; const n = cid(); localStorage.setItem(k, n); return n; } catch (e) { return cid(); } }; // 参加者の印。入り直しても同じ人だと分かり、前の席に戻れる
  const bar = t => { let b = $('#netbar'); if (!b) { b = document.createElement('div'); b.id = 'netbar'; b.setAttribute('role', 'status'); document.body.append(b); } b.textContent = t || ''; b.hidden = !t; };
  const tell = m => { if (!NET) return; if (NET.room) { hostGot(S.online.cid, m); } else NET.link.send(m); };
  const tellBets = () => { if (S.online && S.phase === 'bet') tell({ t: 'bets', key: S.key, bets: S.placed }); };
  const seatOf = p => NET && NET.st && NET.st.gid + ':' + NET.st.idx === S.key ? NET.st.seats[p.seat] : null;
  const cdLeft = () => NET && NET.st && NET.st.phase === 'bet' ? Math.max(0, Math.ceil((NET.due - performance.now()) / 1000)) : null, cdText = () => { const v = cdLeft(); return v === null ? '' : `残り${v}秒`; };
  let cdLast = -1; setInterval(() => { const e = $('#cd'); if (!e) return; const v = cdLeft(); e.textContent = cdText(); e.className = 'num' + (v !== null && v <= 10 ? ' hurry' : ''); if (v !== cdLast && v > 0 && v <= 10) snd.tick(); cdLast = v; }, 200);
  function who() { const race = NET && NET.st && NET.st.phase === 'race'; return S.players.map((p, i) => { const s = seatOf(p), t = p.kind ? ['CPU', 'ok'] : !s ? ['確認中', ''] : s.left ? ['退出', 'ng'] : !s.on ? ['接続が切れています', 'ng'] : s.ready ? ['準備OK', 'ok'] : [race ? '観戦中' : '投票中', '']; return `<div class="ws">${charaArt(p.ch ?? (p.kind ? 5 : 0))}<b>${p.name}${i ? '' : '（あなた）'}</b><span class="${t[1]}">${t[0]}</span></div>`; }).join(''); }
  function bindOut() { const b = $('#out'); if (b) b.onclick = () => { if (!b.dataset.y) { b.dataset.y = 1; b.textContent = S.online.host ? '本当に出る（全員の対戦が終わります）' : '本当に出る'; b.className = 'bt g4'; } else leave(); }; }
  function ready() { if (!S.online) return startRace(); S.rdy = 'bet' + S.key; save(); tellBets(); nav = ['menu', 'wait']; draw(); tell({ t: 'ready', key: S.key, ph: 'bet', v: 1 }); }
  const tellLk = () => { if (!S.online || S.lk === S.key) return; S.lk = S.key; save(); tell({ t: 'lk', key: S.key }); }; // もうバナナを投げない、と伝える
  function resend() { // つなぎ直したときに、自分の馬券と準備の状態を送り直す
    if (S.ult && S.phase === 'race') { for (const b of (S.bans || []).filter(x => x.w === myW())) tell({ t: 'ban', key: S.key, b }); if (S.lk === S.key) tell({ t: 'lk', key: S.key }); }
    tellBets(); if (S.rdy === 'bet' + S.key) tell({ t: 'ready', key: S.key, ph: 'bet', v: 1 }); if (S.rdy === 'race' + S.key) tell({ t: 'ready', key: S.key, ph: 'race', v: 1 });
  }
  function leave(why) { if (NET) { NET.link.close(why ? null : { t: NET.room ? 'end' : 'bye' }); NET = null; } try { localStorage.removeItem(RKEY); } catch (e) { } bar(''); S.online = null; S.key = S.rdy = ''; S.bets = null; S.phase = 'lobby'; netErr = why ? MSG[why] || MSG.lost : ''; save(); goto(why ? 'multi' : 'home'); }

  const gotPen = m => { const p = K.cleanPen(m.p); if (p && RV && RV.pen && S.ult && S.phase === 'race' && m.key === S.key) RV.pen(p); };
  function cast() { if (!NET || !NET.room) return; try { localStorage.setItem(RKEY, JSON.stringify(NET.room.g)); } catch (e) { } for (const s of NET.room.humans()) if (s.cid !== S.online.cid) NET.link.to(s.cid, NET.room.view(s.cid)); applyNet(NET.room.view(S.online.cid)); }
  function hostGot(from, m) { const R = NET.room; if (m.t === 'pen') { const p = R.pen(from, m.key, m.p); if (p) { const cut = R.g.angry && !S.angry; for (const s of R.humans()) if (s.cid !== from && s.cid !== S.online.cid) NET.link.to(s.cid, { t: 'pen', key: m.key, p }); if (from !== S.online.cid) gotPen({ key: m.key, p }); if (cut) cast(); } return; } if (m.t === 'bets') { if (!R.bets(from, m.key, m.bets)) return; } else if (m.t === 'ready') R.ready(from, m.key, m.ph, m.v); else if (m.t === 'ban') { if (!R.ban(from, m.key, m.b)) return; } else if (m.t === 'lk') R.lk(from, m.key); else if (m.t === 'bye') R.leave(from); else if (m.t !== 'again') return; cast(); }
  function host(again) {
    const R = new KeibaRoom.Room(again); R.hello(S.online.cid, S.online.name, S.online.ch); if (!again) R.setup(S.n, true, S.limit || 180, S.ult); S.online.name = R.seat(S.online.cid).name;
    NET = { room: R, st: null, up: false }; NET.link = new KeibaNet.Host({ code: S.online.code, onHello: (c, n, h) => R.hello(c, n, h), onMsg: hostGot, onGone: c => { R.offline(c, Date.now()); cast(); }, onStatus: (s, d) => { if (s === 'open') { NET.up = true; S.online.code = d; bar(''); save(); cast(); } else if (s === 'error') { if (R.humans().length < 2 || R.g.phase === 'room') leave(d); else bar(MSG[d]); } } });
    const link = NET.link, tm = setInterval(() => { if (!NET || NET.link !== link) return clearInterval(tm); if (R.check()) cast(); }, 500); if (again) cast();
  }
  function join(again) {
    NET = { st: null }; NET.link = new KeibaNet.Guest({ code: S.online.code, cid: S.online.cid, name: S.online.name, ch: S.online.ch, again, onUp: resend, onMsg: m => { if (m.t === 'pen') return gotPen(m); if (m.t !== 'st') return; const v = KeibaRoom.cleanView(m); if (v) applyNet(v); }, onStatus: (s, d) => { if (s === 'error') return leave(d); if (s === 'wait') { NET.why = d; if (S.phase === 'room') draw(); return; } bar(s === 'retry' ? '接続が切れました。つなぎ直しています…' : ''); if (s === 'joining') draw(); } });
  }
  function enter(st) { // 新しいレースの投票へ。S.players は「自分が先頭」に並べ替えて持つ
    const o = [st.you, ...st.seats.map((_, i) => i).filter(i => i !== st.you)]; if (st.idx === 0) { S.rc = 0; S.kn = 0; }
    S.players = o.map(i => ({ seat: i, name: st.seats[i].name, ch: st.seats[i].ch, kind: st.seats[i].kind, bal: st.seats[i].start, start: st.seats[i].start })); S.n = st.n; S.ult = st.ult; S.seed = st.seed; S.idx = st.idx; S.key = st.gid + ':' + st.idx; S.rdy = ''; S.bets = null; begin();
  }
  /* 届いた状態に、自分の画面を合わせる。何度届いても同じ結果になる */
  function applyNet(st) {
    if (!NET || !S.online) return; NET.st = st; NET.due = performance.now() + (st.remain || 0); S.online.at = Date.now();
    if (st.phase === 'room') { if (S.key && S.idx + 1 >= S.n && ['race', 'result', 'final'].includes(S.phase)) return netFoot(); S.phase = 'room'; S.key = ''; save(); return draw(); }
    if (S.fin === st.gid) return S.phase === 'room' ? draw() : undefined; // この対戦はもう見終わって、部屋で待っている
    if (S.key !== st.gid + ':' + st.idx) { if (S.phase === 'race' && S.key) finish(); enter(st); }
    if (st.phase === 'race') {
      if (S.phase === 'race' && S.ult) { const w = myW(), l = st.lock ? st.bans : [...st.bans, ...(S.bans || []).filter(b => b.w === w && !st.bans.some(x => K.sameAct(x, b)))]; S.lock = st.lock; S.angry = st.angry; const was = JSON.stringify(S.bans); S.bans = l; if (JSON.stringify(l) !== was) { calc(); RV?.sync(); } save(); if (st.lock) RV?.lock(); return; } // ほかの人のバナナが届いた
      if (S.phase !== 'bet') return netFoot(); S.bans = st.bans; S.lock = st.lock; S.angry = st.angry; S.bets = S.players.map(p => st.seats[p.seat].bets); S.placed = S.bets[0]; me().bal = me().start - K.stake(S.placed); S.rdy = ''; setup(); return startRace(); } // 馬券はホストの記録を正とする
    if (S.phase !== 'bet') return; const w = nav[nav.length - 1] === 'wait';
    if (st.seats[st.you].ready && !w && (S.rdy || me().start < 100) && nav.length === 1) { nav = ['menu', 'wait']; return draw(); } if ($('#who')) $('#who').innerHTML = who();
  }
  function netFoot() { // 結果画面の下: 全員が見終わるのを待つ
    const f = $('#nf'); if (!f || !NET) return; const h = S.players.filter(p => !p.kind), ok = h.filter(p => { const s = seatOf(p); return s && (s.ready || s.left); }).length, w = S.rdy === 'race' + S.key;
    f.innerHTML = `<button class="go" id="nx" ${w ? 'disabled' : ''}>${w ? `みんなを待っています（${ok}/${h.length}人）` : '次のレースへ'}</button>${w && S.online.host ? '<button class="sec" id="force">全員を待たずに進む</button>' : ''}`;
    $('#nx').onclick = () => { S.rdy = 'race' + S.key; save(); netFoot(); tell({ t: 'ready', key: S.key, ph: 'race', v: 1 }); }; if ($('#force')) $('#force').onclick = () => { NET.room.check(Date.now(), true); cast(); };
  }
  function multi() {
    if (window.claude) { app.innerHTML = hero('<p class="ntc">みんなで遊ぶ機能は、公開ページで使えます。<br><a href="https://wanima123.github.io/keiba-game/" target="_blank" rel="noopener">wanima123.github.io/keiba-game</a></p><button class="sec" id="home">戻る</button>'); $('#home').onclick = HOME; return; }
    app.innerHTML = hero(`${netErr ? `<p class="ntc" role="alert">${netErr}</p>` : ''}<label class="fld">名前（8文字まで）<input id="name" maxlength="8" autocomplete="nickname" placeholder="プレイヤー"></label><b class="fl">キャラクター</b><div class="cs" id="cs">${CHARA.map((n, i) => `<button data-ch="${i}" aria-pressed="${i === (S.ch || 0)}">${charaArt(i)}${n}</button>`).join('')}</div>
      <button class="go" id="mk">部屋を作る</button><div class="or2">または</div><div class="jn"><label class="fld">合言葉（4桁）<input id="code" type="text" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="0000"></label><button class="go" id="jo">入る</button></div>
      <p class="fine">端末どうしを直接つなぐため、回線の情報（IPアドレス）が相手の端末に伝わります。直接つながらないときは、公開の中継サーバー（shiftr.io、EMQX、HiveMQ）を通します。名前と馬券の内容が暗号化されずにそこを通るので、本名は入れず、知り合いとだけ遊んでください。<br><a href="check.html" style="color:inherit">つながらないときの接続チェック</a></p><button class="sec" id="home">戻る</button>`);
    const nm = $('#name'), cd = $('#code'); nm.value = S.name || ''; cd.value = pre; const sync = () => { pre = cd.value = cd.value.normalize('NFKC').replace(/\D/g, '').slice(0, 4); $('#jo').disabled = pre.length !== 4; }; cd.oninput = sync; sync();
    $$('[data-ch]').forEach(b => b.onclick = () => { S.ch = +b.dataset.ch; save(); $$('[data-ch]').forEach(x => x.setAttribute('aria-pressed', x === b)); });
    const go2 = async h => { const id = h ? cid() : await myCid(); if (S.online) return; S.name = nm.value.trim(); netErr = ''; S.online = { host: h, code: h ? '' : pre, cid: id, name: KeibaRoom.cleanName(S.name), ch: S.ch || 0, at: Date.now() }; S.key = S.rdy = ''; S.phase = 'room'; pre = ''; if (location.hash) history.replaceState(null, '', location.pathname + location.search); save(); if (h) host(); else join(); draw(); };
    $('#mk').onclick = () => go2(true); $('#jo').onclick = () => go2(false); cd.onkeydown = e => { if (e.key === 'Enter' && !$('#jo').disabled) go2(false); }; $('#home').onclick = HOME;
  }
  function room() {
    if (NET && NET.st) S.ult = NET.st.ult;
    const st = NET && NET.st, h = S.online.host, ok = st && (!h || NET.up), hs = ok ? st.seats.filter(s => !s.kind) : [];
    app.innerHTML = `<div class="view lobby"><div class="in room">${!ok || st.phase !== 'room' ? `<div class="big"><div class="d">${ok ? 'みんなを待っています' : h ? '部屋を用意しています' : '部屋を探しています'}</div><p>${h ? '' : `合言葉 ${S.online.code}`}</p>${!ok && !h && NET && NET.why ? `<p class="ntc" role="status" style="margin-top:14px">${({ noroom: '部屋が見つかりません。合言葉を確認してください。部屋を作った人が別のアプリを見ていると、見つからないことがあります。', full: 'この部屋は満員です（4人まで）。席が空かないか確かめています。', nat: '相手の端末と直接つながりませんでした。Wi-Fiとモバイル通信を切り替えると、つながることがあります。' }[NET.why] || 'つながるまでに時間がかかっています。')}<br>このまま自動で試し続けます。</p>` : ''}</div>` : `
      <div class="big"><p>合言葉</p><div class="d code num">${S.online.code}</div></div><button class="sec" id="share" style="margin:0 0 18px">友達に送る</button><p class="fine" style="margin:-8px 0 16px">全員が入るまで、この画面を開いたままにしてください。送ったあとは、すぐここへ戻ってください。</p>
      <div class="seats">${[0, 1, 2, 3].map(i => hs[i] ? `<div class="hm">${charaArt(hs[i].ch)}<b>${hs[i].name}</b>${i === st.you ? 'あなた' : hs[i].on ? '参加中' : '接続が切れています'}</div>` : `<div class="em"><b>空席</b>${st.fill ? 'CPUが入ります' : '参加を待っています'}</div>`).join('')}</div>
      ${h ? `${segU()}${segN()}<label class="ck2"><input type="checkbox" id="fill" ${st.fill ? 'checked' : ''}>空席にCPUを入れる</label><div class="lm"><b>馬券を買う時間</b><label><input id="lim" type="text" inputmode="numeric" maxlength="3" autocomplete="off" value="${st.limit}" aria-label="馬券を買う時間（秒）">秒</label><input id="lims" type="range" min="30" max="999" value="${st.limit}" aria-label="馬券を買う時間"></div><p class="fine" style="margin:0 0 14px">30〜999秒。時間が来ると、投票ずみの馬券だけでレースが始まります。</p><button class="go" id="st" ${hs.filter(s => s.on).length < 2 ? 'disabled' : ''}>${hs.filter(s => s.on).length < 2 ? '友達が入るのを待っています' : `${hs.filter(s => s.on).length}人で始める`}</button><p class="fine">部屋を作った人がページを閉じると、対戦が止まります。</p>` : `<p class="ntc">${st.ult ? 'アルティメットモード<br>' : ''}全${st.n}レース・元手${yen(st.n * 10000)}<br>馬券を買う時間 ${st.limit}秒<br>部屋を作った人が始めるのを待っています。</p>`}`}<button class="sec" id="lv">部屋を出る</button></div></div>`;
    $('#lv').onclick = () => leave(); if (!ok || st.phase !== 'room') return;
    $('#share').onclick = async () => { const u = new URL(location.href), url = (u.searchParams.set('openExternalBrowser', '1'), u.hash = 'room-' + S.online.code, u.href), text = `競馬ロワイヤルで対戦しよう。合言葉は ${S.online.code}`; try { if (navigator.share) return await navigator.share({ text, url }); await navigator.clipboard.writeText(text + '\n' + url); $('#share').textContent = 'コピーしました'; } catch (e) { if (e.name !== 'AbortError') $('#share').textContent = `合言葉 ${S.online.code} を伝えてください`; } };
    if (!h) return; $$('[data-u4]').forEach(b => b.onclick = () => { NET.room.setup(st.n, $('#fill').checked, st.limit, b.dataset.u4 === '1'); cast(); }); const set = () => { NET.room.setup(S.n, $('#fill').checked, S.limit); cast(); }; S.limit = st.limit; const lim = $('#lim'), rng = $('#lims'), sl = v => { S.n = st.n; S.limit = KeibaRoom.cleanLim(v); set(); }; rng.oninput = () => { lim.value = rng.value; }; rng.onchange = () => sl(+rng.value); lim.onfocus = () => lim.select(); lim.onchange = () => sl(num(lim) || 180); lim.onkeydown = e => { if (e.key === 'Enter') lim.blur(); }; $$('#ns button').forEach(b => { b.setAttribute('aria-pressed', +b.dataset.n === st.n); b.onclick = () => { S.n = +b.dataset.n; set(); }; }); $('#fill').onchange = () => { S.n = st.n; set(); }; $('#st').onclick = () => { NET.room.setup(st.n, $('#fill').checked, KeibaRoom.cleanLim(num(lim) || 180)); if (NET.room.start(crypto.getRandomValues(new Uint32Array(1))[0] % 1e9)) cast(); };
  }

  function startRace() { S.cart = []; S.draft = []; S.phase = 'race'; save(); draw(); }
  function finish() { // 精算は1レースにつき1回だけ
    if (S.rec) return; const out = S.players.map((p, i) => { const b = i ? cpu[i] : S.placed, z = K.settle(b, res, voids(i)); if (i) p.bal -= z.stake; p.bal += z.back; return { stake: z.stake, back: z.back }; });
    S.rec = out; const m = out[0], c = S.ult ? (S.careerU = S.careerU || fresh().career) : S.career; if (m.stake) { if (!S.angry) c.races++; if (m.back) c.hit++; c.stake += m.stake; c.back += m.back; c.best = Math.max(c.best, m.back); }
    S.hist.unshift({ r: `${race.venue.name}${S.idx + 1}R`, c: `${race.surface}${race.dist}m${S.ult ? '・アルティメット' : ''}`, o: res.order.slice(0, 3), f: K.N, ...(S.angry ? { x: 1 } : {}), s: m.stake, d: m.back - m.stake }); S.hist.length = Math.min(60, S.hist.length);
    if (S.idx + 1 >= S.n) { c.m++; if (ranked().find(p => p.i === 0).r === 1) c.w++; }
    S.phase = 'result'; save();
  }
  /* 左上のミニマップ。3Dと同じコース座標をそのまま縮めて描く */
  function drawMap(mine) {
    const v = race.venue, W = v.L + 2 * v.R + 56, H = 2 * v.R + 56, svg = $('#map'), P = (s, l) => { const p = gl.at(s, l); return p.x.toFixed(1) + ',' + p.z.toFixed(1); };
    const ring = []; for (let i = 0; i < 90; i++) ring.push(P(gl.lap * i / 90, 8)); const run = []; for (let i = 0; i <= 60; i++) run.push(P(gl.start + Math.min(race.dist, gl.lap) * i / 60, 8));
    svg.setAttribute('viewBox', `${-W / 2} ${-H / 2} ${W} ${H}`); svg.style.aspectRatio = W / H;
    const a = gl.at(gl.fin, -12), b = gl.at(gl.fin, 28), ar = v.dir;
    svg.innerHTML = `<polygon points="${ring.join(' ')}" fill="none" stroke="#ffffff55" stroke-width="17"/><polyline points="${run.join(' ')}" fill="none" stroke="${race.surface === '芝' ? '#9bd487' : '#d9b48a'}" stroke-width="13"/><path d="M${a.x} ${a.z}L${b.x} ${b.z}" stroke="#ff3b46" stroke-width="8"/><path d="M${-38 * ar} ${v.R - 42}h${64 * ar}m${-16 * ar} -13l${16 * ar} 13l${-16 * ar} 13" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>` + race.horses.map((h, i) => `<circle data-n="${i}" r="${mine.includes(h.no) ? 16 : 13}" fill="${WAKU[K.frame(h.no) - 1]}" stroke="${mine.includes(h.no) ? '#ff3b46' : '#10241a'}" stroke-width="${mine.includes(h.no) ? 6 : 3}"/>`).join('');
    const c = $$('circle', svg), ln = $('#line'); let top = -1, span = 22;
    // 隊列図: 先頭からの差(横)と、内外の位置(縦)を拡大して見せる
    ln.innerHTML = `<path d="M3 1.5H109" stroke="#fff" stroke-width="1.5" opacity=".7"/>` + race.horses.map((h, i) => `<g data-n="${i}"><circle r="5.9" fill="${WAKU[K.frame(h.no) - 1]}" stroke="${mine.includes(h.no) ? '#ff3b46' : '#10241a'}" stroke-width="${mine.includes(h.no) ? 2 : .8}"/><text y="3.4" text-anchor="middle" font-size="${h.no > 9 ? 7.6 : 9}" font-weight="900" fill="${WAKU_INK[K.frame(h.no) - 1]}">${h.no}</text></g>`).join(''); const g = $$('g', ln);
    return () => { const x = gl.x, lead = gl.lead; span += (Math.max(22, lead - Math.min(...x.filter((_, i) => !K.isGone(res, i, gl.t)))) - span) * .06; g.forEach((e, i) => { const q = (lead - x[i]) / span * 92, y = 10 + Math.max(0, Math.min(1, (gl.lat[i] - 1.5) / 11)) * 18; e.setAttribute('transform', `translate(${(v.dir > 0 ? 102 - q : 10 + q).toFixed(1)} ${y.toFixed(1)})`); });
      c.forEach((e, i) => { const p = gl.at(gl.start + gl.x[i], 8 + (gl.lat[i] - 6) * 1.6); e.setAttribute('cx', p.x.toFixed(1)); e.setAttribute('cy', p.z.toFixed(1)); }); const f = gl.focus >= 0 ? gl.focus : gl.rank[0]; if (f !== top) { top = f; svg.append(c[f]); ln.append(g[f]); } };
  }
  const BAN = '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M13 9l8-3 3 7c1 16 10 28 30 33l4 5-5 5C28 60 11 41 13 9z" fill="#ffd91a" stroke="#6b4a1c" stroke-width="3" stroke-linejoin="round"/><path d="M19 15c1 20 13 33 34 36" fill="none" stroke="#e0a800" stroke-width="3" stroke-linecap="round"/><path d="M13 9l8-3 2 5-9 3z" fill="#6b4a1c"/></svg>';
  const CAR = '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M42 22C52 8 58 8 60 4M42 22C48 6 46 4 44 2M42 22C58 16 60 18 62 20" fill="none" stroke="#35a544" stroke-width="6" stroke-linecap="round"/><path d="M36 16Q48 18 48 29Q34 48 7 58Q14 32 36 16Z" fill="#ff7a1a" stroke="#8a3a06" stroke-width="3" stroke-linejoin="round"/><path d="M30 24l7 6M22 34l7 6M17 45l5 4" stroke="#c95206" stroke-width="3" stroke-linecap="round"/></svg>';
  const CHI = '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M44 15C49 12 50 7 48 3" fill="none" stroke="#2f8f36" stroke-width="5" stroke-linecap="round"/><path d="M35 14Q46 9 53 18Q56 34 42 46Q28 58 8 57Q26 48 30 36Q33 26 35 14Z" fill="#e0201c" stroke="#7d0f0c" stroke-width="3" stroke-linejoin="round"/><path d="M46 21Q48 33 37 42" fill="none" stroke="#ff8f86" stroke-width="3" stroke-linecap="round"/><path d="M33 15Q44 6 54 18Q48 17 45 21Q41 15 33 15Z" fill="#35a544"/></svg>';
  const PEN = '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M15 30Q5 36 6 47M49 30Q59 36 58 47" fill="none" stroke="#26282c" stroke-width="7" stroke-linecap="round"/><ellipse cx="24" cy="58" rx="7" ry="3.500" fill="#eeb98a"/><ellipse cx="40" cy="58" rx="7" ry="3.500" fill="#eeb98a"/><path d="M32 4C50 4 53 22 53 36S46 57 32 57 11 50 11 36 14 4 32 4Z" fill="#26282c"/><path d="M32 21C36 11 49 14 48 27Q51 52 32 53Q13 52 16 27C15 14 28 11 32 21Z" fill="#f4f6f7"/><circle cx="24" cy="25" r="5.500" fill="#7fa6cf"/><circle cx="40" cy="25" r="5.500" fill="#7fa6cf"/><circle cx="24.500" cy="25" r="3" fill="#111"/><circle cx="39.500" cy="25" r="3" fill="#111"/><ellipse cx="32" cy="31" rx="5" ry="3" fill="#eeb98a"/></svg>';
  function raceView() {
    S.pens = []; const mine = [...new Set(S.placed.flatMap(horsesOf))], nm = i => race.horses[i].name;
    // みんなで遊ぶときは、ほかの人の馬券も名前を押して見られる(レースが始まってから届くもの)。sets[0] が自分
    const sets = S.online ? S.players.map((p, i) => i ? cpu[i] : S.placed) : [S.placed], all = sets.flatMap((l, w) => l.map(b => ({ b, w }))), B = all.map(a => a.b), own = i => all[i].w === 0;
    const tabs = sets.length > 1 ? `<div class="pt4" role="group" aria-label="だれの馬券を見るか">${S.players.map((p, i) => `<button data-t4="${i}" aria-pressed="${!i}">${charaArt(p.ch ?? (p.kind ? 5 : 0))}<span><b>${i ? p.name : 'あなた'}</b><small>${sets[i].length ? 'これから' : '見送り'}</small></span></button>`).join('')}</div>` : '';
    const card = (b, i) => `<div class="bk1 k1" data-b="${i}"><div class="stub">これから</div><div class="bd"><p><b>${tname(b)}</b></p><p class="num tx">${nums(b)}</p><div class="hz ${(z => z > 8 ? 'two2 thr' : z > 3 ? 'two2' : '')(horsesOf(b).length)}">${horsesOf(b).map(n => `<button data-f="${n}" aria-label="${n}番 ${nm(n - 1)}を追う">${w8(n, 's')}<span>${nm(n - 1)}</span><small class="num"></small></button>`).join('')}</div><p class="num am1">${b.combos.length > 1 ? `${b.combos.length}組 各` : ''}${yen(b.unit)}</p>${S.ult && own(i) ? `<button class="rp" data-rip="${i}">破る</button>` : ''}</div></div>`;
    app.innerHTML = `<div id="race"><div class="order"><div class="o">${race.horses.map(h => w8(h.no, mine.includes(h.no) ? 'me' : '')).join('')}</div><div class="t"><b id="rem" class="num"></b><br><span id="clk" class="num"></span></div></div>
      <div id="stage"><div id="mp"><svg id="map" role="img" aria-label="コース上の馬群の位置"></svg><svg id="line" viewBox="0 0 112 36" role="img" aria-label="馬群の隊列"></svg></div><button id="fchip" hidden></button><div id="boom" aria-hidden="true"></div>${S.ult ? `<div class="th4">${[['ban', 'バナナ', BAN], ['car', '人参', CAR], ['chi', '唐辛子', CHI], ['pen', 'ペンギン', PEN]].map(([k, n, v]) => `<button id="${k}" data-k4="${k}" aria-label="${n}を投げる" disabled>${v}<em></em><span>${n}</span></button>`).join('')}<i>スワイプで投げる</i></div>` : ''}<div class="zoom">${mb}<button id="zi" aria-label="ズームイン">＋</button><button id="zo" aria-label="ズームアウト">−</button></div><div id="telop" aria-live="polite"></div></div>
      <div class="cams">${[['tv', '中継カメラ'], ['pack', '馬群アップ'], ['top', '俯瞰']].map(([k, l]) => `<button data-v="${k}" aria-pressed="${k === 'tv'}">${l}</button>`).join('')}<button id="vr">リセット</button><button id="skip">結果へ</button></div>
      <div id="bets">${tabs}${sets.map((l, w) => `<div class="mine" data-w="${w}" ${w ? 'hidden' : ''}>${l.map(b => card(b, all.findIndex(a => a.b === b))).join('') || '<p class="none">このレースは馬券なし</p>'}</div>`).join('')}</div></div>`;
    const chips = $$('.order .w8'), bdg = $$('[data-b]'), stub = bdg.map(e => $('.stub', e)), hz = bdg.map(e => $$('[data-f]', e)), strips = $$('.mine'), tel = $('#telop'), say = s => { if (tel.textContent !== s) tel.textContent = s; };
    const p0 = B.map(b => K.hitProb(b, race.ord)), sm = [...p0], done = B.map((b, i) => false);
    gl.demo = false; gl.stop(); gl.load(race, res, mine); gl.mount($('#stage')); snd.startRace(); let gated = false, sung = false;
    const views = $$('[data-v]'), ctl = [...views, $('#vr'), $('#zi'), $('#zo')]; const mark = () => views.forEach(b => b.setAttribute('aria-pressed', b.dataset.v === gl.preset));
    views.forEach(b => b.onclick = () => { gl.setPreset(b.dataset.v); mark(); }); $('#vr').onclick = () => { gl.resetView(); gl.setFocus(-1); }; $('#zi').onclick = () => gl.setZoom(gl.zoom * .8); $('#zo').onclick = () => gl.setZoom(gl.zoom * 1.25);
    const fc = $('#fchip'); gl.onFocus = i => { fc.hidden = i < 0; if (i >= 0) fc.textContent = `${i + 1} ${nm(i)}　✕`; }; fc.onclick = () => gl.setFocus(-1);
    $$('[data-t4]').forEach(b => b.onclick = () => { $$('[data-t4]').forEach(x => x.setAttribute('aria-pressed', x === b)); strips.forEach(x => { x.hidden = x.dataset.w !== b.dataset.t4; }); });
    strips.forEach(x => x.onclick = e => { const b = e.target.closest('[data-f]'); if (b && !gl.slow) { const i = b.dataset.f - 1; gl.setFocus(gl.focus === i ? -1 : i); } });
    const mapDots = drawMap(mine); let touched = 0; strips.forEach(x => x.onpointerdown = () => { touched = performance.now(); });
    const HOT = ['w', 3, 2, 1, 0, 'l'], st4 = B.map(() => 1), tab4 = w => { const t = $(`[data-t4="${w}"]`); if (!t) return; const l = all.flatMap((a, i) => a.w === w ? [st4[i]] : []), k = HOT.find(h => l.includes(h)); t.className = 'k' + k; $('small', t).textContent = k === 'w' ? '当選' : k === 'l' ? '落選' : HEAT[k]; }; // 名前の下に、その人の一番アツい馬券の状態を出す
    // 熱い馬券ほど左へ。指で動かした直後は並べ替えない
    const setTk = (i, k, text) => { bdg[i].className = 'bk1 k' + k; st4[i] = k; tab4(all[i].w); stub[i].textContent = text; const o = { w: 0, 3: 1, 2: 2, 1: 3, 0: 4, l: 5 }[k]; if (performance.now() - touched > 3000) { bdg[i].style.order = o; if (o < 2) strips[all[i].w].scrollTo({ left: 0, top: 0, behavior: 'smooth' }); } };
    const wait = () => S.online && S.ult && !S.lock; let waiting = false; // みんなで遊ぶアルティメットは、全員が投げ終わるまで結果が決まらない
    const end = () => { if (wait()) { waiting = true; tellLk(); say('みんなのレースを待っています…'); return; } RV = null; gl.stop(); finish(); draw(); if (!sung && S.rec[0].stake) S.rec[0].back ? snd.win() : snd.lose(); if (S.phase === 'result' && !S.angry) vo.read(KeibaPay(res)); }; $('#skip').onclick = () => { vo.stop(); snd.hush(); if (wait()) $('#skip').disabled = true; end(); };
    const gapX = Math.min(33, ($('.order .o').clientWidth - 25) / (K.N - 1));
    let acc = 1, ended = 0, slow = null;
    let sc = KeibaScript(race, res); const speak = u => { if (waiting) return; say(u.text); vo.say(u.text, u); };
    RV = { tear(w, n, ok, h) { const p = S.players.findIndex((x, i) => (x.seat ?? i) === w), i = all.findIndex((a, k) => a.w === p && k - all.findIndex(q => q.w === p) === n); if (i < 0 || done[i]) return; done[i] = true; setTk(i, 'l', '破棄'); bdg[i].classList.add('torn'); $('.am1', bdg[i]).textContent = ok ? `${h}番が加速！` : '何も起きなかった'; }, sync() { gl.setRes(res); RV.pj?.(); sc = KeibaScript(race, res); ir = sc.run.findIndex(u => u.at > gl.t); if (ir < 0) ir = sc.run.length; }, lock() { if (waiting && !S.angry) end(); } };
    const ub = S.ult ? ultUI() : null; let clock = 0, ip = 0, ir = 0, fanned = false; gl.hold = sc.go;
    // 親ペンギンが怒ったとき。レースの時計を止めて、中止の場面だけを流す
    const RAGE = [[0, () => { vo.stop(); snd.hush(); $$('.th4,#mp').forEach(e => { e.style.display = 'none'; }); ctl.forEach(b => b.disabled = true); B.forEach((b, i) => { done[i] = true; setTk(i, 'l', '中止'); }); boom4('ゴゴゴゴ…', 'sm dk'); snd.quake(); tell4('おや、空から何か来ます！'); }], [1.7, () => { boom4('ドスーン！！', 'rd lo4'); snd.boom(); if (navigator.vibrate) navigator.vibrate(400); }], [2.15, () => { boom4('親ペンギン ブチギレ！', 'sm rd lo4'); snd.rage(); tell4('親ペンギンが、激怒しています！'); }], ...[2.9, 3.5, 4.1].map(t => [t, () => snd.stomp()]), [4.5, () => { boom4('レース中止', 'rd hold4 lo4'); tell4('レースは中止です！払い戻しはありません。'); }]], boom4 = (t, c) => { const e = $('#boom'); e.textContent = t; e.className = ''; void e.offsetWidth; e.className = 'go4 ' + c; }, tell4 = t => { say(t); vo.say(t, { text: t }); }; let rg = 0;
    gl.play(dt => {
      if (S.angry && gated && gl.rage === null && (gl.t >= S.angry || waiting)) gl.startRage();
      if (gl.rage !== null) { while (rg < RAGE.length && gl.rage >= RAGE[rg][0]) RAGE[rg++][1](); if (gl.rage > 7) end(); return; }
      if (!gated && !gl.hold) { gated = true; snd.gate(); } snd.race(gl, dt, race.surface, vo.talking);
      // 出走前のセリフ → ファンファーレ → ゲート → 出走。セリフは台本どおりなので、全員同じものが流れる
      if (!gated) { clock += dt; if (ip < sc.pre.length && clock >= sc.pre[ip].at) speak(sc.pre[ip++]); if (!fanned && clock >= sc.fan) { fanned = true; snd.fanfare(); } }
      else { let u = null; while (ir < sc.run.length && gl.t >= sc.run[ir].at) u = sc.run[ir++]; if (u) speak(u); }
      acc += dt; gl.rank.forEach((i, r) => { const x = `translateX(${Math.round(r * gapX)}px)`; if (chips[i].dataset.x !== x) chips[i].style.transform = chips[i].dataset.x = x; });
      const rem = Math.max(0, race.dist - gl.lead), tt = Math.min(gl.t, res.best); $('#rem').textContent = rem > 0 ? `残り${Math.ceil(rem)}m` : 'ゴール'; $('#clk').textContent = `${Math.floor(tt / 60)}:${(tt % 60).toFixed(1).padStart(4, '0')}`;
      const lk = !!gl.slow; if (lk !== slow) { slow = lk; ctl.forEach(b => b.disabled = lk); $('#mp').style.opacity = lk ? 0 : 1; if (lk && gl.focus >= 0) gl.setFocus(-1); }
      if (acc > .35) {
        acc = 0; const gx = gl.x.map((v, i) => K.isGone(res, i, gl.t) ? -1e5 : v), L = K.liveOrders(race, res, Math.min(gl.t, res.best));
        B.forEach((b, i) => { if (done[i]) return; sm[i] += (K.hitProb(b, L.ord) - sm[i]) * .45; const h = K.heat(sm[i], p0[i], L.prog, K.gapNow(b, gx)); if (+bdg[i].dataset.h !== h) { if (h > (+bdg[i].dataset.h || 1) && own(i)) snd.hot(h); bdg[i].dataset.h = h; setTk(i, h, HEAT[h]); } });
        const rk = []; gl.rank.forEach((x, r) => rk[x] = r + 1); B.forEach((b, i) => { if (!done[i]) hz[i].forEach(e => { const r = rk[e.dataset.f - 1]; e.lastChild.textContent = K.isGone(res, e.dataset.f - 1, gl.t) ? '中止' : r + (hz[i].length > 3 ? '' : '番手'); e.classList.toggle('hit', r <= T[b.type].need); }); });
      }
      B.forEach((b, i) => { if (done[i] || gl.crossed.length < T[b.type].need) return; done[i] = true; const z = K.settle([b], res); setTk(i, z.back ? 'w' : 'l', z.back ? '当選' : '落選'); if (z.back && !sung && own(i)) { sung = true; snd.win(); } if (z.back) $('.am1', bdg[i]).textContent = '払戻 ' + yen(z.back);
        hz[i].forEach(e => { const r = res.order.indexOf(+e.dataset.f) + 1; e.lastChild.textContent = r > K.FIN(res) ? '中止' : r + (hz[i].length > 3 ? '' : '着'); e.classList.toggle('hit', r <= T[b.type].need); }); });
      mapDots(); if (ub) ub();
      if (gl.crossed.length === K.FIN(res) && (ended += dt) > 2.6) { const u = sc.run.slice(ir).find(x => /^1着/.test(x.text)); if (u) speak(u); end(); }
    });
  }
  /* アルティメットモードの、投げる操作と出来事の演出。戻り値は毎フレーム呼ぶ */
  function ultUI() {
    const boom = $('#boom'), told = new Set(), U = K.ULT, name = w => { const p = S.players.find((x, i) => (x.seat ?? i) === w); return !p || p === me() ? 'あなた' : p.name; }; let from = null, tgt = null, tool = ''; gl.mineW = myW();
    const rest = k => K.MAXACT[k] - (S.bans || []).filter(x => x.w === myW() && K.kindOf(x) === k).length, open = () => !gl.hold && gl.t > 1.5 && race.dist - gl.lead > U.CUT + 15 && !S.angry && !(S.online && S.lock), openPen = () => !gl.hold && !S.angry && gl.t > 1.5 && race.dist - gl.lead > 30, can = k => k === 'pen' ? openPen() : rest(k) > 0 && open(), canRip = () => can('rip');
    const act = e => { S.bans = [...(S.bans || []), e]; calc(); RV.sync(); save(); if (S.online) { tell({ t: 'ban', key: S.key, b: e }); } };
    let lastPen = -1e9, lastBoko = -1e9; gl.onPen = () => { const now = performance.now(); if (now - lastBoko < 350) return; lastBoko = now; pop('ボコッ！', 'sm'); snd.boko(); };
    // ペンギンは着順に関係しないので、着順の計算はやり直さない。踏まれた数だけを数え、中止になるかは、ひとりなら自分、みんなで遊ぶときはホスト(room.js)が決める
    let hits = [], warned = 0; const judge = () => { while (hits.length < S.pens.length) hits.push(K.penHit(race, res, S.pens[hits.length])); if (!S.online && !S.angry) { const t = K.penRage(hits); if (t) { S.angry = t; save(); } } }, addP = p => { S.pens.push(p); gl.addPen(p); judge(); };
    const tossPen = g => { const now = performance.now(), p = K.cleanPen({ w: myW(), rs: g.s - gl.lead, lat: g.lat, at: gl.t + U.FLY, s: Math.max(1, g.s + gl.penLead()) }); if (!p || now - lastPen < 200) return; lastPen = now; addP(p); snd.toss(); snd.quack(); if (S.online) tell({ t: 'pen', key: S.key, p }); };
    RV.pen = p => { if (p.w !== myW()) addP(p); }; RV.pj = () => { hits = []; judge(); };
    const toss = (k, g) => { if (!can(k)) return; if (k === 'pen') return tossPen(g); const i = gl.rank[0], v = (K.pos(race, res, i, gl.t) - K.pos(race, res, i, gl.t - .5)) / .5, e = K.cleanBan({ w: myW(), at: gl.t + U.FLY, s: g.s + v * U.FLY, lat: g.lat, ...(k === 'ban' ? {} : { c: k === 'car' ? 1 : 2 }) }); if (e && !(S.bans || []).some(x => K.sameAct(x, e))) act(e); };
    /* 馬券を破る。ひとりのときは、確かめている間レースを止める */
    const askRip = n => {
      if (!canRip() || $('#tip')) return; if (!S.online) gl.pause = true; const b = S.placed[n];
      popup('馬券を破る', `<p class="t1">${tname(b)}　${nums(b)}</p><p>破ると、この馬券は当たっても払い戻しがなくなります。そのかわり、約${U.RIP * 100}%の確率で、走っている馬のどれか1頭がしばらく1.1倍の速さになります。どの馬になるかは運しだいです。1レースに1回だけです。</p><button class="bt g3" id="rgo">馬券を破る</button>`, () => { if (!S.online) gl.pause = false; });
      $('#rgo').onclick = () => { const e = K.cleanBan({ w: myW(), at: gl.t + .25, rip: n }), ok = canRip(); $('#tx').click(); if (ok && e) act(e); };
    };
    const rb = $$('[data-rip]'); rb.forEach(x => x.onclick = ev => { ev.stopPropagation(); askRip(+x.dataset.rip); });
    // 短いはじき方でも届くように、指の動きを1.7倍に伸ばした先を狙う。輪が落ちる場所
    const point = v => { const r = gl.el.getBoundingClientRect(), x = from[0] + (v.clientX - from[0]) * 1.7, y = from[1] + (v.clientY - from[1]) * 1.7; return [Math.max(r.left + 6, Math.min(r.right - 6, x)), Math.max(r.top + 6, Math.min(r.bottom - 6, y))]; };
    const bs = $$('[data-k4]'), hint = $('.th4 i'), ring = () => ({ car: '#ff8a2a', chi: '#ff3b30', pen: '#8fd0ff' })[tool] || '#ffe11a'; bs.forEach(b => {
      const k = b.dataset.k4, ic = b.firstChild;
      b.onpointerdown = v => { if (from || !can(k)) return; from = [v.clientX, v.clientY]; tool = k; b.setPointerCapture(v.pointerId); b.classList.add('grab'); };
      b.onpointermove = v => { if (!from || tool !== k) return; const far = Math.hypot(v.clientX - from[0], v.clientY - from[1]) > 24; ic.style.transform = `translate(${v.clientX - from[0]}px,${v.clientY - from[1]}px)`; tgt = far ? point(v) : null; };
      b.onpointerup = b.onpointercancel = v => { if (!from || tool !== k) return; const p = tgt; from = tgt = null; b.classList.remove('grab'); ic.style.transform = ''; const g = p && v.type === 'pointerup' ? gl.aim(...p) : null; gl.aim(); if (g) toss(k, g); };
      b.onclick = e => { if (e.detail === 0) toss(k, { s: gl.lead + 6, lat: gl.lat[gl.rank[0]] }); }; // キーボードや読み上げで押したときは、先頭の少し前へ投げる
    });
    const pop = (t, c) => { boom.textContent = t; boom.className = ''; void boom.offsetWidth; boom.className = 'go4 ' + (c || ''); };
    const fx = { wolf: () => { pop('狼が来た！', 'dk'); snd.howl(); }, eat: () => { pop('ガブッ！', 'rd'); snd.chomp(); }, throw: e => { pop(`${name(e.w)}の${['バナナ', '人参', '唐辛子'][e.c || 0]}！`, 'sm'); snd.toss(); }, chili: e => { pop(`${e.i + 1}番 火を吹いた！`, 'sm rd'); snd.fire(); }, burn: () => { pop('アチチッ！'); snd.hotFoot(); }, carrot: e => { pop(`${e.i + 1}番 人参パワー！`, 'sm'); snd.munch(); }, slip: () => { pop('ツルッ！'); snd.skid(); }, gate: () => { pop('ゲートが開かない！', 'sm'); snd.rattle(); }, met: () => { pop('隕石だ！', 'rd'); snd.meteor(); }, boom: e => { pop(`${e.is.length}頭 脱落！`, 'rd'); snd.boom(); if (navigator.vibrate) navigator.vibrate(300); }, pit: () => { pop('落とし穴！', 'rd'); snd.pit(); }, bump: () => { pop('ドンッ！'); snd.bump(); }, tired: () => { pop('バテてきた…', 'sm dk'); snd.pant(); }, foot: e => { pop(e.fast ? 'とんでもない俊足！' : '騎手が走った！', e.fast ? 'sm rd' : 'sm'); snd.dash(); },
      rip: e => { RV.tear(e.w, e.n, e.ok, e.i + 1); snd.rip(); pop(e.ok ? `${e.i + 1}番 加速！` : `${name(e.w)}の馬券は不発`, e.ok ? '' : 'sm'); setTimeout(e.ok ? snd.dash : snd.fizz, 420); }, quake: () => { pop('地震だ！', 'rd'); snd.quake(); if (navigator.vibrate) navigator.vibrate(600); } };
    const chips = $$('.order .w8'), dots = $$('#map circle'), marks = $$('#line g');
    return () => {
      if (from && tgt) gl.aim(...tgt, ring()); bs.forEach(b => { const k = b.dataset.k4, ok = can(k), pen = k === 'pen', n = pen ? 1 : rest(k), e = b.children[1]; if (b.disabled === ok) b.disabled = !ok; b.hidden = n < 1 || race.dist - gl.lead < (pen ? 30 : U.CUT); const x = pen ? '∞' : K.MAXACT[k] > 1 ? '×' + n : ''; if (e.textContent !== x) e.textContent = x; }); const cr = canRip(); hint.hidden = bs.every(b => b.hidden); rb.forEach(x => { if (x.disabled === cr) x.disabled = !cr; }); if (!cr && $('#rgo') && !open()) $('#tx').click(); if (S.online && race.dist - gl.lead < 30) tellLk();
      const hn = Math.min(U.PEN, hits.reduce((a, t) => a + (t <= gl.t), 0)), ht = hn ? `ペンギンの被害 ${hn}/${U.PEN}` : 'スワイプで投げる'; if (hint.textContent !== ht) hint.textContent = ht; const lv = Math.floor(hn / 10); if (lv > warned && lv < 3) pop(lv === 1 ? '親ペンギンが見ている…' : '親ペンギンがイライラ…', 'sm dk'); warned = Math.max(warned, lv);
      for (const e of res.sim.log) { if (e.t > gl.t) break; const k = e.k + (e.i ?? '') + '|' + (e.w ?? '') + '|' + (e.at ?? e.t).toFixed(2); if (told.has(k)) continue; told.add(k); if (gl.t - e.t < 2.5) fx[e.k](e); else if (e.k === 'rip') RV.tear(e.w, e.n, e.ok, e.i + 1); if (e.k === 'boom' || K.OUT[e.k] && e.k !== 'met') (e.is || [e.i]).forEach(i => [chips[i], dots.find(c => c.dataset.n == i), marks.find(c => c.dataset.n == i)].forEach(x => x && x.classList.add('gone4'))); }
    };
  }

  /* ---------- 結果 ---------- */
  function ranks(sub, d) { return ranked().map(p => `<div class="rankrow ${p.i ? '' : 'me'}"><span class="d">${p.r}</span>${charaArt(p.ch ?? (p.kind ? 5 : 0))}<p>${p.name}<small>${sub(p)}</small></p><span class="m num">${yen(p.bal)}${d ? `<small>${d(p)}</small>` : ''}</span></div>`).join(''); }
  function result() {
    const m = S.rec[0], lost = l => l.back ? '当選 ' + yen(l.back) : S.angry ? '中止' : l.rip ? '破棄' : '落選', z = K.settle(S.placed, res, voids(0)), diff = m.back - m.stake, last = S.idx + 1 >= S.n, sg = n => (n > 0 ? '+' : n < 0 ? '−' : '±') + Math.abs(n).toLocaleString();
    nav = ['menu']; shell(`<div class="big ${m.back ? 'win' : ''}"><div class="d">${S.angry ? 'レース中止' : !m.stake ? 'レース確定' : m.back ? yen(m.back) + '払い戻し' : 'はずれ'}</div>${m.stake ? `<p>購入 ${yen(m.stake)}・収支 ${sg(diff)}円</p>` : ''}${S.angry ? `<p>ペンギンが${K.ULT.PEN}羽踏まれ、親ペンギンがブチギレました。馬券の払い戻しはありません。</p>` : ''}</div>
      ${S.angry ? '' : `<table><tr><th>着</th><th></th><th>馬名</th><th class="r">タイム</th><th class="r">着差</th></tr>${res.order.map((n, k) => { const t = res.T[n - 1]; if (k >= K.FIN(res)) return `<tr><td>－</td><td>${w8(n, 's')}</td><td style="font-weight:700">${race.horses[n - 1].name}<br><small>${K.OUT[K.goneBy(res, n - 1, 1e9)]}</small></td><td class="r" colspan="2">競走中止</td></tr>`; return `<tr><td><b>${k + 1}</b></td><td>${w8(n, 's')}</td><td style="font-weight:700">${race.horses[n - 1].name}<br><small>${race.horses[n - 1].pop}番人気${K.isFast(res, n - 1) ? '・騎手が俊足で完走' : K.onFoot(res, n - 1, 1e9) ? '・騎手だけで完走' : ''}</small></td><td class="r">${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}</td><td class="r">${k ? K.margin(t - res.T[res.order[k - 1] - 1]) : ''}</td></tr>`; }).join('')}</table>`}
      ${S.placed.length ? `<h2 style="margin-top:22px">あなたの馬券</h2>${S.placed.map((b, i) => ticket(b, `<span class="ht ${z.lines[i].back ? 'hw' : 'hl'}">${lost(z.lines[i])}</span>`)).join('')}` : ''}
      ${S.online ? `<h2 style="margin-top:22px">みんなの馬券</h2>${S.players.slice(1).map((p, i) => { const l = cpu[i + 1], y = K.settle(l, res, voids(i + 1)), o = S.rec[i + 1]; return `<details class="ob4"><summary>${charaArt(p.ch ?? (p.kind ? 5 : 0))}<span><b>${p.name}</b><small>${l.length ? `購入 ${yen(o.stake)}・${o.back ? '払い戻し ' + yen(o.back) : S.angry ? '中止（払い戻しなし）' : 'はずれ'}` : '見送り'}</small></span></summary>${l.map((b, n) => ticket(b, `<span class="ht ${y.lines[n].back ? 'hw' : 'hl'}">${lost(y.lines[n])}</span>`)).join('')}</details>`; }).join('')}` : ''}
      ${S.angry ? '' : `<h2 style="margin-top:22px">払い戻し（100円あたり）</h2><table>${Object.entries(T).flatMap(([k, v]) => Object.entries(res.pay[k]).map(([c, o], i) => `<tr><td>${i ? '' : v.name}</td><td>${c.split(/[->]/).map(n => chip(k, +n, 's')).join(c.includes('>') ? '→' : ' ')}</td><td class="r">${yen(o * 100)}</td></tr>`)).join('')}</table>`}
      <h2 style="margin-top:22px">${last ? '最終' : ''}順位</h2>${ranks(p => { const b = p.i ? cpu[p.i] : S.placed; return b.length ? b.map(x => T[x.type].name).filter((x, i, a) => a.indexOf(x) === i).join('・') + 'を購入' : '見送り'; }, p => sg(S.rec[p.i].back - S.rec[p.i].stake))}`,
      `<div id="nf"><button class="go" id="nx">${last ? '最終結果を見る' : '次のレースへ'}</button></div>`);
    if (S.online && !last) return netFoot(); $('#nx').onclick = () => { if (last) { S.phase = 'final'; save(); draw(); } else { S.idx++; begin(); } };
  }
  function final() {
    const r = ranked(), my = r.find(p => p.i === 0); app.innerHTML = `<div class="view lobby"><div class="in" style="padding-top:32px"><div class="big"><div class="d">${my.r === 1 ? '優勝！' : my.r + '位'}</div><p>全${S.n}戦・元手 ${yen(S.n * 10000)}</p></div><div style="color:var(--ink)">${ranks(p => `元手の${(p.bal / (S.n * 10000) * 100).toFixed(0)}%`)}</div><button class="go" id="again" style="margin-top:20px">${S.online ? 'みんなの部屋へ戻る' : '集会所へ戻る'}</button></div></div>`;
    $$('.rankrow.me').forEach(e => { e.style.background = '#fff'; e.style.color = 'var(--turf)'; }); $('#again').onclick = () => { if (S.online) { S.phase = 'room'; S.fin = S.key.split(':')[0]; S.key = S.rdy = ''; save(); if (NET && NET.room) { NET.room.reopen(); return cast(); } return draw(); } S.phase = 'lobby'; nav = ['home']; save(); draw(); };
  }
  function draw() {
    if (S.phase !== 'lobby' && $('#sheet') && !gl.pause) { const h = S.phase; if (h !== draw.p) $('#sheet').remove(); } if (S.phase !== draw.p && $('#tip')) $('#tip').remove(); draw.p = S.phase; // 対戦が先へ進んだら、開いたままのメニューは閉じる
    pip.sync(); if (S.phase !== 'race') RV = null; if (S.phase !== 'race' && gl) { if (!gl.pad) gl.stop(); snd.endRace(); } if (S.phase !== 'race' && S.phase !== 'result') vo.stop();
    if (S.phase === 'room') return room();
    if (S.phase === 'lobby') return ['career', 'howto'].includes(nav[0]) ? P[nav[0]]() : lobby();
    if (S.phase === 'bet') { const [p, arg] = nav[nav.length - 1].split(':'); return P[p](arg); } if (S.phase === 'race') return raceView(); if (S.phase === 'result') return result(); final();
  }
  /* 計算が新しくなったら、途中のレースは作り直す。買った分は返し、終わったレースの結果はそのまま残して次へ進む */
  function migrate(o) {
    if (!o || o.ev === K.VER || !o.players || !o.players.length || !['bet', 'race', 'result'].includes(o.phase)) return; if (o.rec) { if (o.idx + 1 >= o.n) { o.phase = 'final'; o.ev = K.VER; return; } o.idx++; } else o.players[0].bal += K.stake(o.placed);
    Object.assign(o, { phase: 'bet', cart: [], draft: [], placed: [], rec: null, ev: K.VER }); o.players.forEach(p => { p.start = p.bal; });
  }
  function boot(hot) {
    restore(hot); if (!window.THREE || !window.Race3D) { $('#bootmsg').textContent = '3D表示の部品を読み込めませんでした。通信状況を確認して、ページを開き直してください。'; return; }
    try { gl = new Race3D(); } catch (e) { $('#bootmsg').textContent = 'この端末では3D表示を使えないようです。別のブラウザでお試しください。'; return; }
    if (S.online && S.ev && S.ev !== K.VER) { S.online = null; S.phase = 'lobby'; } migrate(S); migrate(S.held); const old = S.online && Date.now() - S.online.at > 3 * 3600e3, h = location.hash.match(/^#room-(\d{4})$/); if (old) { S.online = null; S.phase = 'lobby'; }
    if (S.phase === 'room') S.key = ''; else if (S.phase !== 'lobby') { if (!S.players.length) S.phase = 'lobby'; else setup(); } if (S.phase === 'lobby') S.online = null;
    if (h && !S.online && S.phase === 'lobby') { pre = h[1]; nav = ['multi']; }
    if (S.online) { let g = null; if (S.online.host) { try { g = JSON.parse(localStorage.getItem(RKEY)); } catch (e) { } if (!g) return leave('lost'); } draw(); if (g) host(g); else join(true); return; }
    draw();
  }
  const hot = window.claude && window.claude.hot; if (hot && hot.snapshot) hot.snapshot(() => S);
  if (hot && hot.ready) hot.ready(boot); else boot(hot && hot.data);
}
