/* 端末どうしを直接つなぐ(WebRTC / PeerJS)。4桁の合言葉で部屋を探し、ホスト1人に参加者がつながる。
   回線の都合で直接つながらない人は、公開の中継サーバー(MQTT over WebSocket)を通してつなぐ。どちらの道でも、上の層からは同じに見える。
   中身の意味は知らず、届いたものを渡すだけ。検査は room.js の側で行う。 */
(function () {
  const PROTO = 12; // 通信の形か engine.js の計算を変えたら上げる。版が違う人どうしはつながせない
  const PREFIX = 'keiba-wani-v1-', JOIN = 20000, TRY = 17000, DIRECT = 4500, SEEK = 120000, FULL = 25000, SILENCE = 15000, GIVEUP = 180000;
  let lib = null;
  const load = () => window.Peer ? Promise.resolve() : (lib = lib || new Promise((ok, ng) => { const s = document.createElement('script'); s.src = 'lib/peerjs.min.js'; s.onload = ok; s.onerror = () => { lib = null; s.remove(); ng(); }; document.head.append(s); }));
  const opts = () => { const p = +new URLSearchParams(location.search).get('peerport'); return p && location.hostname === 'localhost' ? { host: 'localhost', port: p, path: '/', secure: false } : { config: { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }, { urls: ['turn:eu-0.turn.peerjs.com:3478', 'turn:us-0.turn.peerjs.com:3478'], username: 'peerjs', credential: 'peerjsp' }], sdpSemantics: 'unified-plan' } }; };
  const digits = () => String(crypto.getRandomValues(new Uint32Array(1))[0] % 10000).padStart(4, '0');
  const put = (c, m) => { if (!c || !c.open) return false; try { c.send(m); return true; } catch (e) { return false; } };

  /* ---- 中継。ロビーの合言葉ごとに宛先(topic)を分けて、JSONをそのまま流す ---- */
  const Q = new URLSearchParams(location.search), TOPIC = 'keiba-royale-wani/v1/', rid = () => [...crypto.getRandomValues(new Uint8Array(8))].map(x => x.toString(16).padStart(2, '0')).join('');
  const brokers = () => location.hostname === 'localhost' ? (Q.get('relayport') ? ['ws://localhost:' + +Q.get('relayport')] : []) : ['wss://mqtt.eclipseprojects.io/mqtt', 'wss://public:public@public.cloud.shiftr.io/', 'wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];
  const enc = new TextEncoder(), dec = new TextDecoder(), str = s => { const b = enc.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
  const packet = (type, body) => { const len = []; let n = body.length; do { let d = n % 128; n = n >> 7; if (n) d |= 128; len.push(d); } while (n); const o = new Uint8Array(1 + len.length + body.length); o[0] = type; o.set(len, 1); o.set(body, 1 + len.length); return o; };
  /* MQTT 3.1.1 の必要な所だけ(QoS 0)。切れたら onDown を1回呼ぶだけで、つなぎ直しは使う側がする */
  class Wire {
    constructor(url, topic, o) {
      this.url = url; this.o = o; this.ready = this.dead = false; this.seen = performance.now(); let buf = new Uint8Array(0), ws; const U = new URL(url), au = U.username ? [...str(U.username), ...str(U.password)] : []; U.username = U.password = ''; try { ws = this.ws = new WebSocket(U.href, 'mqtt'); } catch (e) { this.dead = true; setTimeout(() => o.onDown()); return; } ws.binaryType = 'arraybuffer';
      ws.onopen = () => this.raw(packet(0x10, [...str('MQTT'), 4, au.length ? 0xc2 : 2, 0, 60, ...str('kr' + rid()), ...au])); ws.onclose = ws.onerror = () => this.down();
      ws.onmessage = e => {
        if (typeof e.data === 'string') return; this.seen = performance.now(); const x = new Uint8Array(buf.length + e.data.byteLength); x.set(buf); x.set(new Uint8Array(e.data), buf.length); buf = x; if (buf.length > 2e6) return this.down();
        for (; ;) {
          let n = 0, i = 1, m = 1; for (; ;) { if (i >= buf.length) return; const d = buf[i++]; n += (d & 127) * m; m *= 128; if (!(d & 128)) break; if (i > 4) return this.down(); } if (buf.length < i + n) return;
          const t = buf[0], b = buf.subarray(i, i + n); buf = buf.slice(i + n); // subarray は元の入れ物を指したままなので、このあとも読める
          if (t === 0x20) { if (b[1]) return this.down(); this.raw(packet(0x82, [0, 1, ...str(topic), 0])); } else if (t === 0x90) { if (b[2] > 2) return this.down(); this.ready = true; o.onReady(); }
          else if (t >> 4 === 3) { const l = b[0] << 8 | b[1], k = 2 + l + (t & 6 ? 2 : 0); let m2 = null; try { m2 = JSON.parse(dec.decode(b.subarray(k))); } catch (e) { } if (m2 && typeof m2 === 'object') o.onMsg(m2); }
        }
      };
      this.beat = setInterval(() => { const q = performance.now() - this.seen; if (q > 45000 || !this.ready && q > 12000) this.down(); else if (this.ready && q > 15000) this.raw(new Uint8Array([0xc0, 0])); }, 5000);
    }
    raw(b) { if (this.ws.readyState !== 1) return false; try { this.ws.send(b); return true; } catch (e) { return false; } }
    pub(topic, m) { return this.ready && !this.dead && this.raw(packet(0x30, [...str(topic), ...enc.encode(JSON.stringify(m))])); }
    down() { if (this.dead) return; this.end(); this.o.onDown(); }
    end() { this.dead = true; this.ready = false; clearInterval(this.beat); try { this.ws.close(); } catch (e) { } }
  }
  /* 中継の上に作る1対1の線。PeerJS の接続と同じ使い方(on / send / close / open)にそろえる */
  class Pipe {
    constructor(i, post) { this.i = i; this.post = post; this.open = false; this.f = {}; }
    on(k, f) { (this.f[k] = this.f[k] || []).push(f); } emit(k, v) { for (const f of this.f[k] || []) f(v); }
    send(m) { if (!this.post({ i: this.i, m })) throw new Error('relay'); }
    close(quiet) { if (this.shut) return; this.shut = true; this.open = false; if (!quiet) this.post({ i: this.i, x: 1 }); this.emit('close'); }
  }

  class Base {
    constructor(o) { this.o = o; this.dead = false; this.beat = setInterval(() => { if (!this.dead) this.tick(); }, 1000); this.vis = () => this.wake(); this.hide = () => { this.cut?.(); this.peer?.destroy(); }; document.addEventListener('visibilitychange', this.vis); addEventListener('pagehide', this.hide); this.show = e => { if (e.persisted) location.reload(); }; addEventListener('pageshow', this.show); }
    status(s, d) { if (!this.dead) this.o.onStatus(s, d); }
    close(last) { if (this.dead) return; if (last) this.all(last); this.dead = true; clearInterval(this.beat); document.removeEventListener('visibilitychange', this.vis); removeEventListener('pagehide', this.hide); removeEventListener('pageshow', this.show); setTimeout(() => { this.cut?.(); this.peer?.destroy(); }, 300); } // 別れのあいさつが届くまで少し待つ
  }

  /* ホスト: onHello(cid, name) は断る理由を返す。onMsg(cid, m)、onGone(cid) */
  class Host extends Base {
    constructor(o) { super(o); this.code = o.code || digits(); this.keep = !!o.code; this.seats = new Map(); this.t0 = performance.now(); this.wires = new Map(); this.pipes = new Map(); load().then(() => this.open(), () => { if (!this.up2) this.noPeer = true; }); setTimeout(() => this.relay(), 7000); setTimeout(() => { if (this.noPeer && !this.up2) this.status('error', 'load'); }, 20000); }
    /* 中継でも待ち受ける。合言葉のサーバーにつながったあとか、つながらないまま7秒たったら始める */
    relay() { if (this.dead || this.on2) return; this.on2 = true; this.keep = true; for (const u of brokers()) this.dial(u, 0); }
    dial(u, n) {
      if (this.dead) return; const at = TOPIC + this.code, w = new Wire(u, at + '/h', {
        onReady: () => { n = 0; this.up2 = true; if (!this.listed) this.status('open', this.code); },
        onDown: () => { for (const [k, c] of this.pipes) if (c.w === w) { this.pipes.delete(k); c.close(true); } if (!this.dead && this.wires.get(u) === w) setTimeout(() => this.dial(u, n + 1), Math.min(15000, 1000 * 2 ** n)); },
        onMsg: f => {
          if (typeof f.i !== 'string' || !/^[0-9a-f]{16}$/.test(f.i)) return; const k = u + f.i; let c = this.pipes.get(k); if (f.x) { if (c) { this.pipes.delete(k); c.close(true); } return; }
          if (!c) { if (!f.m || f.m.t !== 'hello') return w.pub(at + '/g/' + f.i, { i: f.i, x: 1 }); if (this.pipes.size > 40) return; c = new Pipe(f.i, m => w.pub(at + '/g/' + f.i, m)); c.w = w; c.open = true; this.pipes.set(k, c); c.on('close', () => { if (this.pipes.get(k) === c) this.pipes.delete(k); }); this.guest(c); } // 知らない相手には「切れた」と返して、あいさつからやり直してもらう
          c.emit('data', f.m);
        }
      }); this.wires.set(u, w);
    }
    cut() { for (const c of [...this.pipes.values()]) c.close(); for (const w of this.wires.values()) w.end(); }
    open() {
      if (this.dead) return; const p = this.peer = new window.Peer(PREFIX + this.code, opts()); let up = false; this.fails = this.fails || 0;
      p.on('open', () => { up = this.listed = true; this.fails = 0; this.status('open', this.code); this.relay(); });
      p.on('connection', c => this.guest(c));
      p.on('error', e => {
        if (this.dead || p !== this.peer) return;
        if (e.type === 'unavailable-id' && !up) { p.destroy(); if (!this.keep) this.code = digits(); else if (performance.now() - this.t0 > 90000 && !this.up2) return this.status('error', 'server'); return setTimeout(() => this.open(), this.keep ? 3000 : 50); } // 再読み込み直後は、前の部屋が消えるのを待って同じ合言葉で開き直す
        if (['peer-unavailable', 'webrtc', 'negotiation-failed'].includes(e.type)) return; if (e.type === 'browser-incompatible') return this.status('error', 'browser');
        if (!up) { p.destroy(); if (this.fails++ > 3 && !this.up2) return this.status('error', 'server'); setTimeout(() => this.open(), 2000); }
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
          const old = this.seats.get(m.cid); if (old && old.open && old.k && old.k === m.k) return c.close(); c.k = m.k; cid = m.cid; this.seats.set(cid, c); if (old) { put(old, { t: 'no', why: 'moved' }); setTimeout(() => old.close(), 500); } return this.o.onMsg(cid, { t: 'again' });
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
      if (now - (this.at || now) > 2000) for (const w of [...this.wires.values()]) w.down();
      if (now - (this.at || now) > 2000 && this.peer?.open && !this.peer.disconnected) this.peer.disconnect();
    }
  }

  /* 参加者: 切れたら3分間は自動でつなぎ直す。最初の入室も、部屋を作った人が別のアプリを見ていると失敗するので、2分間は探し続ける */
  class Guest extends Base {
    constructor(o) { super(o); this.t0 = performance.now(); this.was = !!o.again; this.status(this.was ? 'retry' : 'joining'); load().then(() => this.open(), () => brokers().length ? this.open() : this.fail('load')); }
    /* まず直接つなぎ、4.5秒たってもだめなら中継でも同時に試す。先に返事が来た道を使い、次からはその道で始める */
    open() {
      if (this.dead) return; clearTimeout(this.timer); this.cut(); this.peer?.destroy(); this.peer = null; this.up = false; this.why = ''; this.k = rid(); this.cands = new Set(); this.left = 1; this.rel = false;
      this.timer = setTimeout(() => this.lost(this.why || 'timeout'), TRY); if (this.via === 'relay' || Q.get('relay') === '1') { this.relay(); this.left--; } else { this.direct(); if (brokers().length) this.slow = setTimeout(() => this.relay(), DIRECT); }
    }
    direct() {
      if (!window.Peer) return this.miss('load'); const p = this.peer = new window.Peer(opts()), ok = () => !this.dead && p === this.peer; let out = false; const miss = y => { if (ok() && !out) { out = true; this.miss(y); } };
      p.on('open', () => { if (ok()) this.add(p.connect(PREFIX + this.o.code, { reliable: true, serialization: 'json' }), 'direct', () => miss('nat')); });
      p.on('error', e => { if (!this.up) miss({ 'peer-unavailable': 'noroom', 'browser-incompatible': 'browser', webrtc: 'nat', 'negotiation-failed': 'nat' }[e.type] || 'server'); });
    }
    relay() {
      if (this.dead || this.rel || this.up) return; this.rel = true; clearTimeout(this.slow); const at = TOPIC + this.o.code; this.wires = brokers().map(u => {
        this.left++; const i = rid(); let out = false; const miss = () => { if (!out) { out = true; this.miss('server'); } }, c = new Pipe(i, m => w.pub(at + '/h', m)), w = new Wire(u, at + '/g/' + i, { onReady: () => { c.open = true; c.emit('open'); }, onDown: () => { c.close(true); miss(); }, onMsg: f => { if (f.i !== i) return; if (f.x) return c.close(true); c.emit('data', f.m); } }); c.w = w; this.add(c, 'relay', miss); return w;
      });
    }
    miss(y) { if (this.dead || this.up || this.busy || !this.cands) return; if (y !== 'server' || !this.why) this.why = y; this.left--; if (!this.rel && brokers().length) return this.relay(); if (this.left <= 0) this.lost(this.why); } // どの道もだめだったときだけ、やり直す
    add(c, via, miss) {
      const set = this.cands; set.add(c); const mine = f => a => { if (!this.dead && this.cands === set && (!this.conn || this.conn === c)) f(a); }, gone = mine(() => { set.delete(c); if (this.conn === c) this.lost('nat'); else miss(); });
      c.on('open', mine(() => this.hi(c))); c.on('close', gone); c.on('error', gone);
      c.on('data', mine(m => { if (!this.conn) { this.conn = c; this.via = via; clearTimeout(this.slow); for (const x of [...set]) if (x !== c) { set.delete(x); x.close(); } for (const w of this.wires || []) if (w !== c.w) w.end(); } this.recv(m); }));
    }
    cut() { clearTimeout(this.slow); const a = [...(this.cands || [])]; this.cands = null; this.conn = null; for (const c of a) c.close(); for (const w of this.wires || []) w.end(); this.wires = []; }
    hi(c) { put(c, { t: 'hello', v: PROTO, cid: this.o.cid, name: this.o.name, ch: this.o.ch, k: this.k }); }
    recv(m) {
      if (!m || typeof m !== 'object') return; this.seen = performance.now(); if (m.t === 'q') return; if (m.t === 'no') return !this.was && m.why === 'full' && performance.now() - this.t0 < FULL ? this.again('full', 3000) : this.fail(m.why); if (m.t === 'end') return this.fail('end');
      if (!this.up) { this.up = this.was = true; this.t0 = 0; clearTimeout(this.timer); this.status('open'); this.o.onUp(); } this.o.onMsg(m);
    }
    lost(why) {
      if (this.dead || this.busy) return; clearTimeout(this.timer); this.up = false; this.cut(); if (!this.was) return why !== 'browser' && performance.now() - this.t0 < SEEK ? this.again(why, 2500) : this.fail(why);
      this.t0 = this.t0 || performance.now(); if (performance.now() - this.t0 > GIVEUP) return this.fail('lost'); this.status('retry'); this.busy = true; setTimeout(() => { this.busy = false; this.open(); }, 1500);
    }
    again(why, ms) { clearTimeout(this.timer); this.busy = true; this.up = false; this.cut(); this.status('wait', why); setTimeout(() => { this.busy = false; this.open(); }, ms); }
    fail(why) { if (this.dead) return; this.status('error', why); this.close(); }
    send(m) { return this.up && put(this.conn, m); }
    all(m) { this.send(m); }
    tick() { if (!this.up) { for (const c of this.cands || []) if (c.open) this.hi(c); return; } if (!this.conn?.open) return; put(this.conn, { t: 'p' }); if (document.visibilityState === 'visible' && performance.now() - this.seen > SILENCE) this.lost('timeout'); }
    wake() { if (document.visibilityState === 'visible' && !this.was) { const d = performance.now() - (this.at2 || performance.now()); this.t0 += d; } if (document.visibilityState !== 'visible') this.at2 = performance.now(); if (document.visibilityState === 'visible' && this.up) this.seen = Math.max(this.seen, performance.now() - SILENCE + 5000); }
  }
  window.KeibaNet = { Host, Guest, PROTO, Wire, brokers, opts, load };
})();
