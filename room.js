/* みんなで遊ぶときの部屋。ホストの端末だけが持つ「正しい状態」で、画面にも通信にも触れない。
   ほかの人から届いた内容は信用せず、ここで必ず検査する。 */
(function (root) {
  const K = typeof module !== 'undefined' ? require('./engine.js') : root.Keiba;
  const SEATS = 4, GRACE = 30000, RACES = [3, 5, 8, 12], LIM = [30, 999], cleanCh = c => Number.isInteger(c) && c >= 0 && c <= 4 ? c : 0, cleanLim = v => Number.isFinite(v) ? Math.min(LIM[1], Math.max(LIM[0], Math.round(v))) : 180;
  const cleanName = s => (typeof s === 'string' ? s : '').normalize('NFKC').replace(/[<>&"'`\\\p{C}]/gu, '').trim().slice(0, 8) || 'プレイヤー';
  const id = () => Math.random().toString(36).slice(2, 10);

  class Room {
    constructor(saved) { this.g = saved || { v: 1, gid: id(), phase: 'room', n: 5, fill: true, limit: 180, until: 0, seed: 0, idx: 0, seats: [] }; }
    get key() { return this.g.gid + ':' + this.g.idx; }
    seat(cid) { return this.g.seats.find(s => s.cid === cid && !s.kind); }
    humans() { return this.g.seats.filter(s => !s.kind); }

    /* 入室。戻り値は断る理由(なければ '') */
    hello(cid, name, ch) {
      if (typeof cid !== 'string' || !/^[\w-]{6,40}$/.test(cid)) return 'bad';
      const s = this.seat(cid); if (s) { s.on = true; s.left = false; s.off = 0; return ''; }
      if (this.g.phase !== 'room') return 'playing'; if (this.humans().length >= SEATS) { const z = this.g.seats.filter(x => !x.on && !x.kind).sort((a, b) => a.off - b.off)[0]; if (!z) return 'full'; this.g.seats = this.g.seats.filter(x => x !== z); } // 接続が切れた人の席は、新しく来た人にゆずる
      let nm = cleanName(name); for (let k = 2; this.g.seats.some(x => x.name === nm); k++) nm = cleanName(name).slice(0, 7) + k;
      this.g.seats.push({ cid, name: nm, ch: cleanCh(ch), kind: '', bal: 0, start: 0, ready: false, on: true, left: false, off: 0, bets: [] }); return '';
    }
    offline(cid, now) { const s = this.seat(cid); if (s && s.on) { s.on = false; s.off = now; } }
    leave(cid) { const s = this.seat(cid); if (!s) return; if (this.g.phase === 'room') this.g.seats = this.g.seats.filter(x => x !== s); else { s.on = false; s.left = true; } this.check(); }
    setup(n, fill, limit, ult) { if (this.g.phase !== 'room') return; if (limit !== undefined) this.g.limit = cleanLim(limit); if (RACES.includes(n)) this.g.n = n; this.g.fill = !!fill; if (ult !== undefined) this.g.ult = !!ult; }

    start(seed) {
      const g = this.g; if (g.phase !== 'room') return false; g.seats = g.seats.filter(s => s.on); if (g.seats.length < 2) return false;
      if (g.fill) for (const c of K.CPUS) if (g.seats.length < SEATS) g.seats.push({ cid: '', name: c.name, kind: c.kind, ch: 5, on: true });
      g.gid = id(); g.seed = seed; g.idx = 0; const m = g.n * 10000; g.seats.forEach(s => { s.bal = m; }); this._deal(); return true;
    }
    _deal() { const g = this.g; g.phase = 'bet'; g.until = Date.now() + cleanLim(g.limit) * 1000; g.seats.forEach(s => { s.start = s.bal; s.bets = []; s.left = !!s.left; s.ready = !!s.kind || s.start < 100; }); } // 所持金が尽きた人は観戦なので待たない
    bets(cid, key, list) { const s = this.seat(cid); if (!s || this.g.phase !== 'bet' || key !== this.key) return false; const b = K.cleanBets(list, s.start); if (!b) return false; s.bets = b; return true; }
    ready(cid, key, phase, v) { const s = this.seat(cid); if (!s || phase !== this.g.phase || key !== this.key) return; s.ready = !!v || (phase === 'bet' && s.start < 100); this.check(); }
    /* 全員そろったら次へ。切れて30秒たった人と、抜けた人は待たない */
    check(now = Date.now(), force) {
      const g = this.g; if (g.phase === 'room') { const n = g.seats.length; g.seats = g.seats.filter(s => s.on || now - s.off < GRACE); return g.seats.length !== n; }
      if (g.phase === 'bet' && now >= g.until) force = true; // 投票の時間切れ。買ってある分だけでレースを始める
      if (g.phase === 'race' && !g.lock) { const h = this.humans(); if (!force && !h.every(s => s.lk || s.left || (!s.on && now - s.off > GRACE)) && now - g.at < 240000) return false; this.settle(); return true; }
      const h = this.humans(); if (!force && !h.every(s => s.ready || s.left || (!s.on && now - s.off > GRACE))) return false; if (!h.some(s => s.on)) return false;
      if (g.phase === 'bet') {
        const race = K.makeRace(g.seed, g.idx + 1);
        g.seats.forEach((s, i) => { if (s.kind) s.bets = s.start >= 100 ? K.cpuBets(race, s.kind, s.start, g.n - g.idx, i) : []; s.ready = !!s.kind; s.lk = false; }); g.phase = 'race'; g.bans = []; g.pens = []; g.angry = 0; g.lock = false; g.at = now; if (!g.ult) this.settle(); return true;
      }
      if (g.idx + 1 >= g.n) return false; g.idx++; g.seats.forEach(s => { s.bal = s.next; }); this._deal(); return true;
    }
    /* アルティメットモード: できる回数は engine.js の MAXACT。全員がもう何もできなくなったら締め切って、そこで初めて精算する */
    ban(cid, key, e) { const g = this.g, w = g.seats.findIndex(s => s.cid === cid && !s.kind); if (w < 0 || !g.ult || g.phase !== 'race' || g.lock || key !== this.key) return false; const b = K.cleanBan({ ...e, w }); if (!b || g.bans.some(x => K.sameAct(x, b)) || g.bans.filter(x => x.w === w && K.kindOf(x) === K.kindOf(b)).length >= K.MAXACT[K.kindOf(b)] || b.rip !== undefined && b.rip >= g.seats[w].bets.length) return false; g.bans.push(b); this._rage(); return true; }
    /* ペンギンは記録に残さず、届けてよいものだけ返す。席はホストが決める。短い間に投げすぎた分は捨てる */
    pen(cid, key, e, now = Date.now()) { const g = this.g, w = g.seats.findIndex(s => s.cid === cid && !s.kind); if (w < 0 || !g.ult || g.phase !== 'race' || key !== this.key) return null; const t = this.pt || (this.pt = {}); if (now - (t[w] || 0) < 150) return null; const p = K.cleanPen({ ...e, w }); if (!p) return null; t[w] = now; if (!g.lock && (g.pens = g.pens || []).length < 800) { g.pens.push(p); this._rage(); } return p; }
    /* 踏まれたペンギンが30羽になったら、その時刻を決めて締め切る。中止かどうかはホストだけが決め、いちど決めたら変えない */
    _rage() {
      const g = this.g, P = g.pens || [], sig = this.key + '|' + g.bans.length; if (g.lock || P.length < K.ULT.PEN) return;
      if (!this.hc || this.hc.sig !== sig) { const race = K.makeRace(g.seed, g.idx + 1); this.hc = { sig, race, res: this._res(race), hits: [] }; }
      const c = this.hc; while (c.hits.length < P.length) c.hits.push(K.penHit(c.race, c.res, P[c.hits.length])); const t = K.penRage(c.hits); if (t) { g.angry = t; this.settle(); }
    }
    _res(race) { const g = this.g, b = K.runRace(race); return g.ult ? K.ultimate(race, b, g.bans, g.seats.flatMap((s, i) => s.kind ? [i] : [])) : b; }
    lk(cid, key) { const s = this.seat(cid); if (!s || this.g.phase !== 'race' || key !== this.key) return; s.lk = true; this.check(); }
    settle() { const g = this.g, race = K.makeRace(g.seed, g.idx + 1), res = this._res(race); g.seats.forEach((s, i) => { const z = K.settle(s.bets, res, g.ult ? K.torn(g.bans, i) : []); s.next = s.start - z.stake + (g.angry ? 0 : z.back); }); // 中止のときは、馬券代も戻らない
      g.lock = true; }
    reopen() { const g = this.g; if (g.phase !== 'race' || g.idx + 1 < g.n) return; g.phase = 'room'; g.seats = this.humans().filter(s => s.on && !s.left); g.seats.forEach(s => { s.ready = false; }); }

    /* その人に見せる状態。ほかの人の馬券は、レースが始まるまで送らない */
    view(cid) {
      const g = this.g, open = g.phase === 'race';
      return { t: 'st', phase: g.phase, gid: g.gid, idx: g.idx, n: g.n, fill: g.fill, limit: cleanLim(g.limit), ult: !!g.ult, lock: !!g.lock, angry: open && g.angry || 0, bans: open ? g.bans || [] : [], remain: g.phase === 'bet' ? Math.max(0, g.until - Date.now()) : 0, seed: g.phase === 'room' ? 0 : g.seed, you: g.seats.findIndex(s => s.cid === cid && !s.kind), seats: g.seats.map(s => ({ name: s.name, ch: s.ch, kind: s.kind, start: s.start || 0, ready: !!s.ready, on: s.on, left: !!s.left, ...(open ? { bets: s.bets } : {}) })) };
    }
  }

  /* 受け取った状態の検査(参加者側)。おかしければ null */
  function cleanView(m) {
    if (!m || !['room', 'bet', 'race'].includes(m.phase) || !/^\w{1,20}$/.test(m.gid) || !RACES.includes(m.n) || !Number.isInteger(m.idx) || m.idx < 0 || m.idx >= m.n || !Number.isInteger(m.seed) || !Array.isArray(m.seats) || m.seats.length > SEATS || !m.seats[m.you] || m.seats[m.you].kind) return null;
    const seats = []; for (const s of m.seats) {
      const kind = K.CPUS.some(c => c.kind === s.kind) ? s.kind : '', start = Number.isInteger(s.start) && s.start >= 0 && s.start <= 1e12 ? s.start : -1; if (start < 0) return null;
      const bets = m.phase === 'race' ? K.cleanBets(s.bets, start) : []; if (!bets) return null; seats.push({ name: cleanName(s.name), ch: kind ? 5 : cleanCh(s.ch), kind, start, ready: !!s.ready, on: !!s.on, left: !!s.left, bets });
    }
    const bans = (Array.isArray(m.bans) ? m.bans.slice(0, SEATS * 6) : []).map(K.cleanBan); if (bans.some(b => !b)) return null;
    return { ult: !!m.ult, lock: !!m.lock, angry: m.ult && Number.isFinite(m.angry) && m.angry > 0 && m.angry < 400 ? m.angry : 0, bans, phase: m.phase, gid: m.gid, idx: m.idx, n: m.n, fill: !!m.fill, limit: cleanLim(m.limit), remain: Number.isFinite(m.remain) ? Math.min(LIM[1] * 1000, Math.max(0, m.remain)) : 0, seed: m.seed, you: m.you, seats };
  }
  const api = { LIM, cleanLim, Room, cleanView, cleanName, id, RACES, SEATS };
  if (typeof module !== 'undefined') module.exports = api; else root.KeibaRoom = api;
})(this);
