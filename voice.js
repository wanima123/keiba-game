/* 音声の実況。Caster が「いま何を言うか」を決め、Voice が端末の読み上げ機能で声にする。
   Caster は見えている位置取りだけから話す(決まっている着順は使わない)。声が出ない端末でも、同じ文がテロップに出る。 */
(function (root) {
  const NODE = typeof module !== 'undefined', K = NODE ? require('./engine.js') : root.Keiba;
  class Caster {
    constructor(race) { this.r = race; this.f = {}; this.i = 0; this.last = ''; this.top = -1; this.since = 0; this.w = 0; }
    n(i) { return this.r.horses[i].name; }
    once(k, text, o) { if (this.f[k]) return null; this.f[k] = 1; return { text, ...o }; }
    /* s: { lead, x, rank, crossed, slow, wait, busy, dt }  戻り値: { text, now(割り込む), hot(0〜2), mute } か null */
    next(s) { const u = this.pick(s); if (!u || (u.text === this.last && !u.now)) return null; this.last = u.text; return u; }
    pick(s) {
      const v = this.r.venue, D = this.r.dist, rem = D - s.lead, L = v.L * .76, A = Math.PI * v.R, k = s.rank, n = j => this.n(k[j]), f = this.f;
      if (s.crossed.length) { const w = s.crossed[0] - 1, g = this.once('goal', `${this.n(w)}、ゴールイン！`, { now: true, hot: 2 }); if (g) return g; if (s.crossed.length < 3 || s.busy) return null; return this.result(s.crossed) || this.epilogue(s.crossed); }
      const st = this.once('start', 'スタートしました！', { now: true, hot: 1 }); if (st) return st;
      if (rem < L) { const a = this.once('straight', `さあ直線！先頭は${n(0)}！`, { now: true, hot: 1 }); if (a) return a; }
      const hole = s.news && s.news.findIndex(e => e.k === 'pit'); if (hole >= 0 && s.news) { const e = s.news[hole]; s.news.length = 0; return { text: `${this.n(e.i)}、穴に落ちた！`, now: true, hot: 2 }; }
      if (s.news && s.news.length && !s.slow) { // アルティメットモードの出来事は、ほかの話に割り込んで伝える
        const e = s.news.shift(), h = { now: true, hot: 2 }; if (e.k === 'wolf') return { text: '後方から、狼が迫っている！', ...h }; if (e.k === 'eat') return { text: `${this.n(e.i)}、狼につかまった！`, ...h };
        if (e.k === 'throw') return s.busy ? null : { text: `${['バナナ', '人参', '唐辛子'][e.c || 0]}が投げ込まれた！`, hot: 1 }; if (e.k === 'chili') return { text: `${this.n(e.i)}、唐辛子で火を吹いた！`, ...h }; if (e.k === 'carrot') return { text: `${this.n(e.i)}、人参を食べて急加速！`, ...h }; if (e.k === 'slip') return { text: `${this.n(e.i)}、バナナで滑った！`, ...h }; if (e.k === 'quake') return { text: '地震だ！全馬、落馬！', ...h };
        if (e.k === 'gate') return { text: `${this.n(e.i)}、ゲートが開かない！`, ...h }; if (e.k === 'met') return { text: '空から、隕石だ！', ...h }; if (e.k === 'boom') return { text: `${e.is.length}頭が、隕石に巻き込まれた！`, ...h };
        if (e.k === 'tired') return { text: `${this.n(e.i)}の騎手、バテてきた！`, hot: 1 }; if (e.k === 'foot') return { text: e.fast ? `${this.n(e.i)}の騎手、馬より速い！` : `${this.n(e.i)}の騎手、自分の足で走り出した！`, ...h }; if (e.k === 'rip' && e.ok) return { text: `${this.n(e.i)}、急加速！`, ...h }; if (e.k === 'bump' && (!this.f.bp || s.t - this.f.bp > 6)) { this.f.bp = s.t; return { text: '後ろの馬も、巻き込まれた！', ...h }; }
      }
      this.since = k[0] === this.top ? this.since + s.dt : 0; const moved = k[0] !== this.top; this.top = k[0]; if (moved) this.pend = s.lead > 150 && this.said >= 0 && k[0] !== this.said;
      if (s.busy) return null;
      if (s.slow || rem < 80) {
        const gap = s.x[k[0]] - s.x[k[1]], i = this.w++; if (rem < 5 && i > 1) return null;
        return [gap < 1.6 ? { text: `${n(0)}か！${n(1)}か！`, hot: 2 } : { text: `${n(0)}が先頭！`, hot: 2 }, gap < 1.6 ? { text: `${n(2)}も来た！`, hot: 2 } : { text: `${n(1)}が追う！届くか！`, hot: 2 }, gap < .8 ? { text: 'まったく並んだ！', hot: 2 } : { text: `先頭は${n(0)}！`, hot: 2 }][i] || null;
      }
      if (rem < L) { if (rem < 200 && rem > 105) { const a = this.once('r200', `残り200を切った！${n(1)}が追う！`, { hot: 1 }); if (a) return a; } return this.once('st2', `${n(2)}も来た！`, { hot: 1 }); }
      if (this.pend && this.since > .6 && s.lead > 150) { this.pend = false; this.said = k[0]; return { text: `先頭が変わった！${n(0)}！`, hot: rem < 500 ? 1 : 0 }; }
      if (rem < L + A * .5) { this.said = k[0]; const a = this.once('c4', `4コーナーへ。${n(0)}、${n(1)}、${n(2)}`, { hot: 1 }); if (a) return a; }
      else if (rem < L + A) { this.said = k[0]; const a = this.once('c3', `3コーナーに入ります。先頭は${n(0)}`, {  }); if (a) return a; }
      for (const d of [1600, 1000, 600]) if (D > d + 150 && rem < d && rem > d - 70) { const a = this.once('d' + d, `残り${d}メートルを切りました`, {  }); if (a) return a; }
      return this.filler(s, k, n);
    }
    filler(s, k, n) { // 前から順に隊列を紹介し、合間に買った馬と1番人気の位置を伝える
      const pop = this.r.horses.findIndex(h => h.pop === 1), m = k.length, at = i => k.indexOf(i) + 1, far = Math.min(30, Math.round((s.x[k[0]] - s.x[k[k.length - 1]]) / 2.4));
      for (let c = 0; c < 7; c++) switch (this.i++ % 7) {
        case 0: this.said = k[0]; return { text: `先頭は${n(0)}、2番手に${n(1)}` };
        case 1: return { text: `3番手に${n(2)}、続いて${n(3)}` };
        case 2: { const l = k.slice(4, Math.min(7, m - 3)); if (!l.length) break; return { text: `中団に${l.map(i => this.n(i)).join('、')}` }; }
        case 3: { const l = k.slice(7, m - 3); if (!l.length) break; return { text: `続いて${l.map(i => this.n(i)).join('、')}` }; } // 競走中止で頭数が減っていることがある
        case 4: return { text: `後方に${n(m - 3)}、${n(m - 2)}、最後方は${n(m - 1)}` };
        case 5: if (at(pop)) return { text: `1番人気の${this.n(pop)}、いま${at(pop)}番手` }; break;
        case 6: if (far >= 4) return { text: `先頭から最後方まで、およそ${far}馬身` };
      }
      return null;
    }
    result(c) { return this.once('res', `1着${c[0]}番${this.n(c[0] - 1)}、2着${c[1]}番${this.n(c[1] - 1)}、3着${c[2]}番${this.n(c[2] - 1)}`, { hot: 1 }); }
    epilogue(c) { const p = this.r.horses[c[0] - 1].pop; return p === 1 ? this.once('epi', '1番人気に応えました！', { hot: 1 }) : p >= 6 ? this.once('epi', `${p}番人気の激走！波乱の決着です`, { hot: 1 }) : null; }
  }
  /* 声の長さの見積もり(秒)。端末の声には頼らず文の長さだけで決めるので、全員の台本が同じ進み方になる */
  const RATE = [1.2, 1.32, 1.42, 1.05], span = (race, u) => .45 + u.text.length * .135 / RATE[u.hot || 0];
  /* 1レース分の実況の台本。レースの番号だけから決まるので、みんなで遊ぶときも全員に同じセリフが同じ場面で流れる。
     pre: 出走前(pre.at は画面が出てからの秒)、fan: ファンファーレの時刻、go: 出走の時刻、run: レース中(at はレースの時計) */
  function script(race, res) {
    const v = race.venue, wet = race.going !== '良', r = K.rng(race.seed * 17 + race.no * 31), n = r.int(1, 2), sky = wet && race.sky === 'day' ? 'rain' : race.sky, say = { day1: '晴れ渡る晴天の中、', day2: '雲ひとつない青空の下、', rain1: '雨上がりの空の下、', rain2: '水を含んだ馬場に、緊張が走ります。', dusk1: '夕焼けに染まる空の下、', dusk2: '沈みゆく夕日を背に、', night1: 'まばゆい照明に照らされて、', night2: '夜空にきらめく照明の中、' };
    const open = { text: `${say[sky + n]}${v.name}競馬場、第${race.no}レース。${race.surface}、${race.dist}メートル`, at: .5 }, g = r.int(1, 2), gate = { text: g === 1 ? '各馬、ゲートに収まりました' : '最後の一頭が、ゲートに入りました', now: true };
    const fan = open.at + span(race, open) + .35; gate.at = fan + 3.3; const go = gate.at + span(race, gate) + .35;
    const news = res.sim ? [...res.sim.log] : [], c = new Caster(race), run = [], k = K.playK(race, res), dt = 1 / 20; const cue = []; let t = 0, real = 0, until = 0, end = 0;
    while (real < 300) {
      const x = race.horses.map((_, i) => K.pos(race, res, i, t)), rank = x.map((_, i) => i).filter(i => !K.isGone(res, i, t)).sort((a, b) => x[b] - x[a]), lead = x[rank[0]], crossed = res.order.filter(o => t >= res.T[o - 1]);
      const u = c.next({ lead, x, rank, crossed, slow: race.dist - lead <= 95, busy: real < until, dt, t, news: news.length && news[0].t <= t ? (cue.push(...news.splice(0, news.findIndex(e => e.t > t) < 0 ? news.length : news.findIndex(e => e.t > t))), cue) : cue }); if (u) { run.push({ ...u, at: t }); until = real + span(race, u) + .16; }
      if (crossed.length === K.FIN(res) && (end += dt) > 6) break; real += dt; t += dt * K.playRate(race, res, k, lead, t);
    }
    return { pre: [open, gate], fan, go, run };
  }
  /* 払戻金の場内アナウンス。式別・組み合わせ・100円あたりの金額を、決まった順に1つずつ読む */
  function payLines(res) {
    const l = [{ text: '確定いたしました。払戻金をお知らせいたします' }];
    for (const t of ['tan', 'fuku', 'waku', 'uren', 'wide', 'utan', 'fuku3', 'tan3']) Object.entries(res.pay[t]).forEach(([k, o], i) => {
      const n = k.split(/[->]/), y = Math.round(o * 100), one = n.length === 1; l.push({ text: `${i ? '' : K.TYPES[t].name + '、'}${one ? n[0] + '番' : n.join('、')}、${y}円` });
    });
    return [...l, { text: '以上でございます' }].map(u => ({ ...u, hot: 3 }));
  }
  /* 読み上げが間違えやすい言葉は、声に渡すときだけかなに直す(テロップは漢字のまま)。長い言葉を先に書く */
  const YOMI = [['最後方', 'さいこうほう'], ['狼', 'おおかみ'], ['隕石', 'いんせき'], ['人参', 'にんじん'], ['唐辛子', 'とうがらし'], ['急加速', 'きゅうかそく'], ['開かない', 'あかない'], ['3頭', 'さんとう'], ['2頭', 'にとう'], ['落馬', 'らくば'], ['全馬', 'ぜんば'], ['後方', 'こうほう'], ['中団', 'ちゅうだん'], ['馬身', 'ばしん'], ['激走', 'げきそう'], ['各馬', 'かくば'], ['一頭', 'いっとう'], ['晴天の中', '晴天のなか'], ['照明の中', '照明のなか'], ['空の下', '空のもと'], ['潮見', 'しおみ'], ['高嶺', 'たかね'], ['白樺', 'しらかば'], ['桜坂', 'さくらざか'], ['芝', 'しば'], ['払戻金', 'はらいもどしきん'], ['単勝', 'たんしょう'], ['複勝', 'ふくしょう'], ['枠連', 'わくれん'], ['馬連', 'うまれん'], ['馬単', 'うまたん'], ['3連複', 'さんれんぷく'], ['3連単', 'さんれんたん']];
  const yomi = t => YOMI.reduce((a, [k, y]) => a.split(k).join(y), t.replace(/(\d+)R/, '第$1レース'));
  if (typeof module !== 'undefined') { module.exports = { payLines, script, span, yomi }; return; }

  const KEY = 'keiba-voice', sy = root.speechSynthesis, U = root.SpeechSynthesisUtterance; let on = true, voice = null, until = 0, turn = 0, cur = null, timer = 0;
  try { on = localStorage.getItem(KEY) !== '0'; } catch (e) { }
  /* 声は、端末に入っている日本語の女性の声だけを使う。質のよいものを優先する */
  const MALE = /Otoya|Hattori|Keita|Ichiro|Daichi|Naoki|Takumi|(^|[^a-z])male|Eddy|Reed|Rocko|Grandpa/i, PLAIN = /Flo|Grandma|Sandy|Shelley/i, ja = () => sy ? sy.getVoices().filter(v => /^ja/i.test(v.lang)) : [];
  function find() { const hq = v => /enhanced|premium|natural|拡張|プレミアム/i.test(v.name + v.voiceURI) ? 2 : PLAIN.test(v.name) ? 0 : 1; voice = ja().filter(v => !MALE.test(v.name)).sort((a, b) => hq(b) - hq(a))[0] || null; }
  if (sy) { find(); if (sy.addEventListener) sy.addEventListener('voiceschanged', find); else sy.onvoiceschanged = find; }
  // 声の一覧は遅れて届くことがあり、届いた合図が来ない端末もある。見つかるまで毎回探す。見つからなくても、言語の指定だけで話させてみる
  const can = () => !!(sy && U), none = () => sy.getVoices().length > 0 && !ja().some(v => !MALE.test(v.name)), use = () => on && can() && !none() && root.KeibaSound.on && document.visibilityState === 'visible';
  let started = false, plain = false; const info = { err: '' };
  function make(text, hot = 0) {
    if (!voice) find(); const u = new U(text); u.lang = 'ja-JP'; if (voice && !plain) u.voice = voice; u.rate = RATE[hot]; u.pitch = [1, 1.12, 1.25, 1][hot]; u.volume = 1; return u;
  }
  /* iPhoneは、指で触れた瞬間に一度話させないと使えない。実際に話し始めたと分かるまで、押すたびに試す */
  function unlock() { if (started || !use() || sy.speaking || cur) return; try { const u = new U(' '); u.volume = 0; u.lang = 'ja-JP'; sy.speak(u); } catch (e) { } }
  addEventListener('click', unlock, { capture: true });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'visible') Voice.stop(); });
  function fire(text, hot, again, done) {
    const was = sy.speaking || sy.pending, u = make(text, hot), est = 450 + text.length * 135 / u.rate; clearTimeout(timer); clearTimeout(watch); cur = u; if (was) sy.cancel(); if (sy.paused) sy.resume(); let begun = false;
    until = performance.now() + est * 1.8;
    u.onstart = () => { begun = started = true; info.err = ''; if (cur === u) clearTimeout(watch); };
    u.onend = () => { if (cur === u) { cur = null; until = performance.now() + 220; clearTimeout(watch); done?.(begun); } };
    u.onerror = e => { if (cur !== u) return; info.err = e.error || 'error'; if (again && info.err !== 'not-allowed') { plain = true; return fire(text, hot, false, done); } cur = null; until = performance.now() + est; clearTimeout(watch); done?.(false); };
    const go = () => { if (cur !== u) return; sy.speak(u); watch = setTimeout(() => { // 話し始めないときは、声の指定を外して一度だけやり直す
      if (cur !== u || begun || sy.speaking && !again) return; if (again) { plain = true; sy.cancel(); return fire(text, hot, false, done); } info.err = 'no-start'; cur = null; done?.(false); }, 1300); };
    if (was) timer = setTimeout(go, 130); else go(); // 取り消した直後だと話し始めない端末がある
  }
  let watch = 0; const live = () => on && root.KeibaSound.on && document.visibilityState === 'visible';
  const Voice = {
    can, get on() { return on; }, toggle() { on = !on; try { localStorage.setItem(KEY, on ? '1' : '0'); } catch (e) { } if (!on) Voice.stop(); return on; },
    get busy() { return performance.now() < until; }, get talking() { return !!cur && Voice.busy; },
    say(text, o = {}) { const hot = o.hot || 0; until = performance.now() + 1000 * span(null, { text, hot }); if (!o.mute && use() && (o.now || !cur || !sy.speaking)) fire(yomi(text), hot, true); },
    /* 「声を試す」: 押した瞬間に話し、結果を done(話せたか, 理由) で返す */
    test(done) { Voice.stop(); plain = false; if (!can() || none()) return done(false, '日本語の女性の声がこの端末に入っていません'); fire('さあ直線！先頭はニドネキング！', 1, true, ok => done(ok, info.err)); },
    /* 場内アナウンス。いま話している声が終わるのを待ち、チャイムのあと、1文ずつ読む。Voice.stop() で止まる */
    read(lines) {
      const id = ++turn, alive = () => id === turn && live(), wait = (f, ms) => setTimeout(() => { if (alive()) f(); }, ms); let n = 0;
      const next = i => { if (i >= lines.length) return; const u = lines[i], after = () => wait(() => next(i + 1), i ? 330 : 600); if (!use()) return; let done = false; const fin = () => { if (!done) { done = true; after(); } }; fire(yomi(u.text), u.hot, true, fin); wait(fin, 3500 + u.text.length * 420); }; // 終わりの合図が来ない端末でも先へ進む
      const begin = () => { if (Voice.talking && n++ < 40) return wait(begin, 250); root.KeibaSound.chime(); wait(() => next(0), 1900); }; wait(begin, 1800);
    },
    stop() { turn++; clearTimeout(timer); clearTimeout(watch); cur = null; until = 0; if (can() && (sy.speaking || sy.pending)) sy.cancel(); }
  };
  root.KeibaVoice = Voice; root.KeibaScript = script; root.KeibaPay = payLines;
})(typeof window !== 'undefined' ? window : globalThis);
