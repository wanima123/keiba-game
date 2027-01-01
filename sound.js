/* 音。音源ファイルは使わず、すべてWeb Audioでその場で作る。曲はすべてこのゲームのオリジナル。
   音が使えない端末や、まだ一度も画面に触れていないときは、何も鳴らさずに進む。 */
(function () {
  const KEY = 'keiba-sound', AC = window.AudioContext || window.webkitAudioContext;
  let on = true, c = null, out, crowd, muf, noise, thud = [], step = [], beat = 0, last = 0, live = false, roar = 0;
  try { on = localStorage.getItem(KEY) !== '0'; } catch (e) { }
  const ok = () => on && c && c.state === 'running', clamp = (x, a, b) => Math.min(b, Math.max(a, x));

  function make() {
    if (c || !AC) return; c = new AC(); const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 6; out = c.createGain(); out.gain.value = on ? .8 : 0; out.connect(comp); comp.connect(c.destination);
    const sr = c.sampleRate, buf = (sec, f) => { const b = c.createBuffer(1, sr * sec | 0, sr), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = f(i / sr, i); return b; };
    noise = buf(3, () => Math.random() * 2 - 1);
    for (let k = 0; k < 4; k++) { let lp = 0, ph = 0; thud.push(buf(.16, t => { lp += ((Math.random() * 2 - 1) - lp) * .16; ph += 2 * Math.PI * (70 + 130 * Math.exp(-t * 45) + k * 7) / sr; return (Math.sin(ph) * .75 * Math.exp(-t * 34) + lp * 1.5 * Math.exp(-t * 48)) * Math.min(1, t * 900); })); }
    // 歓声: 雑音を声の高さの帯に絞り、うねらせて重ねる
    muf = c.createBiquadFilter(); muf.type = 'lowpass'; muf.frequency.value = 6000; crowd = c.createGain(); crowd.gain.value = 0; muf.connect(crowd); crowd.connect(out);
    [[520, .8, .9, .31], [980, 1.1, .7, .47], [1750, 1.4, .35, .73], [2900, 1.2, .12, 1.1]].forEach(([f, q, g, lfo], i) => {
      const s = c.createBufferSource(); s.buffer = noise; s.loop = true; s.playbackRate.value = .9 + i * .07; const b = c.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; const v = c.createGain(); v.gain.value = g;
      const o = c.createOscillator(), d = c.createGain(); o.frequency.value = lfo; d.gain.value = g * .35; o.connect(d); d.connect(v.gain); o.start(); s.connect(b); b.connect(v); v.connect(muf); s.start();
    });
  }
  function unlock() { make(); if (c && c.state !== 'running' && document.visibilityState === 'visible') c.resume().catch(() => { }); }
  // iPhoneは指で触れた瞬間でないと音を出せないので、触れるたびに起こす
  for (const e of ['pointerdown', 'touchend', 'click', 'keydown']) addEventListener(e, unlock, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => { if (!c) return; if (document.visibilityState === 'visible') c.resume().catch(() => { }); else c.suspend().catch(() => { }); });
  addEventListener('click', e => { const b = e.target.closest && e.target.closest('button'); if (b && !b.disabled) tone(b.classList.contains('go') ? 880 : 1250, 0, .035, .05, 'triangle'); }, true);

  function tone(f, at, len, vol, type = 'sine', to) { if (!ok()) return; const t = c.currentTime + at, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + len); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .006); g.gain.exponentialRampToValueAtTime(.0005, t + len); o.connect(g); g.connect(out); o.start(t); o.stop(t + len + .02); }
  function hit(b, vol, rate = 1, at = 0) { if (!ok()) return; const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; s.playbackRate.value = rate; g.gain.value = vol; s.connect(g); g.connect(out); s.start(c.currentTime + at); }
  function brass(n, at, len, vol) { // のこぎり波2本を、明るさを変えながら鳴らして金管らしくする
    if (!ok()) return; const t = c.currentTime + at, f = 440 * 2 ** ((n - 69) / 12), lp = c.createBiquadFilter(), g = c.createGain(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(f * 1.5, t); lp.frequency.linearRampToValueAtTime(f * 6, t + .05); lp.frequency.linearRampToValueAtTime(f * 3.2, t + len);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .025); g.gain.setValueAtTime(vol * .85, t + Math.max(.03, len - .05)); g.gain.linearRampToValueAtTime(0, t + len); lp.connect(g); g.connect(out); for (const d of [-4, 5]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = d; o.connect(lp); o.start(t); o.stop(t + len + .02); }
  }
  const to = (p, v, s) => p.setTargetAtTime(v, c.currentTime, s);

  const api = {
    get on() { return on; }, get ctx() { return c; },
    toggle() { on = !on; try { localStorage.setItem(KEY, on ? '1' : '0'); } catch (e) { } unlock(); if (c) to(out.gain, on ? .8 : 0, .02); return on; },
    /* 発走前のファンファーレ(約3.2秒) */
    fanfare() { const q = .135; [[65, 0, 1], [65, 1, 1], [70, 2, 2], [69, 4, 1], [70, 5, 1], [74, 6, 3], [72, 9, 1], [70, 10, 2], [75, 12, 2], [74, 14, 1], [75, 15, 1], [77, 16, 7]].forEach(([n, a, l]) => { brass(n, a * q, l * q * .94, .13); brass(n - (n > 73 ? 4 : 5), a * q, l * q * .94, .07); }); [[46, 0, 5.6], [51, 6, 5.6], [53, 12, 3.7], [46, 16, 7]].forEach(([n, a, l]) => brass(n, a * q, l * q, .1)); for (const a of [0, 6, 12, 16]) hit(thud[0], .8, .6, a * q); },
    gate() { if (!ok()) return; const s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime; s.buffer = noise; b.type = 'bandpass'; b.frequency.value = 2100; b.Q.value = .8; g.gain.setValueAtTime(.6, t); g.gain.exponentialRampToValueAtTime(.001, t + .22); s.connect(b); b.connect(g); g.connect(out); s.start(t, 1, .25); hit(thud[1], 1, 1.3); tone(330, 0, .18, .12, 'square', 190); },
    startRace() { step = []; beat = 0; roar = 0; live = true; },
    /* 毎フレーム呼ぶ。足音は実際の馬の位置から、カメラに近い4頭ぶんだけ鳴らす */
    race(gl, dt, surface, talk) {
      if (!live || !ok()) return; const rem = gl.race.dist - gl.lead, near = gl.h.map((h, i) => [h.G.position.distanceTo(gl.cam.position), i]).sort((a, b) => a[0] - b[0]);
      near.forEach(([d, i], k) => { const p = gl.x[i] / 7.6 + i * .37, n = Math.floor(p * 2), was = step[i]; step[i] = n; if (k > 3 || was === undefined || n <= was || gl.lead < 1) return; const v = (talk ? .6 : 1) * clamp(9 / (d + 5), .05, .75) * (.8 + Math.random() * .4), r = (surface === '芝' ? .92 : 1.12) * (gl.slow ? .72 : 1) * (.93 + Math.random() * .14); hit(thud[i % 4], v, r); hit(thud[(i + 1) % 4], v * .75, r * 1.08, gl.slow ? .16 : .045); });
      const goal = gl.crossed.length > 0; if (goal && !roar) { roar = 1; api.goal(); } roar *= Math.exp(-dt / 3.5);
      const v = goal ? .1 + .5 * roar : gl.slow ? .1 : .035 + .2 * clamp((620 - rem) / 480, 0, 1); to(crowd.gain, v * (talk ? .55 : 1), goal ? .08 : .3); to(muf.frequency, goal ? 6500 : gl.slow ? 420 : 3800, goal ? .05 : .25);
      if (gl.slow && !goal && rem < 60) { beat -= dt; if (beat <= 0) { beat = .82; hit(thud[0], 1.1, .55); hit(thud[2], .7, .5, .2); } } // スロー中は心臓の音
    },
    /* アルティメットモード */
    howl() { tone(290, 0, .5, .16, 'triangle', 560); tone(560, .42, 1.2, .16, 'triangle', 500); tone(500, 1.5, .5, .1, 'triangle', 330); tone(870, .42, 1.1, .04, 'sine', 780); },
    chomp() { hit(thud[0], 1.4, .8); hit(thud[2], 1.4, 1.5, .02); tone(170, .02, .22, .3, 'square', 60); hit(thud[1], 1.1, .7, .3); hit(thud[1], .9, .8, .48); },
    boom() { if (!ok()) return; const o = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime; o.buffer = noise; f.type = 'lowpass'; f.frequency.setValueAtTime(1600, t); f.frequency.exponentialRampToValueAtTime(70, t + 1.6); g.gain.setValueAtTime(3, t); g.gain.exponentialRampToValueAtTime(.01, t + 2); o.connect(f); f.connect(g); g.connect(out); o.start(t); hit(thud[0], 2, .3); hit(thud[1], 2, .4, .08); },
    meteor() { tone(1500, 0, 1.9, .16, 'sawtooth', 160); tone(2100, 0, 1.9, .08, 'sine', 240); }, pit() { tone(1300, 0, 1, .2, 'triangle', 130); hit(thud[0], 1.5, .5, 1); }, bump() { hit(thud[1], 1.4, 1.1); tone(260, 0, .14, .16, 'square', 120); },
    rattle() { for (let i = 0; i < 5; i++) { hit(thud[2], .9, 2.2, i * .16); tone(190 + i % 2 * 40, i * .16, .07, .1, 'square'); } }, dash() { [880, 1175, 1568, 2093].forEach((f, i) => tone(f, i * .06, .2, .14, 'triangle')); }, fizz() { tone(330, 0, .3, .14, 'triangle', 150); },
    rip() { if (!ok()) return; for (const [a, d] of [[0, .13], [.16, .24]]) { const o = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime + a; o.buffer = noise; f.type = 'highpass'; f.frequency.setValueAtTime(1500, t); f.frequency.linearRampToValueAtTime(4200, t + d); g.gain.setValueAtTime(.9, t); g.gain.linearRampToValueAtTime(.01, t + d); o.connect(f); f.connect(g); g.connect(out); o.start(t, a * 3, d); } },
    fire() { if (!ok()) return; const o = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime; o.buffer = noise; f.type = 'bandpass'; f.Q.value = .6; f.frequency.setValueAtTime(400, t); f.frequency.linearRampToValueAtTime(1500, t + .35); f.frequency.linearRampToValueAtTime(500, t + 1.9); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1.5, t + .15); g.gain.setValueAtTime(1.3, t + 1.5); g.gain.exponentialRampToValueAtTime(.01, t + 2.1); o.connect(f); f.connect(g); g.connect(out); o.start(t); o.stop(t + 2.2); hit(thud[0], 1.3, .5); }, hotFoot() { tone(700, 0, .1, .13, 'square', 1500); tone(900, .13, .12, .12, 'square', 1700); },
    pant() { for (let i = 0; i < 3; i++) { tone(300 - i * 30, i * .24, .16, .1, 'triangle', 180); hit(thud[3], .35, 2.4, i * .24); } },
    quack() { tone(620, 0, .09, .12, 'square', 380); tone(700, .12, .12, .12, 'square', 340); }, boko() { hit(thud[1], 1.3, 1.5); tone(240, 0, .12, .2, 'triangle', 90); tone(980, .07, .16, .12, 'square', 320); [1400, 1760, 1320].forEach((f, i) => tone(f, .28 + i * .09, .08, .05, 'sine')); },
    rage() { for (const [t, d] of [[0, .5], [.6, .9]]) { tone(210, t, d, .22, 'sawtooth', 95); tone(160, t, d, .2, 'square', 70); tone(330, t + .02, d * .8, .08, 'sawtooth', 140); } }, stomp() { hit(thud[0], 2.2, .32); hit(thud[1], 1.8, .45, .05); tone(75, 0, .35, .3, 'sine', 32); },
    munch() { for (let i = 0; i < 3; i++) { hit(thud[2], .8, 2.6, i * .11); tone(900 - i * 120, i * .11, .05, .08, 'square'); } [784, 1047, 1319, 1760].forEach((f, i) => tone(f, .32 + i * .055, .2, .14, 'triangle')); },
    toss() { tone(520, 0, .5, .12, 'sine', 1500); }, splat() { tone(420, 0, .1, .14, 'triangle', 180); hit(thud[3], .7, 1.6); },
    skid() { tone(1500, 0, .16, .16, 'triangle', 2600); tone(2600, .15, .6, .13, 'triangle', 420); hit(thud[0], 1, 1, .55); },
    quake() { if (!ok()) return; for (let i = 0; i < 16; i++) hit(thud[i % 4], 1.5 - i * .05, .35 + Math.random() * .25, i * .13); const o = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime; o.buffer = noise; f.type = 'lowpass'; f.frequency.value = 95; g.gain.setValueAtTime(2.6, t); g.gain.exponentialRampToValueAtTime(.01, t + 2.8); o.connect(f); f.connect(g); g.connect(out); o.start(t); },
    chime() { [[659, 0], [784, .36], [988, .72], [1319, 1.08]].forEach(([f, t]) => { tone(f, t, 1.1, .11); tone(f * 2.76, t, .35, .02); }); }, // 場内アナウンスの合図
    tick() { tone(1400, 0, .06, .12, 'triangle'); },
    hush() { if (c) to(crowd.gain, 0, .1); },
    endRace() { live = false; if (c) to(crowd.gain, 0, .5); },
    goal() { [70, 74, 77].forEach(n => brass(n, 0, .5, .07)); tone(1865, 0, .9, .07); tone(2794, .02, .7, .04); },
    hot(h) { if (h === 3) [784, 988, 1319].forEach((f, i) => tone(f, i * .07, .2, .1, 'triangle')); else if (h === 2) tone(784, 0, .16, .07, 'triangle', 988); },
    win() { [70, 74, 77, 82, 86].forEach((n, i) => { const f = 440 * 2 ** ((n - 57) / 12); tone(f, .1 + i * .085, .55, .24, 'triangle'); tone(f * 2, .1 + i * .085, .3, .08); }); [58, 65, 70, 74].forEach(n => brass(n, .56, .8, .1)); },
    lose() { brass(58, 0, .24, .07); brass(57, .26, .24, .07); brass(53, .52, .6, .07); },
    ticket() { tone(1568, 0, .35, .1); tone(2093, .09, .5, .1); },
    level() { if (!c) return 0; if (!api.an) { api.an = c.createAnalyser(); api.an.fftSize = 8192; out.connect(api.an); } const d = new Float32Array(8192); api.an.getFloatTimeDomainData(d); return Math.sqrt(d.reduce((a, b) => a + b * b, 0) / d.length); } // 確認用
  };
  window.KeibaSound = api;
})();
