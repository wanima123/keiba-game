/* 音声の実況。Caster が「いま何を言うか」を決め、Voice が端末の読み上げ機能で声にする。
   Caster は見えている位置取りだけから話す(決まっている着順は使わない)。声が出ない端末でも、同じ文がテロップに出る。 */
(function (root) {
  class Caster {
    constructor(race, mine = []) { this.r = race; this.mine = mine; this.f = {}; this.i = 0; this.m = 0; this.last = ''; this.top = -1; this.since = 0; this.w = 0; }
    n(i) { return this.r.horses[i].name; }
    once(k, text, o) { if (this.f[k]) return null; this.f[k] = 1; return { text, ...o }; }
    /* s: { lead, x, rank, crossed, slow, wait, busy, dt }  戻り値: { text, now(割り込む), hot(0〜2), mute } か null */
    next(s) { const u = this.pick(s); if (!u || (u.text === this.last && !u.now)) return null; this.last = u.text; return u; }
    pick(s) {
      const v = this.r.venue, D = this.r.dist, rem = D - s.lead, L = v.L * .76, A = Math.PI * v.R, k = s.rank, n = j => this.n(k[j]), f = this.f;
      if (s.wait) return this.once('wait', `${v.name}${this.r.no}R、${this.r.surface}${D}メートル。各馬ゲートに収まりました`, { mute: true }); // ファンファーレの間は声を出さない
      if (s.crossed.length) { const g = this.once('goal', `${this.n(s.crossed[0] - 1)}、ゴールイン！`, { now: true, hot: 2 }); if (g) return g; if (s.crossed.length < 3 || s.busy) return null; return this.result(s.crossed) || this.epilogue(s.crossed); }
      const st = this.once('start', 'スタートしました！', { now: true, hot: 1 }); if (st) return st;
      if (rem < L) { const a = this.once('straight', `さあ直線！先頭は${n(0)}！`, { now: true, hot: 1 }); if (a) return a; }
      this.since = k[0] === this.top ? this.since + s.dt : 0; const moved = k[0] !== this.top; this.top = k[0]; if (moved) this.pend = s.lead > 150 && this.said >= 0 && k[0] !== this.said;
      if (s.busy) return null;
      if (s.slow || rem < 80) {
        const gap = s.x[k[0]] - s.x[k[1]], i = this.w++; if (rem < 5 && i > 1) return null;
        return [{ text: gap < 1.6 ? `${n(0)}か！${n(1)}か！` : `${n(0)}が抜け出した！`, hot: 2 }, { text: gap < 1.6 ? `${n(2)}も来ている！` : `${n(1)}が追う！届くか！`, hot: 2 }, { text: gap < .8 ? 'まったく並んだ！' : `先頭は${n(0)}！`, hot: 2 }][i] || null;
      }
      if (rem < L) { if (rem < 200 && rem > 105) { const a = this.once('r200', `残り200を切った！${n(1)}が追う！`, { hot: 1 }); if (a) return a; } const a = this.once('st2', `${n(2)}、${n(3)}も伸びてくる！`, { hot: 1 }); return a; }
      if (this.pend && this.since > .6 && s.lead > 150) { this.pend = false; this.said = k[0]; return { text: `${n(0)}が先頭に変わりました`, hot: rem < 500 ? 1 : 0 }; }
      if (rem < L + A * .5) { this.said = k[0]; const a = this.once('c4', `4コーナーへ。${n(0)}、${n(1)}、${n(2)}`, { hot: 1 }); if (a) return a; }
      else if (rem < L + A) { this.said = k[0]; const a = this.once('c3', `3コーナーに入ります。先頭は${n(0)}`); if (a) return a; }
      for (const d of [1600, 1000, 600]) if (D > d + 150 && rem < d && rem > d - 70) { const a = this.once('d' + d, `残り${d}メートルを切りました`); if (a) return a; }
      return this.filler(s, k, n);
    }
    filler(s, k, n) { // 前から順に隊列を紹介し、合間に買った馬と1番人気の位置を伝える
      const pop = this.r.horses.findIndex(h => h.pop === 1), at = i => k.indexOf(i) + 1, far = Math.round((s.x[k[0]] - s.x[k[7]]) / 2.4);
      for (let c = 0; c < 8; c++) switch (this.i++ % 8) {
        case 0: this.said = k[0]; return { text: `先頭は${n(0)}、2番手に${n(1)}` };
        case 1: return { text: `3番手に${n(2)}、続いて${n(3)}` };
        case 2: if (!this.mine.length) break; { const i = this.mine[this.m++ % this.mine.length] - 1; return { text: `あなたの${i + 1}番、${this.n(i)}は${at(i)}番手です` }; }
        case 3: return { text: `中団に${n(4)}、${n(5)}` };
        case 4: return { text: `後方に${n(6)}、最後方は${n(7)}` };
        case 5: return { text: `1番人気の${this.n(pop)}は、いま${at(pop)}番手` };
        case 6: if (!this.mine.length) break; { const i = this.mine[this.m++ % this.mine.length] - 1; return { text: at(i) <= 3 ? `あなたの${i + 1}番、${this.n(i)}、いい位置です` : `あなたの${i + 1}番、${this.n(i)}は${at(i)}番手。ここからです` }; }
        case 7: if (far < 4) break; return { text: `先頭から最後方まで、およそ${far}馬身` };
      }
      return null;
    }
    result(c) { return this.once('res', `1着${c[0]}番${this.n(c[0] - 1)}、2着${c[1]}番${this.n(c[1] - 1)}、3着${c[2]}番${this.n(c[2] - 1)}`, { hot: 1 }); }
    epilogue(c) { const p = this.r.horses[c[0] - 1].pop; return p === 1 ? this.once('epi', '1番人気に応えました！', { hot: 1 }) : p >= 6 ? this.once('epi', `${p}番人気の激走！波乱の決着です`, { hot: 1 }) : null; }
  }
  /* 読み上げが間違えやすい言葉は、声に渡すときだけかなに直す(テロップは漢字のまま)。長い言葉を先に書く */
  const YOMI = [['最後方', 'さいこうほう'], ['後方', 'こうほう'], ['中団', 'ちゅうだん'], ['馬身', 'ばしん'], ['激走', 'げきそう']];
  const yomi = t => YOMI.reduce((a, [k, y]) => a.split(k).join(y), t.replace(/(\d+)R/, '第$1レース'));
  if (typeof module !== 'undefined') { module.exports = { Caster, yomi }; return; }

  const KEY = 'keiba-voice', sy = root.speechSynthesis, U = root.SpeechSynthesisUtterance; let on = true, voice = null, until = 0, cur = null, timer = 0;
  try { on = localStorage.getItem(KEY) !== '0'; } catch (e) { }
  /* 声の選び方: 'm' 男性におまかせ、'f' 女性におまかせ、'low' 低く加工、それ以外は声の名前そのもの */
  const WHO = 'keiba-voice-who', MALE = /Otoya|Hattori|Keita|Ichiro|Daichi|Naoki|Takumi|(^|[^a-z])male/i, ROBO = /Eddy|Reed|Rocko|Grandpa/i, ROBOF = /Flo|Grandma|Sandy|Shelley/i; let who = 'm', low = false;
  try { who = localStorage.getItem(WHO) || 'm'; } catch (e) { }
  const list = () => { const n = new Set(); return sy ? sy.getVoices().filter(v => /^ja/i.test(v.lang) && !n.has(v.name) && n.add(v.name)) : []; };
  function find() {
    const l = list(), hq = v => /enhanced|premium|natural|拡張|プレミアム/i.test(v.name + v.voiceURI) ? 1 : 0, best = f => l.filter(f).sort((a, b) => hq(b) - hq(a))[0], fem = v => !MALE.test(v.name) && !ROBO.test(v.name); low = false;
    const own = l.find(v => v.name === who); if (own) { voice = own; return; }
    if (who === 'f') { voice = best(v => fem(v) && !ROBOF.test(v.name)) || best(fem) || l[0] || null; return; }
    if (who !== 'low') { voice = best(v => MALE.test(v.name)) || best(v => ROBO.test(v.name)) || null; if (voice) return; } // 男性の声が入っていない端末では、女性の声を低くして代わりにする
    voice = best(v => fem(v) && !ROBOF.test(v.name)) || l[0] || null; low = true;
  }
  if (sy) { find(); if (sy.addEventListener) sy.addEventListener('voiceschanged', find); else sy.onvoiceschanged = find; }
  // 声の一覧は遅れて届くことがあり、届いた合図が来ない端末もある。見つかるまで毎回探す。見つからなくても、言語の指定だけで話させてみる
  const can = () => !!(sy && U), use = () => on && can() && root.KeibaSound.on && document.visibilityState === 'visible';
  let started = false, plain = false; const info = { err: '' };
  function make(text, hot = 0) {
    if (!voice) find(); const u = new U(text); u.lang = 'ja-JP'; if (voice && !plain) u.voice = voice; u.rate = [1.2, 1.32, 1.42][hot]; u.pitch = [1, 1.12, 1.25][hot] * (low ? .55 : 1); u.volume = 1; return u;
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
  let watch = 0;
  const Voice = {
    can, get on() { return on; }, toggle() { on = !on; try { localStorage.setItem(KEY, on ? '1' : '0'); } catch (e) { } if (!on) Voice.stop(); return on; },
    get who() { return who; }, list: () => list().map(v => v.name), set(w) { who = w; try { localStorage.setItem(WHO, w); } catch (e) { } find(); },
    get busy() { return performance.now() < until; }, get talking() { return !!cur && Voice.busy; },
    say(text, o = {}) { const hot = o.hot || 0; until = performance.now() + 450 + text.length * 135 / [1.2, 1.32, 1.42][hot]; if (!o.mute && use()) fire(yomi(text), hot, true); },
    /* 「声を試す」: 押した瞬間に話し、結果を done(話せたか, 声の名前, 理由) で返す */
    test(done) { Voice.stop(); plain = false; fire('さあ直線！先頭はニドネキング！', 1, true, okd => done(okd, voice && !plain ? voice.name + (low ? '・低く加工' : '') : '', info.err)); },
    stop() { clearTimeout(timer); clearTimeout(watch); cur = null; until = 0; if (can() && (sy.speaking || sy.pending)) sy.cancel(); }
  };
  root.KeibaVoice = Voice; root.KeibaCaster = Caster;
})(typeof window !== 'undefined' ? window : globalThis);
