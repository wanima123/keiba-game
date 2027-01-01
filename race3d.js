/* 3Dのレース映像。計算は engine.js、ここは描画とカメラだけ。 */
(function () {
  const K = window.Keiba, T3 = window.THREE;
  const WAKU = ['#ffffff', '#1c1c1e', '#e0242b', '#1f5fd0', '#f6d21c', '#1d9a4a', '#f28a1b', '#f58fb4'];
  const INK = ['#111', '#fff', '#fff', '#fff', '#111', '#fff', '#111', '#111'];
  const COAT = [['#9a4f22', '#c98a4b'], ['#5d3019', '#1b120d'], ['#3a2017', '#120c0a'], ['#c9c9c6', '#8f9092'], ['#211d1e', '#0c0b0c'], ['#7c3e1d', '#1c110b']];
  const { W, GW } = K.ULT, SKY = {
    day: { top: '#2f86d6', low: '#cfe9f7', sun: 2.5, amb: 1.5, sunc: '#fff4dc', grass: 1 },
    dusk: { top: '#4a5fa8', low: '#ffb27a', sun: 2.3, amb: 1.25, sunc: '#ffc08a', grass: .95 },
    night: { top: '#0b1734', low: '#2c4a78', sun: 2.1, amb: 1.2, sunc: '#e6efff', grass: .8 }
  };
  const lerp = (a, b, t) => a + (b - a) * t, V = (x, y, z) => new T3.Vector3(x, y, z);

  function merge(parts) { // [geometry, color, position, rotation, scale] を頂点色つきの1つにまとめる
    const P = [], Nn = [], C = [], m = new T3.Matrix4(), q = new T3.Quaternion(), col = new T3.Color();
    for (const [g0, c, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]] of parts) {
      const g = g0.index ? g0.toNonIndexed() : g0.clone();
      m.compose(V(...p), q.setFromEuler(new T3.Euler(...r)), V(...s)); g.applyMatrix4(m); col.set(c);
      const a = g.attributes.position.array, n = g.attributes.normal.array;
      for (let i = 0; i < a.length; i++) { P.push(a[i]); Nn.push(n[i]); }
      for (let i = 0; i < a.length / 3; i++) C.push(col.r, col.g, col.b);
    }
    const g = new T3.BufferGeometry();
    g.setAttribute('position', new T3.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T3.Float32BufferAttribute(Nn, 3)); g.setAttribute('color', new T3.Float32BufferAttribute(C, 3));
    return g;
  }
  function tex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new T3.CanvasTexture(c); t.colorSpace = T3.SRGBColorSpace; t.anisotropy = 4; return t; }

  class Race3D {
    constructor() {
      this.r = new T3.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
      this.r.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
      this.el = this.r.domElement; this.el.className = 'gl';
      this.cam = new T3.PerspectiveCamera(45, 1, .3, 1500);
      this.mat = new T3.MeshLambertMaterial({ vertexColors: true });
      this.preset = 'tv'; this.resetView(); this.focus = -1; this.bindTouch();
      this.loop = this.loop.bind(this);
      this.ro = new ResizeObserver(() => this.size());
    }
    mount(host) { host.prepend(this.el); this.ro.disconnect(); this.ro.observe(host); this.host = host; this.size(); }
    size() {
      const h = this.host; if (!h || !h.clientWidth || !h.clientHeight) return;
      this.r.setSize(h.clientWidth, h.clientHeight, false); this.cam.aspect = h.clientWidth / h.clientHeight; this.cam.updateProjectionMatrix();
      if (!this.on && this.scene) this.r.render(this.scene, this.cam);
    }
    resetView() { this.dy = 0; this.dp = 0; this.zoom = 1; }
    setPreset(p) { this.preset = p; this.resetView(); }

    /* ---- コース座標: s=1周の中での位置, lat=内ラチからの距離 ---- */
    at(s, lat) {
      const { L, R, dir } = this.v, A = Math.PI * R; s = ((s % this.lap) + this.lap) % this.lap; const r = R + lat; let x, z, hx, hz;
      if (s < L) { x = -L / 2 + s; z = r; hx = 1; hz = 0; }
      else if (s < L + A) { const f = (s - L) / R; x = L / 2 + r * Math.sin(f); z = r * Math.cos(f); hx = Math.cos(f); hz = -Math.sin(f); }
      else if (s < 2 * L + A) { x = L / 2 - (s - L - A); z = -r; hx = -1; hz = 0; }
      else { const f = (s - 2 * L - A) / R; x = -L / 2 - r * Math.sin(f); z = -r * Math.cos(f); hx = -Math.cos(f); hz = Math.sin(f); }
      return { x: x * dir, z, hx: hx * dir, hz, ox: -hz * dir, oz: hx }; // o = 外向き
    }
    ribbon(a, b, y, color, n = 260) {
      const P = [], C = [], c = new T3.Color(), up = [];
      for (let i = 0; i < n; i++) {
        const s0 = this.lap * i / n, s1 = this.lap * (i + 1) / n, p = [this.at(s0, a), this.at(s0, b), this.at(s1, a), this.at(s1, b)];
        c.set(typeof color === 'function' ? color(i, s0) : color);
        for (const k of this.v.dir > 0 ? [0, 1, 2, 2, 1, 3] : [0, 2, 1, 2, 3, 1]) { P.push(p[k].x, y, p[k].z); C.push(c.r, c.g, c.b); up.push(0, 1, 0); }
      }
      const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.Float32BufferAttribute(P, 3)); g.setAttribute('color', new T3.Float32BufferAttribute(C, 3)); g.setAttribute('normal', new T3.Float32BufferAttribute(up, 3));
      return new T3.Mesh(g, this.flat);
    }
    inst(g, list, color) { // list: [x,y,z,sx,sy,sz,ry,color]
      const m = new T3.InstancedMesh(g, new T3.MeshLambertMaterial({ color: color || '#fff' }), list.length), o = new T3.Object3D(), c = new T3.Color();
      list.forEach((a, i) => { o.position.set(a[0], a[1], a[2]); o.scale.set(a[3], a[4], a[5]); o.rotation.set(0, a[6] || 0, 0); o.updateMatrix(); m.setMatrixAt(i, o.matrix); if (a[7]) m.setColorAt(i, c.set(a[7])); });
      m.frustumCulled = false; this.scene.add(m); return m;
    }

    /* ---- パドック: 係の人に引かれて12頭が周回する。調子が、歩き方と首の高さに出る ---- */
    paddock(race) {
      this.stop(); this.dispose(); this.demo = false; this.pause = false; this.onFocus = null; this.focus = -1; const sc = this.scene = new T3.Scene(), sk = SKY[race.sky], rnd = K.rng(race.seed + race.no * 7), P = this.pad = { race, u: 0, t: 0, i: 0, A: 14, B: 9.5 };
      sc.background = new T3.Color(sk.low); sc.fog = new T3.Fog(sk.low, 40, 120); sc.add(new T3.HemisphereLight('#eef6ff', '#6d7f58', sk.amb + .25)); const sun = new T3.DirectionalLight(sk.sunc, sk.sun); sun.position.set(-8, 16, 12); sc.add(sun);
      const flat = (g, c, y) => { const m = new T3.Mesh(g, new T3.MeshLambertMaterial({ color: c })); m.rotation.x = -Math.PI / 2; m.position.y = y; sc.add(m); return m; }, oval = (r, c, y) => flat(new T3.CircleGeometry(1, 56), c, y).scale.set(P.A + r, P.B + r, 1);
      flat(new T3.PlaneGeometry(260, 260), '#a9b0a4', -.06); oval(3.2, '#5fae49', -.04); oval(1.5, '#b9725a', -.02); oval(-1.5, '#62b248', 0);
      const at = (a, r) => [Math.cos(a) * (P.A + r), Math.sin(a) * (P.B + r)], pts = []; for (let k = 0; k <= 60; k++) { const [x, z] = at(k / 60 * Math.PI * 2, 2.3); pts.push(V(x, 1.05, z)); }
      sc.add(new T3.Mesh(new T3.TubeGeometry(new T3.CatmullRomCurve3(pts, true), 120, .05, 5, true), new T3.MeshLambertMaterial({ color: '#fff' }))); this.inst(new T3.BoxGeometry(1, 1, 1), pts.map(p => [p.x, .5, p.z, .07, 1.05, .07]));
      const pal = ['#e85d5d', '#f4f1e6', '#3d6fb8', '#f2c230', '#363b45', '#8bc1d9', '#ef8f4e', '#7a5a9a'], cr = [], hd = []; for (let k = 0; k < 320; k++) { const row = k % 3, [x, z] = at(rnd() * Math.PI * 2, 4 + row * 1.1 + rnd() * .4), y = .72 + row * .34 + rnd() * .1; cr.push([x, y, z, .56, .86, .46, 0, rnd.pick(pal)]); hd.push([x, y + .76, z, .15, .17, .15, 0, rnd.pick(['#e9b78e', '#d9a176', '#3a2a20'])]); }
      this.inst(new T3.CapsuleGeometry(.45, .7, 3, 8), cr); this.inst(new T3.SphereGeometry(1, 9, 7), hd);
      const tr = [], tk = []; for (let k = 0; k < 26; k++) { const [x, z] = at(k / 26 * Math.PI * 2, 13 + rnd() * 7), s = 1 + rnd() * .7; tk.push([x, 1.6 * s, z, .3, 3.2 * s, .3]); tr.push([x, 4.4 * s, z, 2.4 * s, 2.7 * s, 2.4 * s, 0, rnd.pick(['#2f6f35', '#3c8240', '#4c8d3c'])]); } this.inst(new T3.IcosahedronGeometry(1, 2), tr); this.inst(new T3.CylinderGeometry(.6, 1, 1, 6), tk, '#6b4a30');
      const bs = []; for (let k = 0; k < 40; k++) { const [x, z] = [(rnd() - .5) * 7, (rnd() - .5) * 3]; bs.push([x, .16, z, .3, .24, .3, 0, rnd.pick(['#e85d7a', '#f6d21c', '#ffffff', '#3f8f3b', '#3f8f3b'])]); } this.inst(new T3.IcosahedronGeometry(1, 1), bs);
      this.h = race.horses.map((h, i) => { const m = this.horse(h, i, false, true); m.tag.visible = false; const g = new T3.Group(), S = r => new T3.SphereGeometry(r, 10, 8);
        g.add(new T3.Mesh(merge([[new T3.CapsuleGeometry(.17, .42, 3, 9), '#2f5fa8', [0, 1.14, 0]], [S(.125), '#e9b78e', [0, 1.62, 0]], [S(.135), '#f4f4f4', [0, 1.67, 0], [0, 0, 0], [1, .7, 1]], [new T3.BoxGeometry(.13, .02, .18), '#f4f4f4', [.13, 1.65, 0]], [new T3.CapsuleGeometry(.05, .42, 3, 6), '#2f5fa8', [.06, 1.2, .2], [.9, 0, .4]], [new T3.CapsuleGeometry(.05, .36, 3, 6), '#2f5fa8', [0, 1.1, -.22], [-.15, 0, 0]]]), this.mat));
        const lg = [.09, -.09].map(z => { const q = new T3.Group(); q.position.set(0, .82, z); q.add(new T3.Mesh(merge([[new T3.CylinderGeometry(.085, .06, .76, 7), '#39424c', [0, -.38, 0]], [new T3.BoxGeometry(.24, .08, .1), '#1b1b1b', [.05, -.78, 0]]]), this.mat)); g.add(q); return q; }); g.position.set(1.15, 0, .82); m.G.add(g); m.man = lg; return m; });
      this.padStep(0, true);
    }
    padStep(dt, cut) {
      const P = this.pad; P.t += dt; P.u += dt * 1.25; const at = s => { const a = -s / 11.6; return [Math.cos(a) * P.A, Math.sin(a) * P.B, a]; };
      this.h.forEach((m, i) => {
        const s = P.u + (K.N - 1 - i) * 11.6 * Math.PI * 2 / K.N, [x, z, a] = at(s), c = P.race.horses[i].cond, e = [.55, .75, 1, 1.18, 1.38][c], hx = Math.sin(a) * P.A, hz = -Math.cos(a) * P.B, ph = s / 1.75 * Math.PI * 2; m.G.position.set(x, 0, z); m.G.rotation.y = Math.atan2(-hz, hx); m.at = [x, z, a];
        m.B.position.y = .016 * e * Math.sin(ph * 2); m.B.rotation.z = .012 * Math.sin(ph * 2 + 1); m.N.rotation.z = [-.52, -.34, -.18, -.05, .06][c] + .05 * e * Math.sin(ph * 2 + .8) + (c === 4 ? .1 * Math.max(0, Math.sin(P.t * 1.7 + i)) ** 4 : 0); m.tail.rotation.z = .05; m.tail.rotation.x = .28 * e * Math.sin(P.t * 2.1 + i * 1.7);
        [0, .5, .25, .75].forEach((o, k) => { const l = m.legs[k], q = ph - o * Math.PI * 2; l.a.rotation.z = .33 * Math.min(1.15, .55 + e * .45) * Math.sin(q); l.b.rotation.z = -.62 * e * Math.max(0, Math.cos(q)) - .03; }); m.man.forEach((l, k) => { l.rotation.z = .42 * Math.sin(ph * 1.15 + k * Math.PI); });
      });
      const [hx0, hz0, a] = this.h[P.i].at, fx = Math.sin(a) * P.A, fz = -Math.cos(a) * P.B, fl = Math.hypot(fx, fz), x = hx0 + fx / fl * .42, z = hz0 + fz / fl * .42, nx = Math.cos(a) * P.B, nz = Math.sin(a) * P.A, n = Math.hypot(nx, nz), want = V(x - nx / n * 5.5, 1.8, z - nz / n * 5.5), look = V(x, 1.22, z), f = cut || P.jump ? 1 : Math.min(1, dt * 3); P.jump = false; // 内側から見る。背景は観客
      if (!P.cam) { P.cam = want.clone(); P.look = look.clone(); } P.cam.lerp(want, f); P.look.lerp(look, cut ? 1 : Math.min(1, f * 2)); this.cam.position.copy(P.cam); this.cam.lookAt(P.look); this.cam.fov = 37; this.cam.updateProjectionMatrix();
    }
    show(i) { if (this.pad && this.pad.i !== i) { this.pad.i = i; this.pad.jump = true; this.pad.cam = null; } }
    /* 出馬表の写真。レースと同じ3Dの馬に騎手を乗せ、横から撮る */
    photos(race) {
      if (this.album?.race === race) return this.album.list; const keep = this.scene, W2 = 380, H2 = 250, sc = this.scene = new T3.Scene(), cam = new T3.PerspectiveCamera(27, W2 / H2, .1, 60); sc.background = new T3.Color('#cfe5ee');
      sc.add(new T3.HemisphereLight('#f4faff', '#6f8f55', 1.7)); const sun = new T3.DirectionalLight('#fff4dc', 2.4); sun.position.set(3, 7, 6); sc.add(sun); const lawn = new T3.Mesh(new T3.PlaneGeometry(60, 16), new T3.MeshLambertMaterial({ color: '#62b248' })); lawn.rotation.x = -Math.PI / 2; sc.add(lawn);
      const px = this.r.getPixelRatio(); this.r.setPixelRatio(1); this.r.setSize(W2, H2, false);
      const list = race.horses.map((h, i) => { const m = this.horse(h, i, false), ph = 1.1 + i * .8; m.tag.visible = false; this.pose(m, ph, 1); cam.position.set(1.7, 1.75, 7.2); cam.lookAt(.18, 1.32, 0); this.r.render(sc, cam); const u = this.r.domElement.toDataURL('image/jpeg', .86); sc.remove(m.G); m.G.traverse(o => { o.geometry?.dispose(); if (o.material && o.material !== this.mat) { o.material.map?.dispose(); o.material.dispose(); } }); return u; });
      lawn.geometry.dispose(); lawn.material.dispose(); this.scene = keep; this.r.setPixelRatio(px); this.size(); this.album = { race, list }; return list;
    }
    pose(h, ph, A) { // 走りの1コマ。ph=足運びの位相、A=動きの大きさ
      h.B.position.y = A * (.07 * Math.sin(ph + 1.2)); h.B.rotation.z = A * .055 * Math.sin(ph + .3); h.N.rotation.z = A * (-.1 + .12 * Math.sin(ph + 2.4)); h.tail.rotation.z = -A * (.55 + .12 * Math.sin(ph));
      for (const l of h.legs) { const q = ph - l.ph * Math.PI * 2, s = Math.sin(q), c = Math.cos(q); l.a.rotation.z = A * ((l.hind ? .12 : .08) + .82 * s); l.b.rotation.z = -A * (l.hind ? .95 : 1.35) * Math.max(0, c) - A * .12; }
    }
    load(race, res, mine = []) {
      this.pad = null; this.dispose(); this.race = race; this.res = res; this.v = race.venue; this.lap = 2 * this.v.L + 2 * Math.PI * this.v.R;
      this.fin = this.v.L * .76; this.start = this.fin - race.dist; this.t = 0; this.slow = false; this.done = false; this.focus = -1; this.crossed = []; this.gateT = 0; this.rage = null; this.mom = null; this.hold = 0; this.pause = false;
      this.lat = race.horses.map((_, i) => 2 + i * GW); this.preset = 'tv'; this.resetView(); this.camPos = null; this.shake = 0;
      this.k = K.playK(race, res);
      const sc = this.scene = new T3.Scene(), sk = SKY[race.sky]; this.flat = new T3.MeshLambertMaterial({ vertexColors: true, side: T3.DoubleSide });
      sc.background = new T3.Color(sk.low); sc.fog = new T3.Fog(sk.low, 260, 900);
      sc.add(new T3.HemisphereLight('#eaf4ff', '#5d7a45', sk.amb)); const sun = new T3.DirectionalLight(sk.sunc, sk.sun); sun.position.set(-60, 110, 90); sc.add(sun);
      sc.add(new T3.Mesh(new T3.SphereGeometry(1100, 24, 12), new T3.ShaderMaterial({ side: T3.BackSide, depthWrite: false, fog: false, uniforms: { a: { value: new T3.Color(sk.top) }, b: { value: new T3.Color(sk.low) } }, vertexShader: 'varying float h;void main(){h=normalize(position).y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform vec3 a,b;varying float h;void main(){gl_FragColor=vec4(mix(b,a,smoothstep(.0,.5,h)),1.);\n#include <colorspace_fragment>\n}' })));
      const rnd = K.rng(race.seed + 5), g = c => '#' + new T3.Color(c).multiplyScalar(sk.grass).getHexString();
      const ground = new T3.Mesh(new T3.CircleGeometry(1000, 48), new T3.MeshLambertMaterial({ color: g('#5f9a45') })); ground.rotation.x = -Math.PI / 2; ground.position.y = -.12; sc.add(ground);
      const dirt = race.surface === 'ダート', wet = race.going === '重' ? .78 : race.going === '稍重' ? .89 : 1, dc = (a) => '#' + new T3.Color(a).multiplyScalar(wet * (sk.grass + .05)).getHexString();
      sc.add(this.ribbon(0, W, 0, dirt ? (i => dc(i % 2 ? '#b98f62' : '#b48a5d')) : (i => g(Math.floor(i / 5) % 2 ? '#4fa03c' : '#62b248'))));
      sc.add(this.ribbon(-19, -4, -.05, dirt ? (i => g(Math.floor(i / 5) % 2 ? '#4a9639' : '#58a442')) : '#b89268'));
      sc.add(this.ribbon(W + 4, W + 11, -.04, '#c9c6bd'));
      // 柵
      for (const lat of [0, W]) {
        const pts = []; for (let i = 0; i <= 200; i++) { const p = this.at(this.lap * i / 200, lat); pts.push(V(p.x, 1.12, p.z)); }
        sc.add(new T3.Mesh(new T3.TubeGeometry(new T3.CatmullRomCurve3(pts, true), 400, .075, 5, true), new T3.MeshLambertMaterial({ color: '#fff' })));
        const l = []; for (let s = 0; s < this.lap; s += 4) { const p = this.at(s, lat - (lat ? -.25 : .25)); l.push([p.x, .55, p.z, .09, 1.1, .09]); } this.inst(new T3.BoxGeometry(1, 1, 1), l);
      }
      // 距離標(ゴールまでの残り)
      for (let d = 200; d <= Math.min(1000, this.lap - 60); d += 200) {
        const p = this.at(this.fin - d, -1.4), m = new T3.Mesh(new T3.CylinderGeometry(.13, .13, 4, 8), new T3.MeshLambertMaterial({ color: '#e0242b' })); m.position.set(p.x, 2, p.z); sc.add(m);
        const sp = new T3.Sprite(new T3.SpriteMaterial({ map: tex(128, 128, (c) => { c.fillStyle = '#fff'; c.beginPath(); c.arc(64, 64, 62, 0, 7); c.fill(); c.fillStyle = '#e0242b'; c.font = '900 72px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(d / 200, 64, 68); }) })); sp.scale.set(2, 2, 1); sp.position.set(p.x, 4.7, p.z); sc.add(sp);
      }
      this.scenery(rnd, g, sk); this.goal(); this.gate();
      this.h = race.horses.map((h, i) => this.horse(h, i, mine.includes(h.no), false, !!res.sim)); this.fx = new Map(); this.ring = null; this.pens = [];
      if (res.sim) { this.ring = new T3.Mesh(new T3.RingGeometry(.9, 1.35, 28), new T3.MeshBasicMaterial({ color: '#ffe11a', transparent: true, opacity: .9, depthTest: false })); this.ring.rotation.x = -Math.PI / 2; this.ring.renderOrder = 4; this.ring.visible = false; sc.add(this.ring); }
      this.place(0); this.camera(1); this.r.render(sc, this.cam); this.size();
    }
    scenery(rnd, g, sk) {
      const sc = this.scene, { L, R, dir } = this.v, z0 = R + W + 14, night = this.race.sky === 'night';
      // スタンド
      const st = []; for (let i = 0; i < 9; i++) st.push([new T3.BoxGeometry(L * .8, 1.1, 2.6), i % 2 ? '#d9dee0' : '#c8ced2', [L * .06 * dir, .55 + i * 1.1, z0 + i * 2.5]]);
      st.push([new T3.BoxGeometry(L * .8, 13, 3), '#eef1f1', [L * .06 * dir, 10, z0 + 25]], [new T3.BoxGeometry(L * .82, .7, 25), '#d5202c', [L * .06 * dir, 18, z0 + 13], [-.1, 0, 0]], [new T3.BoxGeometry(L * .82, 1.5, .4), '#fff', [L * .06 * dir, 16.7, z0 + .6]]);
      for (let i = 0; i < 9; i++) st.push([new T3.CylinderGeometry(.35, .35, 17, 8), '#eef1f1', [(L * .06 + (i / 8 - .5) * L * .78) * dir, 9, z0 + 15]]);
      sc.add(new T3.Mesh(merge(st), this.mat));
      const cr = [], pal = ['#e85d5d', '#f4f1e6', '#3d6fb8', '#f2c230', '#363b45', '#8bc1d9', '#ef8f4e', '#dcdcdc'];
      for (let i = 0; i < 1500; i++) { const row = rnd.int(0, 8); cr.push([(L * .06 + (rnd() - .5) * L * .78) * dir, 1.55 + row * 1.1, z0 + row * 2.5 - .3, .5, .95 + rnd() * .3, .4, 0, rnd.pick(pal)]); }
      for (let i = 0; i < 500; i++) cr.push([(L * .1 + (rnd() - .5) * L * .75) * dir, .7, R + W + 4.5 + rnd() * 5, .5, 1.5 + rnd() * .3, .4, 0, rnd.pick(pal)]);
      this.inst(new T3.CapsuleGeometry(.5, .5, 2, 6), cr);
      // 木・植え込み・池・丘
      const tr = [], tk = []; const tree = (x, z, s) => { tk.push([x, 1.3 * s, z, .35 * s, 2.6 * s, .35 * s]); const c = rnd.pick(['#2f6f35', '#3c8240', '#28603a', '#4c8d3c']); tr.push([x, 4 * s, z, 2.3 * s, 2.7 * s, 2.3 * s, rnd() * 6, g(c)], [x + s, 3.2 * s, z + .6 * s, 1.6 * s, 1.7 * s, 1.6 * s, 0, g(c)]); };
      for (let i = 0; i < 46; i++) { const x = (rnd() - .5) * (L + R * .8), z = (rnd() - .5) * R * 1.1; if (Math.hypot(x / (L * .3), z / (R * .36)) > 1.25) tree(x, z, .7 + rnd() * .5); }
      for (let i = 0; i < 120; i++) { const s = L + 10 + rnd() * (this.lap - L - 20), p = this.at(s, W + 18 + rnd() * 45); tree(p.x, p.z, 1 + rnd() * 1.1); }
      this.inst(new T3.IcosahedronGeometry(1, 2), tr); this.inst(new T3.CylinderGeometry(.6, 1, 1, 6), tk, '#6b4a30');
      const pond = new T3.Mesh(new T3.CircleGeometry(1, 40), new T3.MeshLambertMaterial({ color: sk.top, emissive: sk.top, emissiveIntensity: .35 })); pond.rotation.x = -Math.PI / 2; pond.scale.set(L * .27, R * .3, 1); pond.position.y = -.08; sc.add(pond);
      const hl = []; for (let i = 0; i < 26; i++) { const a = Math.PI + (i / 25) * Math.PI; hl.push([Math.cos(a) * 620, -12, Math.sin(a) * 560 - 60, 150 + rnd() * 90, 34 + rnd() * 44, 70, 0, i % 2 ? g('#5c8f78') : g('#4d8070')]); } this.inst(new T3.SphereGeometry(1, 18, 10), hl);
      if (night) { const lp = [], hd = []; for (let i = 0; i < 26; i++) { const p = this.at(this.lap * i / 26, -22); lp.push([p.x, 11, p.z, .3, 22, .3]); hd.push([p.x, 22, p.z, 3, 1.4, 3]); } this.inst(new T3.BoxGeometry(1, 1, 1), lp, '#93a0b5'); const m = this.inst(new T3.BoxGeometry(1, 1, 1), hd); m.material = new T3.MeshBasicMaterial({ color: '#fffbe0', fog: false }); }
    }
    goal() {
      const sc = this.scene, a = this.at(this.fin, 0), dir = this.v.dir, G = this.goalG = new T3.Group();
      const line = new T3.Mesh(new T3.PlaneGeometry(.45, W), new T3.MeshBasicMaterial({ color: '#fff' })); line.rotation.x = -Math.PI / 2; line.position.set(a.x, .03, a.z + W / 2); sc.add(line);
      // ゴール板の後ろに立つ赤い馬蹄アーチ(真横のカメラに正面を向ける)
      const shape = new T3.Shape(), ro = 4.3, ri = 3.15, e = 2.25;
      for (let i = 0; i <= 48; i++) { const t = -Math.PI / 2 + Math.PI * .16 + (Math.PI * 1.68) * i / 48; shape[i ? 'lineTo' : 'moveTo'](Math.cos(t) * ro, Math.sin(t) * ro * 1.06); }
      for (let i = 48; i >= 0; i--) { const t = -Math.PI / 2 + Math.PI * .2 + (Math.PI * 1.6) * i / 48; shape.lineTo(Math.cos(t) * ri, Math.sin(t) * ri * 1.06); }
      const arch = new T3.Mesh(new T3.ExtrudeGeometry(shape, { depth: .7, bevelEnabled: true, bevelSize: .1, bevelThickness: .1, bevelSegments: 2 }), new T3.MeshLambertMaterial({ color: '#d5202c', emissive: '#5c0a10', emissiveIntensity: .5 })); arch.position.y = 4.6; G.add(arch);
      const star = new T3.Shape(); for (let i = 0; i < 10; i++) { const r = i % 2 ? .15 : .36, t = Math.PI / 2 + i * Math.PI / 5; star[i ? 'lineTo' : 'moveTo'](Math.cos(t) * r, Math.sin(t) * r); }
      const sg = new T3.ShapeGeometry(star), sm = new T3.MeshBasicMaterial({ color: '#fff' });
      for (let i = 0; i < 9; i++) { const t = -Math.PI / 2 + Math.PI * (.3 + 1.4 * i / 8), m = new T3.Mesh(sg, sm), r = (ro + ri) / 2; m.position.set(Math.cos(t) * r, 4.6 + Math.sin(t) * r * 1.06, .83); G.add(m); }
      const sign = new T3.Mesh(new T3.PlaneGeometry(5.6, 1.6), new T3.MeshBasicMaterial({ map: tex(700, 200, (c, w, h) => { c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.fillStyle = '#d5202c'; c.fillRect(12, 12, w - 24, h - 24); c.fillStyle = '#fff'; c.font = '900 150px "Arial Black",sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('GOAL', w / 2, h / 2 + 8); }) })); sign.position.set(0, 4.9, .9); G.add(sign);
      const pole = new T3.Mesh(merge([0, 1, 2, 3, 4, 5].map(i => [new T3.CylinderGeometry(.16, .16, .62, 10), i % 2 ? '#fff' : '#d5202c', [0, .31 + i * .62, 0]])), this.mat); pole.position.set(0, 0, 2.2); G.add(pole);
      G.position.set(a.x, 0, a.z - 3); sc.add(G);
    }
    /* 発走ゲート。全部の枠に扉と馬番を付け、スタートと同時に開く(gateStep)。どの扉が開かないかは、スタートするまで見た目では分からない */
    gate() {
      const G = this.gateG = new T3.Group(), p = [], w = GW, n = K.N, x = .55; this.doors = [];
      for (let i = 0; i <= n; i++) p.push([new T3.BoxGeometry(3.4, 2.5, .12), i % 2 ? '#f3f5f4' : '#1d7a48', [x, 1.25, (i - .5) * w]]);
      p.push([new T3.BoxGeometry(3.4, .8, w * n + .2), '#1d7a48', [x, 2.9, (n - 1) / 2 * w]], [new T3.BoxGeometry(3.5, .16, w * n + .3), '#fff', [x, 3.35, (n - 1) / 2 * w]]);
      const flat = this.v.dir < 0, mat = flat ? this.flat : this.mat; G.add(new T3.Mesh(merge(p), mat));
      const leaf = s => merge([[new T3.BoxGeometry(.08, 1.45, w / 2 - .1), '#f4f6f5', [0, 0, -s * (w / 4 - .02)]], ...[-.5, 0, .5].map(y => [new T3.BoxGeometry(.11, .13, w / 2 - .1), '#d5202c', [0, y, -s * (w / 4 - .02)]])]), L = [leaf(1), leaf(-1)];
      for (let i = 0; i < n; i++) {
        this.doors.push([1, -1].map((s, k) => { const d = new T3.Mesh(L[k], mat); d.position.set(x + 1.66, 1.2, i * w + s * (w / 2 - .07)); d.s = s; G.add(d); return d; }));
        const f = K.frame(i + 1) - 1, t = tex(128, 96, (c, W1, H1) => { c.fillStyle = WAKU[f]; c.fillRect(0, 0, W1, H1); c.strokeStyle = '#0008'; c.lineWidth = 5; c.strokeRect(2, 2, W1 - 4, H1 - 4); c.fillStyle = INK[f]; c.font = '900 78px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(i + 1, W1 / 2, H1 / 2 + 5); }), m = new T3.MeshBasicMaterial({ map: t, side: T3.DoubleSide });
        for (const e of [1, -1]) { const q = new T3.Mesh(new T3.PlaneGeometry(.94, .7), m); q.position.set(x + e * 1.72, 2.9, i * w); q.rotation.y = e * Math.PI / 2; if (flat) q.scale.x = -1; G.add(q); }
      }
      const a = this.at(this.start, 2); G.position.set(a.x - a.hx * .4, 0, a.z - a.hz * .4); G.rotation.y = Math.atan2(-a.hz, a.hx); if (flat) G.scale.z = -1; this.scene.add(G);
    }
    gateStep() {
      const no = K.stuckAt(this.res), t = this.t, o = K.ss(0, .5, t); this.gateG.visible = this.lead < (no >= 0 ? 160 : 90); if (!this.gateG.visible) return;
      this.doors.forEach((d, i) => d.forEach(m => { m.rotation.y = i === no ? (t > K.ULT.STUCK && t < 9 ? m.s * .07 * Math.max(0, Math.sin(t * 6)) : 0) : m.s * 1.75 * o; })); // 開かない扉は、馬が押してガタガタ揺れる
    }
    horse(h, i, mine, bare, split) { // bare=騎手なし(パドック用) split=騎手を別の部品にする(落馬できるように)
      const G = new T3.Group(), B = new T3.Group(), [c, dk] = COAT[h.coat], w = K.frame(h.no) - 1, two = K.second(h.no), col = WAKU[w], ink = INK[w], S = (a, b, d) => { const g = new T3.SphereGeometry(1, 14, 10); g.scale(a, b, d); return g; }, sub = w === 1 ? '#f1f1f1' : w === 0 ? '#c9d2d8' : '#ffffff';
      const cap = (r, l) => new T3.CapsuleGeometry(r, l, 3, 8);
      const rider = [[cap(.1, .32), '#ffffff', [.02, 1.8, .24], [0, 0, 1]], [cap(.1, .32), '#ffffff', [.02, 1.8, -.24], [0, 0, 1]],
        [cap(.075, .26), '#1a1a1a', [-.06, 1.55, .33], [0, 0, -.7]], [cap(.075, .26), '#1a1a1a', [-.06, 1.55, -.33], [0, 0, -.7]],
        [cap(.18, .42), col, [.18, 2.08, 0], [0, 0, -1.12]], [new T3.CylinderGeometry(.196, .196, .13, 12), sub, [.18, 2.08, 0], [0, 0, -1.12]],
        [cap(.065, .4), col, [.52, 1.95, .17], [0, 0, 1.05]], [cap(.065, .4), col, [.52, 1.95, -.17], [0, 0, 1.05]],
        [S(.135, .14, .125), '#e9b78e', [.55, 2.27, 0]], [S(.165, .135, .155), col, [.54, 2.35, 0]], ...(two ? [[S(.075, .146, .163), '#ffffff', [.54, 2.352, 0]]] : []), [new T3.BoxGeometry(.17, .03, .2), col, [.7, 2.32, 0]]], R = new T3.Group();
      if (split) { const m = new T3.Mesh(merge(rider), this.mat); m.position.set(-.2, -2, 0); R.add(m); R.position.set(.2, 2, 0); G.add(R); }
      B.add(new T3.Mesh(merge([
        [S(.92, .37, .3), c, [0, 1.3, 0]], [S(.46, .43, .33), c, [-.62, 1.33, 0]], [S(.42, .43, .29), c, [.6, 1.3, 0]],
        [new T3.BoxGeometry(.62, .42, .66), '#ffffff', [-.02, 1.42, 0]], [new T3.BoxGeometry(.3, .1, .4), '#3a2a20', [.08, 1.68, 0]],
        ...(bare || split ? [] : rider)
      ]), this.mat));
      const num = tex(128, 96, (x, w, hh) => { x.fillStyle = col; x.fillRect(0, 0, w, hh); x.fillStyle = ink; x.font = '900 82px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(h.no, w / 2, hh / 2 + 6); }), nm = new T3.MeshLambertMaterial({ map: num });
      for (const z of [1, -1]) { const m = new T3.Mesh(new T3.PlaneGeometry(.58, .4), nm); m.position.set(-.02, 1.42, z * .336); if (z < 0) m.rotation.y = Math.PI; B.add(m); }
      const N = new T3.Group(); N.position.set(.82, 1.46, 0);
      N.add(new T3.Mesh(merge([
        [new T3.CylinderGeometry(.13, .27, .95, 10), c, [.3, .3, 0], [0, 0, -.8], [1, 1, .72]], [S(.2, .16, .125), c, [.68, .66, 0]], [new T3.CylinderGeometry(.075, .13, .42, 9), c, [.88, .53, 0], [0, 0, -2.2], [1, 1, .85]], [S(.09, .08, .075), dk, [1.04, .42, 0]],
        [new T3.ConeGeometry(.05, .17, 6), c, [.58, .84, .07]], [new T3.ConeGeometry(.05, .17, 6), c, [.58, .84, -.07]], [new T3.BoxGeometry(.12, .86, .05), dk, [.2, .46, 0], [0, 0, -.8]],
        [S(.03, .03, .02), '#0a0a0a', [.76, .69, .115]], [S(.03, .03, .02), '#0a0a0a', [.76, .69, -.115]], ...(i % 3 === 0 ? [[S(.13, .03, .04), '#ffffff', [.83, .68, 0], [0, 0, -.7]]] : []),
        [new T3.CylinderGeometry(.115, .115, .035, 9), col, [.9, .515, 0], [0, 0, -2.2]]
      ]), this.mat)); B.add(N);
      const tail = new T3.Group(); tail.position.set(-1.02, 1.5, 0); tail.add(new T3.Mesh(merge([[cap(.085, .55), dk, [-.3, -.16, 0], [0, 0, -1.05]], [S(.12, .24, .08), dk, [-.55, -.36, 0], [0, 0, -.8]]]), this.mat)); B.add(tail);
      const up = merge([[new T3.CylinderGeometry(.13, .07, .6, 8), c, [0, -.26, 0]]]), lo = merge([[new T3.CylinderGeometry(.062, .045, .5, 7), i % 2 ? dk : c, [0, -.24, 0]], [new T3.CylinderGeometry(.06, .085, .12, 8), '#17120f', [.02, -.52, 0]]]);
      const legs = [[-.68, .17, 0, 1], [-.68, -.17, .13, 1], [.62, .15, .5, 0], [.62, -.15, .63, 0]].map(([x, z, ph, hind]) => { const a = new T3.Group(), b = new T3.Group(); a.position.set(x, 1.1, z); b.position.y = -.53; a.add(new T3.Mesh(up, this.mat), b); b.add(new T3.Mesh(lo, this.mat)); B.add(a); return { a, b, ph, hind }; });
      G.add(B);
      const sh = new T3.Mesh(new T3.CircleGeometry(1, 20), new T3.MeshBasicMaterial({ color: '#0b1a08', transparent: true, opacity: .34, depthWrite: false })); sh.rotation.x = -Math.PI / 2; sh.scale.set(1.35, .48, 1); sh.position.y = .025; G.add(sh);
      const tag = new T3.Sprite(new T3.SpriteMaterial({ depthTest: false, transparent: true, map: tex(128, 160, (x) => { if (mine) { x.fillStyle = '#d5202c'; x.beginPath(); x.moveTo(40, 118); x.lineTo(88, 118); x.lineTo(64, 156); x.fill(); } x.fillStyle = mine ? '#d5202c' : 'rgba(10,30,18,.55)'; x.beginPath(); x.roundRect(4, 4, 120, 116, 26); x.fill(); x.fillStyle = col; x.beginPath(); x.roundRect(16, 16, 96, 92, 16); x.fill(); x.fillStyle = ink; x.font = '900 78px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(h.no, 64, 66); }) })); tag.position.y = 3.15; tag.renderOrder = 5; G.add(tag);
      this.scene.add(G); return { G, B, N, tail, legs, tag, mine, R, sh };
    }
    dispose() { if (!this.scene) return; this.scene.traverse(o => { o.geometry?.dispose(); const m = o.material; if (m && m !== this.mat) { m.map?.dispose(); m.dispose(); } }); this.scene = null; }

    dist(i, t = this.t) { return K.pos(this.race, this.res, i, t); }
    place(dt) {
      const n = K.N, x = this.x = this.h.map((_, i) => this.dist(i)), gone = i => K.isGone(this.res, i, this.t), lead = Math.max(...x.filter((_, i) => !gone(i))), rem = this.race.dist - lead; this.lead = lead;
      const all = x.map((_, i) => i).sort((a, b) => x[b] - x[a]), ord = all.filter(i => !gone(i)); this.rank = [...ord, ...all.filter(gone)]; // 競走中止の馬は後ろに回す
      if (this.res.sim) for (let i = 0; i < n; i++) this.lat[i] = K.latAt(this.res, i, this.t); else K.lanes(ord, x, this.lat, this.race.dist, dt);
      for (let i = 0; i < n; i++) {
        const h = this.h[i], a = this.at(this.start + x[i], this.lat[i]), run = Math.min(1, x[i] / 14); h.G.position.set(a.x, 0, a.z);
        // 横へ動くときは、体も少しそちらへ向けて傾ける
        const dl = h.l0 === undefined || dt <= 0 || dt > .5 ? 0 : (this.lat[i] - h.l0) / Math.max(4, x[i] - h.x0) ; h.l0 = this.lat[i]; h.x0 = x[i]; h.yaw = lerp(h.yaw || 0, Math.max(-.22, Math.min(.22, dl * 1.6)), Math.min(1, dt * 5)); const rx = a.hx + a.ox * h.yaw, rz = a.hz + a.oz * h.yaw; h.G.rotation.y = Math.atan2(-rz, rx); h.lean = h.yaw * .7 * this.v.dir;
        const ph = (x[i] / 7.6 + i * .37) * Math.PI * 2, stop = this.t > this.res.T[i] ? Math.max(.35, 1 - (this.t - this.res.T[i]) / 9) : 1, A = run * stop;
        this.pose(h, ph, A); h.B.rotation.x = h.lean; if (this.res.sim) this.mishap(h, i);
      }
      if (this.res.sim) { this.fxStep(); this.penStep(); }
    }

    /* ---- アルティメットモードの見た目。すべてレースの時計 t だけから決めるので、途中で結果が差し替わっても食い違わない ---- */
    mishap(h, i) { // 滑る・落馬・狼。h.R は騎手だけの部品
      const e = K.stateAt(this.res, i, this.t), R = h.R, B = h.B; R.visible = B.visible = h.G.visible = true; B.position.x = B.position.z = 0; h.sh.visible = true; R.position.set(.2, 2 + B.position.y, 0); R.rotation.set(h.lean, 0, B.rotation.z); if (h.run) h.run.visible = false;
      const run = K.onFoot(this.res, i, this.t); if (run) this.runner(h, i); if (!e) return; if (run) return this.runnerFall(h, i, e);
      const t = this.t - e.t0, d = e.t1 - e.t0, u = t / d, ss = K.ss, side = i % 2 ? 1 : -1;
      if (e.k === 'slip') { h.G.rotation.y += ss(0, .8, u) * Math.PI * 4 * side; this.pose(h, 1.2, .55); B.rotation.x = Math.sin(u * 14) * .16 * (1 - u); B.position.y = .25 * Math.abs(Math.sin(u * 9)) * (1 - u); R.position.y = 2 + B.position.y * 2.4; R.rotation.set(Math.sin(u * 19) * .5 * (1 - u), 0, .3 * Math.sin(u * 13) * (1 - u)); return; }
      if (e.k === 'bump') { const w = 1 - u; this.pose(h, 1.2 + t * 7, .7); B.rotation.z = -.42 * Math.sin(Math.PI * Math.min(1, u * 1.5)) ; B.rotation.x = Math.sin(t * 15) * .22 * w; B.position.y = .35 * Math.abs(Math.sin(t * 6)) * w; R.position.y = 2 + B.position.y * 1.7; R.position.x = .2 + .5 * Math.sin(Math.PI * u); R.rotation.set(Math.sin(t * 17) * .4 * w, 0, -.6 * Math.sin(Math.PI * u)); return; }
      if (e.k === 'burn') { const w = Math.sin(Math.PI * u); this.pose(h, t * 17, 1); B.position.y = .42 * Math.abs(Math.sin(t * 9)) * w; B.rotation.z = -.16 * w; h.tail.rotation.z = -1.5 * w; h.tail.rotation.x = Math.sin(t * 24) * .5; R.position.y = 2 + B.position.y * 1.5; return; } // 熱がって跳ねる
      if (e.k === 'gate') { h.tag.visible = !this.demo; this.pose(h, this.t * 2.5, .12); B.position.x = -.12 * Math.abs(Math.sin(this.t * 5)); h.G.visible = this.lead < 160; return; } // 開かないゲートの中で足踏み
      if (e.k === 'met') { const k = t / 2.6, y = 52 * k + 9 * Math.sin(Math.min(1, k) * 3.1); h.tag.visible = h.sh.visible = false; h.G.visible = k < 1; this.pose(h, t * 9, 1); B.position.set(-24 * k, y, side * 16 * k); B.rotation.set(t * 7 * side, 0, t * 9); R.position.set(-14 * k, y * 1.15 + 2, -side * 22 * k); R.rotation.set(-t * 11, 0, t * 6); return; } // 隕石の爆風で空のかなたへ
      if (e.k === 'pit') { const k = Math.min(1, t / 1.15); h.tag.visible = h.sh.visible = false; h.G.visible = k < 1; this.pose(h, t * 12, .9); B.position.set(.9 * k, -5.2 * k * k + .5 * Math.sin(k * 3.1), 0); B.rotation.set(0, 0, -1.25 * Math.min(1, k * 1.6)); R.position.set(.2 + .6 * k, 2 - 6 * k * k + 1.6 * Math.sin(Math.min(1, k * 1.4) * 3.1), 0); R.rotation.set(0, 0, 1.2 * k); return; }
      const down = e.k === 'fall' ? ss(0, .12, u) * (1 - ss(.55, .75, u)) : 0, off = e.k === 'fall' ? ss(0, .16, u) * (1 - ss(.72, .96, u)) : ss(0, 1.1, t), hop = e.k === 'fall' ? Math.sin(Math.PI * Math.min(1, u / .16)) * 1.1 + Math.sin(Math.PI * ss(.72, .96, u)) * .9 : Math.sin(Math.PI * Math.min(1, t / 1.1)) * 1.6;
      this.pose(h, .6, .25 * (1 - down)); B.rotation.x = -1.32 * down * side; B.position.y = .1 * down; const lie = e.k === 'fall' ? off * (1 - ss(.5, .62, u)) : 0; // 倒れる → 起き上がる → 乗り直す
      R.position.set(.2 - .7 * off, 2 - (lie > .5 ? 1.7 : 1.15) * off + Math.max(0, hop), 1.9 * side * off); R.rotation.set(1.45 * side * lie, 0, off * .9);
      if (e.k === 'eat') { B.visible = h.sh.visible = t < .7; h.tag.visible = false; R.position.z = 2.6 * side * off; R.position.y += .25 * off * Math.abs(Math.sin(t * 5)); }
    }
    /* 馬に乗り直せなかった騎手が、自分の足で走る。空馬は外へ逃げていく */
    runner(h, i) {
      const t = this.t - this.res.sim.st[i].find(e => e.k === 'foot').t0; if (!h.run) {
        const col = WAKU[K.frame(i + 1) - 1], G = h.run = new T3.Group(), cap = (a, l) => new T3.CapsuleGeometry(a, l, 3, 8), S = a => new T3.SphereGeometry(a, 12, 9), limb = (p, z, y) => { const g = new T3.Group(); g.position.set(0, y, z); g.add(new T3.Mesh(merge(p), this.mat)); G.add(g); return g; };
        G.add(new T3.Mesh(merge([[cap(.19, .42), col, [.05, 1.28, 0], [0, 0, -.22]], [new T3.CylinderGeometry(.205, .205, .12, 12), '#ffffff', [.05, 1.28, 0], [0, 0, -.22]], [S(.15), '#e9b78e', [.17, 1.78, 0]], [S(.175), col, [.15, 1.86, 0], [0, 0, 0], [1, .8, 1]], [new T3.BoxGeometry(.18, .03, .22), col, [.32, 1.83, 0]]]), this.mat));
        h.lg = [.1, -.1].map(z => { const g = limb([[cap(.09, .3), '#ffffff', [0, -.2, 0]]], z, .95), k = new T3.Group(); k.position.y = -.42; k.add(new T3.Mesh(merge([[cap(.07, .3), '#1a1a1a', [0, -.2, 0]], [new T3.BoxGeometry(.24, .09, .1), '#1a1a1a', [.06, -.42, 0]]]), this.mat)); g.add(k); g.k = k; return g; }); h.am = [.25, -.25].map(z => limb([[cap(.06, .24), col, [0, -.16, 0]], [cap(.05, .22), '#e9b78e', [.13, -.34, 0], [0, 0, 1.3]]], z, 1.52)); G.scale.setScalar(1.12); h.G.add(G);
      }
      const q = this.x[i] / 1.15, quick = K.isFast(this.res, i) ? (K.pace2(t) - 1) * 5 : 0; h.run.visible = true; h.R.visible = false; h.run.position.set(0, 0, 0); h.run.rotation.set(0, 0, -.24 * quick); h.run.position.y = .12 * Math.abs(Math.sin(q)); [0, 1].forEach(k => { const w = q + k * Math.PI; h.lg[k].rotation.z = .95 * Math.sin(w); h.lg[k].k.rotation.z = -1.25 * Math.max(0, Math.cos(w)) - .1; h.am[k].rotation.z = -.95 * Math.sin(w); });
      h.B.visible = t < 5; h.B.position.x = -2.2 * t; h.B.position.z = 3.4 * t; h.B.rotation.y = 0; h.sh.visible = true;
    }
    /* 走っている騎手が、バナナや狼などにあったとき */
    runnerFall(h, i, e) {
      const G = h.run, t = this.t - e.t0, u = t / (e.t1 - e.t0), side = i % 2 ? 1 : -1; h.B.visible = false; G.rotation.set(0, 0, 0); G.position.set(0, 0, 0);
      if (e.k === 'slip') { G.rotation.set(0, K.ss(0, .8, u) * Math.PI * 4 * side, .5 * Math.sin(Math.PI * u)); G.position.y = .3 * Math.abs(Math.sin(u * 9)) * (1 - u); }
      else if (e.k === 'burn') G.position.y = .5 * Math.abs(Math.sin(t * 9)) * Math.sin(Math.PI * u);
      else if (e.k === 'bump' || e.k === 'fall') { const d = K.ss(0, .16, u) * (1 - K.ss(.62, .9, u)); G.rotation.z = -1.45 * d; G.position.y = .2 * d; }
      else if (e.k === 'eat') { G.visible = h.sh.visible = t < .7; h.tag.visible = false; }
      else if (e.k === 'met') { const k = t / 2.6; h.tag.visible = h.sh.visible = false; G.visible = k < 1; G.position.set(-24 * k, 52 * k, side * 16 * k); G.rotation.set(t * 7, 0, t * 9); }
      else if (e.k === 'pit') { const k = Math.min(1, t / 1.15); h.tag.visible = h.sh.visible = false; G.visible = k < 1; G.position.set(.6 * k, -4.6 * k * k + .9 * Math.sin(k * 3.1), 0); G.rotation.z = -.5 * k; }
    }
    actor(k) { // 狼、バナナ、土煙の形
      const G = new T3.Group(), S = (a, b, d) => { const g = new T3.SphereGeometry(1, 12, 9); g.scale(a, b, d); return g; }, put = p => { const m = new T3.Mesh(merge(p), this.mat); G.add(m); return m; };
      if (k === 'ban') { const p = []; for (let i = 0; i < 9; i++) { const a = -1.15 + i * .29, w = [.05, .13, .19, .22, .23, .22, .19, .13, .05][i]; p.push([S(w, w, w), i === 0 || i === 8 ? '#5a3d16' : '#ffd91a', [Math.sin(a) * .72, .82 - Math.cos(a) * .62, 0]]); } p.push([new T3.CylinderGeometry(.05, .07, .24, 6), '#6b4a1c', [.72, .72, 0], [0, 0, -.35]]); put(p); return G; }
      if (k === 'car') { const p = [[new T3.ConeGeometry(.27, 1.45, 12), '#ff7a1a', [0, .32, 0], [0, 0, Math.PI / 2 + .12]], ...[-.32, 0, .3].map((x, i) => [new T3.TorusGeometry(.2 - .05 * i, .016, 5, 14), '#d85a08', [-x, .34, 0], [0, Math.PI / 2, 0]])]; for (let i = 0; i < 6; i++) p.push([new T3.ConeGeometry(.055, .62, 5), i % 2 ? '#2f9a3a' : '#4fc24a', [-.98, .44 + .08 * Math.sin(i), .1 * Math.cos(i * 1.05)], [Math.sin(i * 1.05) * .35, 0, 1.2 + .25 * Math.cos(i * 1.05)]]); put(p); return G; }
      if (k === 'chi') { const p = []; for (let i = 0; i < 10; i++) { const u = i / 9, w = .24 * (1 - u) ** .6 + .02; p.push([S(w, w, w), '#e0201c', [-.7 + 1.45 * u, .34 + .30 * u * u, 0]]); } p.push([new T3.CylinderGeometry(.17, .22, .12, 10), '#2f8f36', [-.92, .34, 0], [0, 0, Math.PI / 2]], [new T3.CylinderGeometry(.04, .055, .34, 6), '#2f8f36', [-1.08, .42, 0], [0, 0, 1.15]]); put(p); return G; }
      if (k === 'fire') { G.b = Array.from({ length: 46 }, (_, i) => { const m = new T3.Mesh(new T3.SphereGeometry(1, 9, 7), new T3.MeshBasicMaterial({ color: ['#fff0a0', '#ffc02e', '#ff7a1a', '#f0381a'][i % 4], transparent: true, depthWrite: false })); m.a = i; G.add(m); return m; }); return G; }
      if (k === 'puff') { G.b = Array.from({ length: 26 }, (_, i) => { const m = new T3.Mesh(new T3.SphereGeometry(1, 10, 8), new T3.MeshLambertMaterial({ color: ['#efe6d2', '#e4d8bf', '#f8f3e8'][i % 3], transparent: true, depthWrite: false, emissive: '#8a7f6a', emissiveIntensity: .5 })); m.a = i * 2.4; m.q = .5 + (i * .37 % 1); G.add(m); return m; }); return G; }
      const basic = (c, o = {}) => new T3.MeshBasicMaterial({ color: c, transparent: true, ...o });
      if (k === 'rock') { G.r = new T3.Mesh(new T3.IcosahedronGeometry(1.5, 1), new T3.MeshLambertMaterial({ color: '#3a2a26', emissive: '#ff5a1a', emissiveIntensity: .75, flatShading: true })); G.add(G.r); [['#fff2a8', 1.75, 5, .55], ['#ffae2a', 2.1, 8, .5], ['#ff5a1a', 2.4, 12, .38]].forEach(([c, a, l, o]) => { const m = new T3.Mesh(new T3.ConeGeometry(a, l, 14, 1, true), basic(c, { opacity: o, side: T3.DoubleSide, depthWrite: false })); m.position.y = l / 2; G.add(m); }); return G; }
      if (k === 'crater' || k === 'hole') { const big = k === 'crater' ? 1.9 : 1.55, d = new T3.Mesh(new T3.CircleGeometry(big, 26), basic(k === 'crater' ? '#241510' : '#050403', { transparent: false })); d.rotation.x = -Math.PI / 2; d.position.y = .045; G.add(d); const p = []; for (let i = 0; i < 22; i++) { const a = i / 22 * 6.283, w = .2 + .14 * ((i * 7) % 5) / 4; p.push([new T3.IcosahedronGeometry(w, 0), ['#6b4a2c', '#85603a', '#54381f'][i % 3], [Math.cos(a) * (big + .08), .06, Math.sin(a) * (big + .08)]]); } put(p); return G; }
      if (k === 'flash') { G.m = new T3.Mesh(new T3.SphereGeometry(1, 20, 14), basic('#fff3c0', { depthWrite: false })); G.q = new T3.Mesh(new T3.RingGeometry(.82, 1, 40), basic('#ffd27a', { side: T3.DoubleSide, depthWrite: false })); G.q.rotation.x = -Math.PI / 2; G.q.position.y = .2; G.add(G.m, G.q); return G; }
      if (k === 'star') { const v = new T3.Shape(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, q = i % 2 ? .16 : 1; v[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); } G.add(new T3.Mesh(new T3.ShapeGeometry(v), basic('#ffffff', { side: T3.DoubleSide, fog: false }))); return G; }
      if (k === 'aura') { G.b = Array.from({ length: 9 }, (_, i) => { const m = new T3.Mesh(new T3.BoxGeometry(2.6, .07, .07), basic(i % 2 ? '#ffd91a' : '#ff7a1a', { depthWrite: false })); m.a = i; G.add(m); return m; }); return G; }
      const c = '#5d6673', l = '#a9b2bd', dk = '#2c323b';
      put([[S(.95, .4, .34), c, [0, 1.05, 0]], [S(.5, .5, .42), c, [.6, 1.16, 0]], [S(.7, .24, .26), l, [.1, .84, 0]], [S(.42, .38, .36), c, [1.22, 1.55, 0]], [new T3.CylinderGeometry(.13, .22, .62, 9), l, [1.66, 1.46, 0], [0, 0, -1.66]], [S(.1, .09, .1), '#111', [1.98, 1.5, 0]], [new T3.CylinderGeometry(.08, .15, .5, 8), '#b3262f', [1.6, 1.3, 0], [0, 0, -1.95]],
        ...[1, -1].flatMap(z => [[new T3.ConeGeometry(.14, .4, 6), dk, [1.08, 1.98, .19 * z]], [S(.07, .085, .04), '#ffd21f', [1.5, 1.68, .2 * z]], [S(.03, .05, .02), '#111', [1.54, 1.68, .235 * z]], [new T3.ConeGeometry(.035, .16, 5), '#fff', [1.8, 1.31, .1 * z], [Math.PI, 0, 0]], [new T3.ConeGeometry(.035, .13, 5), '#fff', [1.62, 1.31, .13 * z], [Math.PI, 0, 0]]]), [new T3.CapsuleGeometry(.15, .75, 3, 8), dk, [-1.25, 1.2, 0], [0, 0, 1.15]]]);
      G.legs = [[-.6, .2, 0], [-.6, -.2, .12], [.6, .18, .5], [.6, -.18, .62]].map(([x, z, ph]) => { const a = new T3.Group(); a.position.set(x, .95, z); a.add(new T3.Mesh(merge([[new T3.CylinderGeometry(.12, .075, .85, 7), c, [0, -.42, 0]], [S(.15, .07, .11), dk, [.06, -.88, 0]]]), this.mat)); G.add(a); return { a, ph }; }); G.scale.setScalar(1.45); return G;
    }
    fxStep() {
      const t = this.t, log = this.res.sim.log, X = this.x, alive = i => !K.isGone(this.res, i, t), seen = new Set(), get = (id, k) => { seen.add(id); let o = this.fx.get(id); if (!o) { o = this.actor(k); this.fx.set(id, o); this.scene.add(o); } return o; }, set = (o, s, lat, y = 0) => { const a = this.at(this.start + s, lat); o.position.set(a.x, y, a.z); o.rotation.y = Math.atan2(-a.hz, a.hx); return a; };
      const puff = (id, s, lat, u, z) => { if (u < 0 || u > 1) return; const o = get(id, 'puff'); set(o, s, lat); o.b.forEach((m, i2) => { const r = z * (.5 + 1.3 * Math.sqrt(u)) * m.q; m.position.set(Math.cos(m.a) * r, .42 * z * (m.q * (i2 % 3) * .55 + .35 + u * 1.3), Math.sin(m.a) * r); m.scale.setScalar(z * m.q * (.16 + .42 * Math.sin(Math.PI * Math.min(1, u * 1.1 + .15)))); m.material.opacity = Math.min(.62, (1 - u) * 1.3); }); };
      for (const e of log) {
        if (t < e.t) break;
        if (e.k === 'wolf') {
          const last = this.rank.filter(alive).pop(), o = get('wolf', 'wolf'), v = e.t < 0 ? 0 : (t - e.t) / (e.at - e.t), on = t < e.at; if (t > e.at + 14) { o.visible = false; continue; } o.visible = true;
          const goal = K.pos(this.race, this.res, e.i, e.at), s = on ? X[last] - lerp(34, 3.2, K.ss(0, .94, v)) - 0 : goal - .4, lat = on ? lerp(10, this.lat[last], K.ss(.1, .8, v)) : this.res.sim ? K.latAt(this.res, e.i, e.at) : 4, j = Math.max(0, Math.min(1, (t - e.at + .7) / 1.1)); set(o, on ? s + 2.4 * K.ss(.93, 1, v) : s, lat, Math.sin(Math.PI * j) * 1.5);
          const run = on ? 1 : 0, ph = (s / 5.2) * Math.PI * 2; o.legs.forEach(l => { l.a.rotation.z = run * .95 * Math.sin(ph - l.ph * Math.PI * 2); }); o.rotation.z = run * .1 * Math.sin(ph) * Math.sign(1) + (j > 0 && j < 1 ? .3 - .6 * j : 0); if (!on) o.position.y += .05 * Math.abs(Math.sin(t * 4));
        } else if (e.k === 'throw') {
          const kind = ['ban', 'car', 'chi'][e.c || 0], key = kind + e.w + '|' + e.at, hit = log.find(z => z.k === ['slip', 'carrot', 'chili'][e.c || 0] && z.w === e.w && z.at === e.at); if (hit && t > hit.t + (e.c ? 0 : 1.6)) continue; const o = get(key, kind), u = (t - e.t) / (e.at - e.t);
          const a = set(o, e.s, e.lat); if (!o.from) { const q = this.at(this.start + e.s - 6, W + 9); o.from = this.mineW === e.w ? this.cam.position.clone().lerp(V(a.x, 0, a.z), .16) : V(q.x, 5, q.z); }
          if (u < 1) { const p = o.from.clone().lerp(V(a.x, .1, a.z), u); o.position.set(p.x, p.y + Math.sin(Math.PI * u) * 5, p.z); o.rotation.set(u * 9, u * 7, 0); o.scale.setScalar(1.25); }
          else if (hit && t >= hit.t) { const w = (t - hit.t) / 1.6; o.position.y = Math.sin(Math.PI * w) * 4.5; o.rotation.set(w * 14, w * 5, 0); } else { o.rotation.x = 0; o.scale.setScalar(1.25 + .12 * Math.sin(t * 6)); }
        } else if (e.k === 'slip') puff('p' + e.i + '|' + e.t, K.pos(this.race, this.res, e.i, e.t) + 2, K.latAt(this.res, e.i, e.t), (t - e.t) / 1.8, .8);
        else if (e.k === 'bump') puff('b' + e.i + '|' + e.t, K.pos(this.race, this.res, e.i, e.t) + 1.4, K.latAt(this.res, e.i, e.t), (t - e.t) / 1.4, .65);
        else if (e.k === 'met' && t < e.at) { const o = get('rock', 'rock'), u = (t - e.t) / (e.at - e.t), a = set(o, e.s, e.lat), k = 1 - u; o.position.set(a.x + a.hx * -46 * k + a.ox * -14 * k, 78 * k, a.z + a.hz * -46 * k + a.oz * -14 * k); o.quaternion.setFromUnitVectors(V(0, 1, 0), V(a.hx * -46 + a.ox * -14, 78, a.hz * -46 + a.oz * -14).normalize()); o.r.rotation.set(t * 5, t * 4, 0); }
        else if (e.k === 'boom') { set(get('crater', 'crater'), e.s, e.lat); const u = (t - e.t) / 1.1; if (u < 1) { const o = get('flash', 'flash'); set(o, e.s, e.lat); o.m.scale.setScalar(1 + 6.5 * Math.sqrt(u)); o.m.material.opacity = (1 - u) * .85; o.q.scale.setScalar(1 + 15 * u); o.q.material.opacity = 1 - u; } puff('dust', e.s, e.lat, (t - e.t) / 4, 2.7); e.is.forEach((i, n) => { const w = t - e.t - 2.6 - n * .35; if (w < 0 || w > 1.1) return; const o = get('star' + i, 'star'), a = set(o, K.pos(this.race, this.res, i, e.t) - 24, K.latAt(this.res, i, e.t) + (i % 2 ? 16 : -16), 54); o.lookAt(this.cam.position); o.rotateZ(w * 2); o.scale.setScalar(3.4 * Math.sin(Math.PI * w / 1.1)); }); }
        else if (e.k === 'pit') { set(get('hole', 'hole'), e.s + .5, e.lat); puff('pit', e.s + .5, e.lat, (t - e.t) / 1.6, .7); }
        else if (e.k === 'foot' && e.fast && alive(e.i) && t < this.res.T[e.i] + 1.5 && K.pace2(t - e.t) > 1) { // 俊足の騎手: 砂ぼこりと光の筋
          const o = get('swift' + e.i, 'aura'), w = t - e.t; set(o, X[e.i] - .7, this.lat[e.i]); o.b.forEach(m => { const q = (w * 3.4 + m.a * .37) % 1; m.position.set(-3 * q, .35 + (m.a % 5) * .38, ((m.a * 5) % 9 - 4) * .09); m.scale.x = .4 + q; m.material.opacity = .9 * (1 - q); }); puff('sw' + e.i + (w * 1.4 | 0), K.pos(this.race, this.res, e.i, e.t + (w * 1.4 | 0) / 1.4), this.lat[e.i], w * 1.4 % 1, .42);
        }
        else if (e.k === 'chili' && t < e.t1 + .5 && alive(e.i)) { // 口から前へ伸びる炎
          const o = get('fr' + e.w + '|' + e.at, 'fire'), w = t - e.t - .3, pw = K.ss(0, .5, w) * (1 - K.ss(e.t1 - e.t - .5, e.t1 - e.t + .4, t - e.t)), bend = e.i; set(o, X[bend] + 2, this.lat[bend]); o.visible = pw > .01 && !K.stateAt(this.res, e.i, t);
          o.b.forEach(m => { const q = (w * 1.9 + m.a * .6180) % 1, s = m.a * 2.4 + w * 6; m.position.set(K.ULT.FR * .82 * q * pw, 2 - .7 * q + Math.sin(s) * .75 * q, Math.cos(s * 1.3) * .85 * q); m.scale.setScalar((.18 + .8 * q) * (.6 + .4 * pw)); m.material.opacity = .88 * (1 - q ** 2.2) * pw; });
        }
        else if (e.k === 'burn') puff('bn' + e.i + '|' + e.t, K.pos(this.race, this.res, e.i, Math.min(t, e.t + 1)) - 1.6, this.lat[e.i], (t - e.t) / 1.8, .5);
        else if (e.k === 'carrot' && t < e.t1 && alive(e.i)) { const o = get('cr' + e.w + '|' + e.at, 'aura'), w = t - e.t; set(o, X[e.i] - 1.5, this.lat[e.i]); o.b.forEach(m => { const q = (w * 3 + m.a * .37) % 1; m.material.color.set(m.a % 3 ? '#ff7a1a' : '#6fe06a'); m.position.set(-3.8 * q, .5 + (m.a % 5) * .42, ((m.a * 5) % 9 - 4) * .13); m.scale.x = .6 + q; m.material.opacity = .9 * (1 - q); }); puff('cp' + e.w + '|' + e.at, K.pos(this.race, this.res, e.i, e.t) + 1.6, this.lat[e.i], w / .9, .35); }
        else if (e.k === 'rip' && e.ok && t < e.t + K.ULT.BT && alive(e.i)) { const o = get('aura' + e.w, 'aura'), w = t - e.t; set(o, X[e.i] - 1.6, this.lat[e.i]); o.b.forEach(m => { const q = (w * 2.6 + m.a * .37) % 1; m.position.set(-3.4 * q, .5 + (m.a % 5) * .42, ((m.a * 5) % 9 - 4) * .13); m.scale.x = .5 + q; m.material.opacity = .85 * (1 - q); }); }
        else if (e.k === 'eat') puff('eat', K.pos(this.race, this.res, e.i, e.t), K.latAt(this.res, e.i, e.t), (t - e.t) / 3.6, 2.1);
        else if (e.k === 'quake' && t < e.t + 3) this.h.forEach((h, i) => { if (alive(i)) puff('q' + i, X[i], this.lat[i], (t - e.t - .3) / 2, .8); });
      }
      for (const [id, o] of this.fx) if (!seen.has(id)) { this.scene.remove(o); o.traverse(m => { m.geometry?.dispose(); if (m.material && m.material !== this.mat) m.material.dispose(); }); this.fx.delete(id); }
    }
    /* ---- ペンギン。投げても何も起きないが、馬に踏まれるとつぶれてボコボコになる。各端末の画面だけの飾り ---- */
    penguin() {
      const S = (a, b, d) => { const g = new T3.SphereGeometry(1, 18, 13); g.scale(a, b, d); return g; }, bx = (a, b, d) => new T3.BoxGeometry(a, b, d), m = p => new T3.Mesh(merge(p), this.mat), D = '#26282c', Wt = '#f4f6f7', O = '#eeb98a', G = new T3.Group(), B = new T3.Group(); G.add(B); G.B = B;
      B.add(m([[S(.47, .64, .52), D, [0, .74, 0]], [S(.40, .50, .44), Wt, [.12, .66, 0]], [S(.30, .24, .21), Wt, [.215, 1.0, .17]], [S(.30, .24, .21), Wt, [.215, 1.0, -.17]], [S(.12, .055, .11), O, [.52, .9, 0]], [S(.085, .035, .09), '#c98d5c', [.52, .862, 0]], ...[1, -1].flatMap(z => [[S(.2, .055, .13), O, [.14, .07, .2 * z]], [S(.1, .32, .05), D, [-.02, .72, .55 * z], [.5 * z, 0, .15]]])]));
      const eye = (z, q) => m([[S(.05, .115, .115), '#ffffff', [.47, 1.04, z]], [S(.035, .082, .082), '#7fa6cf', [.498, 1.04, z * .96]], [S(.03, .045, .045), '#111', [.518, 1.04, z * .95]], [S(.015, .018, .018), '#fff', [.545, 1.065, z * .95 + .02]]]);
      B.add(G.e1 = eye(.18), G.e2 = eye(-.18)); // ふだんの目
      // 踏まれたあと: ×の目、あざ、ばんそうこう、土の足あと、たんこぶ(踏まれた回数だけ増える)
      const cross = z => [[bx(.03, .2, .045), '#111', [.5, 1.04, z], [.8, 0, 0]], [bx(.03, .2, .045), '#111', [.5, 1.04, z], [-.8, 0, 0]]]; G.hurt = new T3.Group(); G.hurt.add(m([[S(.03, .15, .15), '#8d6aa6', [.475, 1.03, -.18]], ...cross(.18), ...cross(-.18), [bx(.03, .09, .3), '#e8b98c', [.545, .56, .1], [.6, 0, 0]], [bx(.03, .09, .3), '#e8b98c', [.548, .56, .1], [-.6, 0, 0]], [S(.03, .1, .075), '#8a6a45', [.515, .5, -.2]], [S(.03, .08, .06), '#8a6a45', [.47, .36, .22]]])); B.add(G.hurt);
      G.kob = [[-.02, 1.38, .1, .15], [.06, 1.33, -.19, .125], [-.06, 1.58, .09, .1]].map(([x, y, z, a]) => { const k = m([[S(a, a * 1.05, a), '#f08a92', [x, y, z]], [S(a * .5, a * .45, a * .5), '#fbc3c6', [x + a * .5, y + a * .6, z]]]); B.add(k); return k; });
      G.st = [0, 1, 2].map(() => { const q = new T3.Mesh(new T3.OctahedronGeometry(.1), new T3.MeshBasicMaterial({ color: '#ffe23a' })); G.add(q); return q; }); return G;
    }
    addPen(p) { // p: K.cleanPen を通したもの。時計がそろっていれば同じ場所、ずれていれば自分の画面の先頭から見た場所に落とす
      if (!this.res.sim || this.demo || this.rage !== null) return; const same = Math.abs(p.at - this.t - K.ULT.FLY) < 1.5, o = this.penguin(), s = same ? p.s : Math.max(1, this.lead + p.rs + this.penLead()), a = this.at(this.start + s, p.lat); o.scale.setScalar(1.35); this.scene.add(o);
      const q = this.at(this.start + s - 6, W + 9), from = this.mineW === p.w ? this.cam.position.clone().lerp(V(a.x, 0, a.z), .16) : V(q.x, 5, q.z); this.pens.push({ o, s, lat: p.lat, a, from, t0: this.t, at: this.t + K.ULT.FLY, hits: 0, ht: -99 });
      if (this.pens.length > 24) { const k = Math.max(0, this.pens.findIndex(x => x.hits)); this.dropPen(this.pens.splice(k, 1)[0]); } // 踏まれ終わったものから消す
    }
    penLead() { const i = this.rank[0]; return (K.pos(this.race, this.res, i, this.t) - K.pos(this.race, this.res, i, this.t - .5)) / .5 * K.ULT.FLY; } // 飛んでいる間に先頭の馬が進む距離
    /* ---- 親ペンギン。子が30羽踏まれると空から降ってきて、レースを止める。レースの時計は止めたまま、rage(秒)だけが進む ---- */
    startRage() {
      if (this.rage !== null) return; this.rage = 0; this.focus = -1; if (this.onFocus) this.onFocus(-1); if (this.ring) this.ring.visible = false; const o = this.mom = this.penguin(); o.hurt.visible = false; o.kob.concat(o.st).forEach(m => { m.visible = false; });
      const bx = (a, b, d) => new T3.BoxGeometry(a, b, d), sp = (a, b, d) => { const g = new T3.SphereGeometry(1, 16, 12); g.scale(a, b, d); return g; };
      o.B.add(new T3.Mesh(merge([1, -1].flatMap(z => [[bx(.07, .075, .3), '#15161a', [.53, 1.165, .17 * z], [-.5 * z, 0, 0]], [sp(.03, .055, .055), '#e01b24', [.522, 1.03, .17 * z]], [sp(.03, .022, .022), '#2a0000', [.545, 1.03, .17 * z]], [sp(.06, .05, .08), '#f0837f', [.45, .87, .27 * z]]])), this.mat)); // つり上がった眉、赤い目、赤くなったほお
      const ic = this.vein = new T3.Sprite(new T3.SpriteMaterial({ map: tex(128, 128, c => { c.strokeStyle = '#e01b24'; c.lineWidth = 15; c.lineCap = 'round'; for (let k = 0; k < 4; k++) { c.save(); c.translate(64, 64); c.rotate(k * Math.PI / 2); c.beginPath(); c.moveTo(14, 54); c.quadraticCurveTo(14, 14, 54, 14); c.stroke(); c.restore(); } }), depthTest: false })); ic.position.set(.35, 1.42, -.42); ic.renderOrder = 5; o.add(ic);
      const sh = this.momSh = new T3.Mesh(new T3.CircleGeometry(1, 32), new T3.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0, depthWrite: false })); sh.rotation.x = -Math.PI / 2; this.momA = this.at(this.start + this.lead + 11, W / 2 + 1); sh.position.set(this.momA.x, .07, this.momA.z); o.scale.setScalar(8); this.scene.add(o, sh);
    }
    rageStep(dt) {
      const r = this.rage += Math.min(dt, .1), a = this.momA, o = this.mom, hit = [1.7, 2.9, 3.5, 4.1], n = hit.filter(t => t <= r).length, w = n ? r - hit[n - 1] : 9; this.place(0);
      this.h.forEach((h, i) => { h.tag.visible = false; const k = w - .04 * (i % 4); if (k > 0 && k < .55) { h.G.position.y += 1.5 * Math.sin(Math.PI * k / .55); h.B.rotation.x += .22 * Math.sin(k * 20 + i); } }); // 着地のたびに、馬がはね上がる
      const nx = hit[n], up = n === 0 ? (r < 1.1 ? 70 : 70 * (1 - ((r - 1.1) / .6) ** 2)) : nx ? Math.max(0, Math.sin(Math.PI * Math.min(1, Math.max(0, (r - nx + .5) / .5)))) * 3.5 : 0, sq = n ? .3 * Math.exp(-w * 6) * Math.cos(w * 16) : 0;
      const d = 29, dir = V(a.ox + a.hx * .45, 0, a.oz + a.hz * .45).normalize(), z = K.ss(1.95, 2.3, r) * (1 - K.ss(2.75, 3, r)), D = lerp(d, 20, z), sk = n ? Math.exp(-w * 4.5) * .9 : 0, c = this.cam;
      c.position.set(a.x + dir.x * D + Math.sin(r * 53) * sk * .5, lerp(3.4, 7, z) + Math.sin(r * 41) * sk, a.z + dir.z * D); c.fov = 46; c.updateProjectionMatrix(); c.lookAt(a.x - a.hx * 2.5 * (1 - z), lerp(5.6, 7.2, z) + Math.sin(r * 47) * sk * .6, a.z - a.hz * 2.5 * (1 - z));
      o.position.set(a.x, up, a.z); o.rotation.y = Math.atan2(-(c.position.z - a.z), c.position.x - a.x); o.B.scale.set(1 + sq * .6, 1 - sq, 1 + sq * .6); o.B.rotation.set(.05 * Math.sin(r * 34) * (n ? 1 : 0), 0, z * -.12); this.vein.scale.setScalar(.36 + .07 * Math.sin(r * 16)); this.momSh.scale.setScalar(4.6 * (n ? 1 : K.ss(.1, 1.7, r)) + .01); this.momSh.material.opacity = .42 * (n ? 1 - up / 8 : K.ss(0, 1.6, r));
    }
        dropPen(p) { this.scene.remove(p.o); p.o.traverse(m => { m.geometry?.dispose(); if (m.material && m.material !== this.mat) m.material.dispose(); }); }
    penStep() {
      const t = this.t, X = this.x, P = this.penX || X; for (const p of this.pens) {
        const o = p.o, B = o.B, u = (t - p.t0) / K.ULT.FLY; o.rotation.y = Math.atan2(-(this.cam.position.z - p.a.z), this.cam.position.x - p.a.x);
        if (u < 1) { const q = p.from.clone().lerp(V(p.a.x, 0, p.a.z), Math.max(0, u)); o.position.set(q.x, q.y + Math.sin(Math.PI * u) * 5, q.z); B.position.y = 0; B.rotation.set(0, 0, 0); B.rotation.z = u * Math.PI * 4; B.scale.set(1, 1, 1); }
        else {
          o.position.set(p.a.x, 0, p.a.z); for (let i = 0; i < X.length; i++) if (!K.isGone(this.res, i, t) && Math.abs(this.lat[i] - p.lat) < 1.05 && (P[i] < p.s && X[i] >= p.s || !p.down && Math.abs(X[i] - p.s) < 1.6)) { p.hits++; p.ht = t; if (this.onPen) this.onPen(p); } p.down = true;
          const w = t - p.ht, flat = w < .28 ? 1 : Math.exp(-(w - .28) * 4) * Math.cos((w - .28) * 14), hop = p.hits ? 0 : Math.abs(Math.sin(t * 5 + p.s)); // ぺちゃんこ → ぶるぶる戻る
          const y = Math.max(.14, 1 - .84 * (p.hits ? flat : 0)), g = 1 + .55 * (p.hits ? Math.max(-.25, flat) : 0); B.scale.set(g, y, g); B.position.y = .12 * hop; B.rotation.set(p.hits ? .16 * Math.sin(t * 2.2 + p.s) : .08 * Math.sin(t * 5 + p.s), 0, p.hits ? -.1 : 0);
        }
        const hurt = p.hits > 0; o.hurt.visible = hurt; o.e1.visible = o.e2.visible = !hurt; o.kob.forEach((k, n) => { k.visible = p.hits > n; }); o.st.forEach((q, n) => { const a = t * 3.2 + n * 2.1; q.visible = hurt && t - p.ht > .4; q.position.set(Math.cos(a) * .55, 1.72 + .05 * Math.sin(a * 2), Math.sin(a) * .55); q.rotation.y = a * 2; });
      }
      this.penX = [...X];
    }
    setRes(res) { this.res = res; this.crossed = []; } // バナナが増えて結果が変わったとき
    /* 画面の点が指している芝の上の場所。{ s: スタートからのm, lat: 内ラチからのm } */
    ground(px, py) {
      const b = this.el.getBoundingClientRect(), v = V((px - b.left) / b.width * 2 - 1, 1 - (py - b.top) / b.height * 2, .5).unproject(this.cam).sub(this.cam.position).normalize(), c = this.cam.position; v.y = Math.min(v.y, -.035); const k = Math.min(110, c.y / -v.y), P = [c.x + v.x * k, c.z + v.z * k]; let best = null, bd = 1e9;
      for (let s = this.lead - 80; s <= this.lead + 60; s += .5) { const a = this.at(this.start + s, 9), d = Math.hypot(a.x - P[0], a.z - P[1]); if (d < bd) { bd = d; best = [s, 9 + (P[0] - a.x) * a.ox + (P[1] - a.z) * a.oz]; } }
      return { s: best[0], lat: Math.max(1.2, Math.min(W - 1.5, best[1])) };
    }
    aim(px, py, color = '#ffe11a') { // 狙っている場所に輪を出す。px がなければ消す
      if (!this.ring) return null; if (px === undefined) { this.ring.visible = false; return null; } const g = this.ground(px, py), a = this.at(this.start + g.s, g.lat); this.ring.visible = true; this.ring.material.color.set(color); this.ring.position.set(a.x, .06, a.z); return g;
    }
    camera(dt) {
      const x = this.x, rem = this.race.dist - this.lead, c = this.cam, asp = c.aspect, wide = asp < 1 ? 1 : .8;
      const top = this.rank.slice(0, 5), gap = x[this.rank[0]] - x[this.rank[4]];
      let mid = top.reduce((a, i) => a + x[i], 0) / 5, lat = top.reduce((a, i) => a + this.lat[i], 0) / 5, ty = 1.3;
      const P = { tv: [-1.45, .2, 24, 1], pack: [-.72, .1, 10.5, .5], top: [-Math.PI, .92, 34, 1] }[this.preset];
      let [yaw, pit, dist, gp] = P; dist = (dist + gap * gp * .7) * wide;
      if (this.preset === 'tv' && !this.demo && this.t < 3) { const w = 1 - K.ss(.7, 3, this.t); yaw = lerp(yaw, -.6, w); pit = lerp(pit, .17, w); mid = lerp(mid, 3.4, w); lat = lerp(lat, 3.8 + (K.N - 1) / 2 * GW, w); dist = lerp(dist, 25.5 * wide, w); } // スタートまでは、並んだゲートを前から映す
      let act = null; if (this.res.sim) { const mt = this.res.sim.log.find(e => e.k === 'met' && this.t > e.at - 3.2 && this.t < e.at + 3.4); if (mt && this.focus < 0 && rem > 150) { mid = this.t < mt.at ? lerp(mid, mt.s, .6) : mt.s; lat = mt.lat; dist = this.preset === 'top' ? 42 : (this.t < mt.at ? 38 : 30) * wide; if (this.preset !== 'top') { yaw = -1.2; pit = this.t < mt.at ? .06 : .1; } ty = this.t < mt.at ? 13 : 6; } // 隕石
        const gt = this.res.sim.log.find(e => e.k === 'gate'); if (gt && this.focus < 0 && this.t < 5 && this.t > K.ULT.STUCK - .3) { mid = 3; lat = 2 + gt.i * GW; dist = 15 * wide; yaw = -.62; pit = .2; } // 開かないゲート
        act = !mt && this.res.sim.log.find(e => e.k === 'wolf' && this.t > e.at - 4.5 && this.t < e.at + 2.4 && rem > 170); if (act && this.focus < 0) { const on = this.t < act.at, i = on ? this.rank.filter(z => !K.isGone(this.res, z, this.t)).pop() : act.i; mid = x[i] + (on ? 2.2 : -1); lat = this.lat[i]; dist = this.preset === 'top' ? 20 : 15; dist *= wide; yaw = this.preset === 'top' ? yaw : -1.15; } } // 狼が襲うところは、カメラが最後尾を映す
      if (this.focus >= 0) { mid = x[this.focus]; lat = this.lat[this.focus]; dist = this.preset === 'top' ? 24 : this.preset === 'tv' ? 13 : 8; dist *= wide; }
      // 中心の移動は滑らかに。ただし追従中の馬は必ず画面中央
      const f = Math.min(1, dt * 5); if (this.cx == null || dt >= 1) { this.cx = mid; this.cl = lat; this.cd = dist; } if (this.focus >= 0) { this.off = lerp(this.off || 0, 0, f); } else this.off = 0;
      this.cx = this.focus >= 0 ? lerp(this.cx, mid, Math.min(1, dt * 14)) : lerp(this.cx, mid, Math.min(1, dt * 8)); if (this.focus >= 0 && Math.abs(this.cx - mid) < 1.2) this.cx = mid; this.cl = lerp(this.cl, lat, f); this.cd = lerp(this.cd, dist, f);
      const a = this.at(this.start + this.cx, this.cl), head = Math.atan2(-a.hz, a.hx) , y = head + (yaw + this.dy) * this.v.dir, p = Math.max(.03, Math.min(1.45, pit + this.dp)), d = this.cd * this.zoom;
      const tgt = V(a.x, ty, a.z), pos = V(a.x + Math.cos(y) * Math.cos(p) * d, ty + Math.sin(p) * d, a.z - Math.sin(y) * Math.cos(p) * d);
      // スタンドに潜り込まないよう持ち上げる
      const sz = this.v.R + W + 11; if (pos.z > sz && Math.abs(pos.x) < this.v.L * .5) pos.y = Math.max(pos.y, (pos.z - sz) * 1.0 + 4);
      let hf = 44, look = tgt;
      const b = this.demo ? 0 : K.ss(140, 95, rem); this.slow = b >= 1;
      if (b > 0) { // ゴール線の真横に置いた固定カメラ。向かってくる馬群を見て、最後は真横で止まる
        const gp = this.at(this.fin, 19.3), gl = this.at(this.fin, 4.5), back = Math.max(0, rem) * K.ss(2, 14, rem), k = K.ss(0, 60, back);
        const gpos = V(gp.x, 2.7, gp.z), gt = V(gl.x - back * a.hx * 1, lerp(2.5, 1.6, k), lerp(gl.z, gl.z - 1.5, k));
        pos.lerp(gpos, b); look = tgt.clone().lerp(gt, b); hf = lerp(44, lerp(asp < 1 ? 50 : 62, 22, k), b);
        const pe = this.res.sim && this.res.sim.log.find(e => e.k === 'pit'); if (pe) { const w = K.ss(pe.t - .55, pe.t - .1, this.t) * (1 - K.ss(pe.t + 1.15, pe.t + 1.8, this.t)); if (w > 0) { const q = this.at(this.start + pe.s + 1.5, pe.lat); look.lerp(V(q.x, .9, q.z), w); hf = lerp(hf, 17, w); } } // 落とし穴
      }
      const qk = this.res.sim && this.res.sim.log.find(e => e.k === 'quake' && this.t > e.t && this.t < e.t + 5); if (qk) { const a = .55 * (1 - (this.t - qk.t) / 5); pos.y += Math.sin(this.t * 41) * a; pos.x += Math.sin(this.t * 53) * a; look = look.clone(); look.y += Math.sin(this.t * 47) * a * .8; } // 地震の揺れ
      c.position.copy(pos); c.lookAt(look);
      const t = Math.tan(hf * Math.PI / 360); c.fov = Math.min(80, 2 * Math.atan(asp < 1.25 ? t / asp : t / 1.25 * .95) * 180 / Math.PI); c.updateProjectionMatrix();
    }
    rate() { // 再生速度。ゴール前は通常の約0.16倍まで落とす
      if (this.demo) return 1.1; if (this.hold > 0) return 0; // 発走前のファンファーレの間
      return K.playRate(this.race, this.res, this.k, this.lead, this.t);
    }
    step(dt) {
      if (this.pad) return this.padStep(dt); if (this.rage !== null) return this.rageStep(dt);
      this.hold = Math.max(0, this.hold - dt);
      this.t += dt * this.rate(); this.place(dt * this.rate() / 1.7); this.camera(dt);
      this.gateStep();
      const ty = 1; this.h.forEach((h, i) => { const s = Math.min(2.2, Math.max(.8, h.G.position.distanceTo(this.cam.position) * .042)) * (h.mine ? 1.15 : .9) * ty; h.tag.scale.set(s, s * 1.25, 1); h.tag.position.y = 2.65 + s * .62; h.tag.visible = !this.demo && ['', 'gate'].includes(K.goneBy(this.res, i, this.t)); h.tag.material.opacity = this.focus < 0 || this.h[this.focus] === h ? 1 : .35; });
      const o = this.res.order; while (this.crossed.length < K.FIN(this.res) && this.t >= this.res.T[o[this.crossed.length] - 1]) this.crossed.push(o[this.crossed.length]);
    }
    play(onFrame) { this.onFrame = onFrame; this.on = true; this.last = 0; cancelAnimationFrame(this.raf); this.raf = requestAnimationFrame(this.loop); }
    stop() { this.on = false; cancelAnimationFrame(this.raf); }
    loop(now) {
      if (!this.on) return; if (this.pad && this.last && now - this.last < 31) { this.raf = requestAnimationFrame(this.loop); return; } // パドックは毎秒30コマで電池を節約
      const dt = this.last ? Math.min(.05, (now - this.last) / 1000) : .016; this.last = now;
      if (this.pause) { this.r.render(this.scene, this.cam); this.raf = requestAnimationFrame(this.loop); return; }
      // 端末が追いつかないときは、画面の細かさを一段ずつ下げて滑らかさを保つ
      if (!this.pad && now - (this.chk || 0) > 1500) { const f = this.fr || 0, px = this.r.getPixelRatio(); if (this.chk && f && f < 48 && now - this.chk < 2500 && px > 1.1) { this.r.setPixelRatio(Math.max(1.1, px - .3)); this.size(); } this.chk = now; this.fr = 0; } this.fr = (this.fr || 0) + 1;
      this.step(dt); this.r.render(this.scene, this.cam); this.raf = requestAnimationFrame(this.loop); this.onFrame?.(dt);
    }
    bindTouch() {
      const e = this.el, pt = new Map(); let sx, sy, moved, gap; e.style.touchAction = 'none';
      e.addEventListener('pointerdown', v => { e.setPointerCapture?.(v.pointerId); pt.set(v.pointerId, [v.clientX, v.clientY]); if (pt.size === 1) { sx = v.clientX; sy = v.clientY; moved = false; } else { moved = true; gap = 0; } });
      e.addEventListener('pointermove', v => {
        const p = pt.get(v.pointerId); if (!p) return; const dx = v.clientX - p[0], dy = v.clientY - p[1]; pt.set(v.pointerId, [v.clientX, v.clientY]);
        if (pt.size === 1) { if (Math.hypot(v.clientX - sx, v.clientY - sy) > 8) moved = true; if (moved && !this.slow) { this.dy -= dx * .008 * (this.v?.dir || 1) * (this.v?.dir || 1); this.dp += dy * .006; this.dp = Math.max(-1, Math.min(1.4, this.dp)); } }
        else { const [a, b] = [...pt.values()], g = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap && !this.slow) this.setZoom(this.zoom * gap / g); gap = g; }
      });
      const up = v => { if (!pt.delete(v.pointerId)) return; if (!moved && v.type === 'pointerup' && pt.size === 0) this.tap(v.clientX, v.clientY); };
      e.addEventListener('pointerup', up); e.addEventListener('pointercancel', up);
      e.addEventListener('wheel', v => { v.preventDefault(); if (!this.slow) this.setZoom(this.zoom * (1 + v.deltaY * .001)); }, { passive: false });
    }
    setZoom(z) { this.zoom = Math.max(.45, Math.min(2.6, z)); }
    screen(i) { const r = this.el.getBoundingClientRect(), p = this.h[i].G.position.clone().setY(1.5).project(this.cam); return p.z > 1 ? null : [r.left + (p.x + 1) / 2 * r.width, r.top + (1 - p.y) / 2 * r.height]; }
    tap(x, y) {
      if (this.slow || this.demo || !this.h) return; let best = -1, bd = 52;
      for (let i = 0; i < K.N; i++) { const p = this.screen(i); if (!p) continue; const d = Math.hypot(p[0] - x, (p[1] - y) * .8); if (d < bd) { bd = d; best = i; } }
      if (best >= 0) this.setFocus(best === this.focus ? -1 : best);
    }
    setFocus(i) { this.focus = i; this.onFocus?.(i); }
  }
  window.Race3D = Race3D; window.WAKU = WAKU; window.WAKU_INK = INK;
})();
