/* 端末どうしを直接つなぐ(WebRTC / PeerJS)。4桁の合言葉で部屋を探し、ホスト1人に参加者がつながる。
   中身の意味は知らず、届いたものを渡すだけ。検査は room.js の側で行う。 */
(function () {
  const PROTO = 12; // 通信の形か engine.js の計算を変えたら上げる。版が違う人どうしはつながせない
  const PREFIX = 'keiba-wani-v1-', JOIN = 20000, TRY = 14000, SEEK = 120000, FULL = 25000, SILENCE = 15000, GIVEUP = 180000;
  let lib = null;
  const load = () => window.Peer ? Promise.resolve() : (lib = lib || new Promise((ok, ng) => { const s = document.createElement('script'); s.src = 'lib/peerjs.min.js'; s.onload = ok; s.onerror = () => { lib = null; s.remove(); ng(); }; document.head.append(s); }));
  const opts = () => { const p = +new URLSearchParams(location.search).get('peerport'); return p && location.hostname === 'localhost' ? { host: 'localhost', port: p, path: '/', secure: false } : { config: { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }, { urls: ['turn:eu-0.turn.peerjs.com:3478', 'turn:us-0.turn.peerjs.com:3478'], username: 'peerjs', credential: 'peerjsp' }], sdpSemantics: 'unified-plan' } }; };
  const digits = () => String(crypto.getRandomValues(new Uint32Array(1))[0] % 10000).padStart(4, '0');
  const put = (c, m) => { if (!c || !c.open) return false; try { c.send(m); return true; } catch (e) { return false; } };

  class Base {
    constructor(o) { this.o = o; this.dead = false; this.beat = setInterval(() => { if (!this.dead) this.tick(); }, 1000); this.vis = () => this.wake(); this.hide = () => { this.peer?.destroy(); }; document.addEventListener('visibilitychange', this.vis); addEventListener('pagehide', this.hide); this.show = e => { if (e.persisted) location.reload(); }; addEventListener('pageshow', this.show); }
    status(s, d) { if (!this.dead) this.o.onStatus(s, d); }
    close(last) { if (this.dead) return; if (last) this.all(last); this.dead = true; clearInterval(this.beat); document.removeEventListener('visibilitychange', this.vis); removeEventListener('pagehide', this.hide); removeEventListener('pageshow', this.show); const p = this.peer; setTimeout(() => p?.destroy(), 300); } // 別れのあいさつが届くまで少し待つ
  }

  /* ホスト: onHello(cid, name) は断る理由を返す。onMsg(cid, m)、onGone(cid) */
  class Host extends Base {
    constructor(o) { super(o); this.code = o.code || digits(); this.keep = !!o.code; this.seats = new Map(); this.t0 = performance.now(); load().then(() => this.open(), () => this.status('error', 'load')); }
    open() {
      if (this.dead) return; const p = this.peer = new window.Peer(PREFIX + this.code, opts()); let up = false; this.fails = this.fails || 0;
      p.on('open', () => { up = this.listed = true; this.fails = 0; this.status('open', this.code); });
      p.on('connection', c => this.guest(c));
      p.on('error', e => {
        if (this.dead || p !== this.peer) return;
        if (e.type === 'unavailable-id' && !up) { p.destroy(); if (!this.keep) this.code = digits(); else if (performance.now() - this.t0 > 90000) return this.status('error', 'server'); return setTimeout(() => this.open(), this.keep ? 3000 : 50); } // 再読み込み直後は、前の部屋が消えるのを待って同じ合言葉で開き直す
        if (['peer-unavailable', 'webrtc', 'negotiation-failed'].includes(e.type)) return; if (e.type === 'browser-incompatible') return this.status('error', 'browser');
        if (!up) { p.destroy(); if (this.fails++ > 3) return this.status('error', 'server'); setTimeout(() => this.open(), 2000); }
      });
      p.on('disconnected', () => { if (!this.dead && up && p === this.peer) setTimeout(() => { if (!this.dead && !p.destroyed && p.disconnected) try { p.reconnect(); } catch (e) { } }, Math.min(8000, 1000 * 2 ** Math.min(3, this.fails++))); }); // 部屋を探せる状態に戻す
    }
    guest(c) {
      let cid = ''; c.seen = performance.now(); setTimeout(() => { if (!cid) c.close(); }, JOIN);
      const gone = () => { if (cid && this.seats.get(cid) === c) { this.seats.delete(cid); if (!this.dead) this.o.onGone(cid); } };
      c.on('close', gone); c.on('error', gone);
      c.on('data', m => {
        if (this.dead || !m || typeof m !== 'object') return; c.seen = performance.now();
        if (m.t === 'p') return put(c, { t: 'q' });
        if (m.t === 'hello') {
          if (cid) return this.o.onMsg(cid, { t: 'again' }); const no = m.v !== PROTO ? 'version' : this.o.onHello(m.cid, m.name, m.ch); if (no) { put(c, { t: 'no', why: no }); return setTimeout(() => c.close(), 500); }
          const old = this.seats.get(m.cid); cid = m.cid; this.seats.set(cid, c); if (old) old.close(); return this.o.onMsg(cid, { t: 'again' });
        }
        if (cid) { if (m.t === 'bye') { this.seats.delete(cid); setTimeout(() => c.close(), 200); } this.o.onMsg(cid, m); }
      });
    }
    to(cid, m) { return put(this.seats.get(cid), m); }
    all(m) { for (const c of this.seats.values()) put(c, m); }
    tick() {
      if (document.visibilityState !== 'visible') return; const p = this.peer, now = performance.now(); if (p && p.disconnected && !p.destroyed && this.listed) { this.lone = this.lone || now; if (now - this.lone > 10000) { this.lone = now; try { p.reconnect(); } catch (e) { } } } else this.lone = 0; // 合言葉で探せない状態が続いたら、もう一度登録する
      for (const [cid, c] of this.seats) if (performance.now() - c.seen > SILENCE) { this.seats.delete(cid); c.close(); this.o.onGone(cid); }
    }
    wake() { // iPhoneは裏に回ると回線を凍らせる。戻ったら探せる状態に開き直し、相手には返事をする時間をあげる
      if (document.visibilityState !== 'visible') { this.at = performance.now(); return; } const now = performance.now(); for (const c of this.seats.values()) c.seen = Math.max(c.seen, now - SILENCE + 6000);
      if (now - (this.at || now) > 2000 && this.peer?.open && !this.peer.disconnected) this.peer.disconnect();
    }
  }

  /* 参加者: 切れたら3分間は自動でつなぎ直す。最初の入室も、部屋を作った人が別のアプリを見ていると失敗するので、2分間は探し続ける */
  class Guest extends Base {
    constructor(o) { super(o); this.t0 = performance.now(); this.was = !!o.again; this.status(this.was ? 'retry' : 'joining'); load().then(() => this.open(), () => this.fail('load')); }
    open() {
      if (this.dead) return; clearTimeout(this.timer); this.peer?.destroy(); this.up = false; const p = this.peer = new window.Peer(opts()); this.timer = setTimeout(() => this.lost('timeout'), this.was ? 9000 : TRY);
      p.on('open', () => {
        if (this.dead || p !== this.peer) return; const c = this.conn = p.connect(PREFIX + this.o.code, { reliable: true, serialization: 'json' }), mine = f => (...a) => { if (!this.dead && this.conn === c) f(...a); };
        c.on('open', mine(() => { this.seen = performance.now(); this.hi(); })); c.on('data', mine(m => this.recv(m))); c.on('close', mine(() => this.lost('nat'))); c.on('error', mine(() => this.lost('nat')));
      });
      p.on('error', e => { if (this.dead || p !== this.peer || this.up) return; this.lost({ 'peer-unavailable': 'noroom', 'browser-incompatible': 'browser', webrtc: 'nat', 'negotiation-failed': 'nat' }[e.type] || 'server'); });
    }
    hi() { put(this.conn, { t: 'hello', v: PROTO, cid: this.o.cid, name: this.o.name, ch: this.o.ch }); }
    recv(m) {
      if (!m || typeof m !== 'object') return; this.seen = performance.now(); if (m.t === 'q') return; if (m.t === 'no') return !this.was && m.why === 'full' && performance.now() - this.t0 < FULL ? this.again('full', 3000) : this.fail(m.why); if (m.t === 'end') return this.fail('end');
      if (!this.up) { this.up = this.was = true; this.t0 = 0; clearTimeout(this.timer); this.status('open'); this.o.onUp(); } this.o.onMsg(m);
    }
    lost(why) {
      if (this.dead || this.busy) return; clearTimeout(this.timer); this.conn = null; this.up = false; if (!this.was) return why !== 'browser' && performance.now() - this.t0 < SEEK ? this.again(why, 2500) : this.fail(why);
      this.t0 = this.t0 || performance.now(); if (performance.now() - this.t0 > GIVEUP) return this.fail('lost'); this.status('retry'); this.busy = true; setTimeout(() => { this.busy = false; this.open(); }, 1500);
    }
    again(why, ms) { clearTimeout(this.timer); this.busy = true; this.conn = null; this.up = false; this.status('wait', why); setTimeout(() => { this.busy = false; this.open(); }, ms); }
    fail(why) { if (this.dead) return; this.status('error', why); this.close(); }
    send(m) { return this.up && put(this.conn, m); }
    all(m) { this.send(m); }
    tick() { if (!this.conn?.open) return; if (!this.up) return this.hi(); put(this.conn, { t: 'p' }); if (document.visibilityState === 'visible' && performance.now() - this.seen > SILENCE) this.lost('timeout'); }
    wake() { if (document.visibilityState === 'visible' && !this.was) { const d = performance.now() - (this.at2 || performance.now()); this.t0 += d; } if (document.visibilityState !== 'visible') this.at2 = performance.now(); if (document.visibilityState === 'visible' && this.up) this.seen = Math.max(this.seen, performance.now() - SILENCE + 5000); }
  }
  window.KeibaNet = { Host, Guest, PROTO };
})();
