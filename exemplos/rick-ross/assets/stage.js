/* Palco 3D low-poly de "Devil in a New Dress" (verso do Rick Ross). Tudo e funcao do tempo t. */
(function () {
  const W = 1080, H = 1920;
  const T = window.TEMPOS;
  const B = T.batidas;
  const canvas = document.getElementById("stage");
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(1);
  renderer.setSize(W, H, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, W / H, 0.03, 300);
  const FONT = '"Nunito", "Arial Rounded MT Bold", "Arial Black", Arial, sans-serif';

  // ---------- utilidades ----------
  const PI = Math.PI;
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const lerp = (a, b, u) => a + (b - a) * u;
  const ss = (a, b, x) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
  const eIO = (u) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);
  const eOut = (u) => 1 - Math.pow(1 - u, 3);
  const eBack = (u) => { const c = 1.9; return 1 + (c + 1) * Math.pow(u - 1, 3) + c * Math.pow(u - 1, 2); };
  const hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  const mats = {};
  function M(color, o) {
    const k = color + (o ? JSON.stringify(o) : "");
    if (!mats[k]) mats[k] = new THREE.MeshLambertMaterial(Object.assign({ color, flatShading: true }, o || {}));
    return mats[k];
  }
  const U = (color, o) => new THREE.MeshLambertMaterial(Object.assign({ color, flatShading: true }, o || {}));
  function grp(parent, x = 0, y = 0, z = 0) { const g = new THREE.Group(); g.position.set(x, y, z); if (parent) parent.add(g); return g; }
  function mesh(geo, mat, x, y, z, parent) { const m = new THREE.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0); if (parent) parent.add(m); return m; }
  const box = (w, h, d, c, x, y, z, p, o) => mesh(new THREE.BoxGeometry(w, h, d), typeof c === "string" ? M(c, o) : c, x, y, z, p);
  const cyl = (rt, rb, h, seg, c, x, y, z, p, o) => mesh(new THREE.CylinderGeometry(rt, rb, h, seg), typeof c === "string" ? M(c, o) : c, x, y, z, p);
  const sph = (r, c, x, y, z, p, d = 1) => mesh(new THREE.IcosahedronGeometry(r, d), typeof c === "string" ? M(c) : c, x, y, z, p);
  const basic = (o) => new THREE.MeshBasicMaterial(o);
  function canvasTex(w, h, draw) {
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    const ctx = c.getContext("2d"); draw(ctx, w, h);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    return { tex, c, ctx };
  }
  function plane(w, h, pw, ph, draw, parent, o) {
    const ct = canvasTex(pw, ph, draw);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), basic(Object.assign({ map: ct.tex, transparent: true }, o || {})));
    if (parent) parent.add(m);
    m.userData.ct = ct; m.userData.draw = draw;
    return m;
  }
  function redraw(m) { const { ctx, c, tex } = m.userData.ct; ctx.clearRect(0, 0, c.width, c.height); m.userData.draw(ctx, c.width, c.height); tex.needsUpdate = true; }
  function rrect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  function text(ctx, s, x, y, size, color, weight = 900) { ctx.font = `${weight} ${size}px ${FONT}`; ctx.fillStyle = color; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(s, x, y); }
  const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler();
  function wpos(obj, off) { obj.updateWorldMatrix(true, false); const v = new THREE.Vector3(...(off || [0, 0, 0])); return obj.localToWorld(v); }
  function upright(obj, tx = 0, tz = 0, ty = 0) { obj.parent.updateWorldMatrix(true, false); obj.parent.getWorldQuaternion(_q); _q.invert(); _e.set(tx, ty, tz); _q2.setFromEuler(_e); obj.quaternion.copy(_q).multiply(_q2); }
  function bridge(m, A, Bp, r) { // cilindro (altura 1, eixo y) entre dois pontos do mundo
    const mid = A.clone().add(Bp).multiplyScalar(0.5); const d = Bp.clone().sub(A); const L = d.length();
    m.parent.updateWorldMatrix(true, false);
    const inv = new THREE.Matrix4().copy(m.parent.matrixWorld).invert();
    m.position.copy(mid.applyMatrix4(inv));
    _q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    m.parent.getWorldQuaternion(_q2); _q2.invert();
    m.quaternion.copy(_q2.multiply(_q));
    const ps = new THREE.Vector3(); m.parent.getWorldScale(ps);
    m.scale.set(r / ps.x, L / ps.y, r / ps.z);
  }
  // ---- IK de 2 ossos (braco desenhado por malhas soltas presas a raiz do personagem) ----
  const IKS = [];
  function makeIK(P, side, o2) {
    const o = P.o; o2 = o2 || {};
    const k = { P, side, arm: side === 1 ? P.armL : P.armR };
    k.up = cyl(1, 1, 1, 6, o.sleeve || o.top, 0, 0, 0, P.root);
    k.fa = cyl(1, 1, 1, 6, o.forearm || o.sleeve || o.top, 0, 0, 0, P.root);
    k.shS = sph(0.09, o.sleeve || o.top, 0, 0, 0, P.root, 0);
    k.elS = sph(0.078, o.forearm || o.sleeve || o.top, 0, 0, 0, P.root, 0);
    k.hand = sph(0.068, o.skin, 0, 0, 0, P.root, 0); k.hand.scale.set(0.95, 1.1, 0.85);
    k.cuff = o.trim ? cyl(1, 1, 1, 6, o.trim, 0, 0, 0, P.root) : null;
    k.parts = [k.up, k.fa, k.shS, k.elS, k.hand].concat(k.cuff ? [k.cuff] : []);
    k.parts.forEach((m) => (m.visible = false));
    IKS.push(k); return k;
  }
  function ik(k, target, pole, opt) {
    opt = opt || {};
    const s = k.P.root.scale.x;
    const S = wpos(k.arm.sh);
    const a = 0.3 * s, b = 0.33 * s;
    const d = target.clone().sub(S); let L = d.length(); L = clamp(L, Math.abs(a - b) + 1e-3, a + b - 1e-3);
    const n = d.normalize();
    const q = pole.clone().sub(n.clone().multiplyScalar(pole.dot(n))).normalize();
    const ca = (a * a + L * L - b * b) / (2 * a * L), sa = Math.sqrt(Math.max(0, 1 - ca * ca));
    const E = S.clone().add(n.clone().multiplyScalar(a * ca)).add(q.clone().multiplyScalar(a * sa));
    const Tt = S.clone().add(n.clone().multiplyScalar(L));
    k.arm.sh.visible = false;
    k.parts.forEach((m) => (m.visible = true));
    bridge(k.up, S, E, 0.08 * s); bridge(k.fa, E, Tt, 0.07 * s);
    const loc = (v) => k.P.root.worldToLocal(v.clone());
    k.shS.position.copy(loc(S)); k.elS.position.copy(loc(E));
    const dir = Tt.clone().sub(E).normalize();
    if (k.cuff) { bridge(k.cuff, Tt.clone().sub(dir.clone().multiplyScalar(0.07 * s)), Tt.clone().sub(dir.clone().multiplyScalar(0.02 * s)), 0.074 * s); }
    k.hand.position.copy(loc(Tt.clone().add(dir.clone().multiplyScalar(0.045 * s))));
    k.hand.visible = !opt.noHand;
    return { S, E, T: Tt, dir };
  }
  let curT = 0;
  function cam(keys, t) {
    if (t <= keys[0].t) return keys[0];
    for (let i = 0; i < keys.length - 1; i++) {
      const a = keys[i], b = keys[i + 1];
      if (t <= b.t) { const u = (b.e || eIO)((t - a.t) / (b.t - a.t)); return { p: a.p.map((v, j) => lerp(v, b.p[j], u)), l: a.l.map((v, j) => lerp(v, b.l[j], u)), fov: lerp(a.fov, b.fov, u) }; }
    }
    return keys[keys.length - 1];
  }
  const blinkAt = (t, seed) => { const p = (t + seed * 1.73) % 3.3; return p < 0.14 ? Math.sin((p / 0.14) * PI) : 0; };
  function talk(t, k = 1) {
    for (const w of T.palavras) {
      if (t >= w.start && t < w.end + 0.04) {
        const d = Math.max(0.08, w.end - w.start); const n = Math.max(1, Math.round(d / 0.17));
        const ph = ((t - w.start) / d) * n; return (0.18 + 0.62 * Math.abs(Math.sin(PI * ph))) * k;
      }
    }
    return 0.04;
  }

  const C = {
    chain: "#f0c14e", tear: "#7fe8ff", mouth: "#3a1016", eye: "#f7f3ec", pupil: "#1b1115", brow: "#191012",
    beanie: "#18161d", grey: "#d2ceda", glasses: "#2b1a12",
  };
  // ---------- personagem ----------
  function makePerson(o) {
    const P = { o, extras: {} };
    const root = grp(scene); P.root = root; root.scale.setScalar(o.scale || 0.85);
    const shadow = mesh(new THREE.CircleGeometry(0.42, 18), basic({ color: 0x0b0618, transparent: true, opacity: 0.28, depthWrite: false }), 0, 0.012, 0.03, root);
    shadow.rotation.x = -PI / 2; P.shadow = shadow;
    const hips = grp(root, 0, 0.95, 0); P.hips = hips;
    const bw = o.bulk || 1, rb = Math.sqrt(bw);
    box(0.37 * bw, 0.17, 0.25 * bw, o.pants, 0, 0, 0, hips);
    const leg = (side) => {
      const hip = grp(hips, side * 0.1 * bw, -0.02, 0);
      cyl(0.088 * bw, 0.074 * rb, 0.46, 6, o.thigh || o.pants, 0, -0.22, 0, hip);
      const knee = grp(hip, 0, -0.44, 0);
      cyl(0.074 * rb, 0.062 * rb, 0.43, 6, o.shin || o.pants, 0, -0.21, 0, knee);
      const foot = grp(knee, 0, -0.42, 0);
      box(0.135, 0.09, 0.27, o.shoes, 0, 0, 0.05, foot);
      box(0.145, 0.035, 0.285, o.sole || "#cfd0da", 0, -0.05, 0.05, foot);
      return { hip, knee, foot };
    };
    P.legL = leg(1); P.legR = leg(-1);
    const spine = grp(hips, 0, 0, 0); P.spine = spine;
    const torso = cyl(0.25, 0.215, 0.56, 8, o.top, 0, 0.3, 0, spine); torso.scale.z = 0.74; P.torso = torso;
    if (o.bulk) { torso.scale.set(1.3, 1, 0.92); const bl = sph(0.26, o.top, 0, 0.17, 0.07, spine, 1); bl.scale.set(1.32, 1.05, 1.0); P.belly = bl; }
    if (o.trim) {
      const wb = cyl(0.222, 0.222, 0.07, 8, o.trim, 0, 0.04, 0, spine); wb.scale.z = 0.76;
      const col = mesh(new THREE.TorusGeometry(0.12, 0.04, 5, 10), M(o.trim), 0, 0.575, 0, spine); col.rotation.x = PI / 2;
      box(0.014, 0.5, 0.012, "#c9c2c8", 0, 0.31, 0.172, spine).rotation.x = -0.07;
    }
    if (o.chain) {
      const ch = mesh(new THREE.TorusGeometry(0.135, 0.011, 4, 20), M(C.chain, { emissive: "#5a3a00" }), 0, 0.5, 0.06, spine);
      ch.rotation.x = PI / 2 - 0.62; ch.scale.set(0.95, 1.25, 1);
      sph(0.022, M(C.chain, { emissive: "#6a4500" }), 0, 0.39, 0.165, spine, 0);
    }
    if (o.coat) {
      const sk = mesh(new THREE.CylinderGeometry(0.235, 0.3, 0.5, 8, 1, true), M(o.top, { side: THREE.DoubleSide }), 0, -0.2, 0, spine); sk.scale.z = 0.8;
      const st = mesh(new THREE.TorusGeometry(0.13, 0.013, 4, 14), M("#323849"), 0, 0.5, 0.04, spine); st.rotation.x = PI / 2 - 0.5; st.scale.set(1, 1.4, 1);
      box(0.11, 0.05, 0.01, "#4f7be0", 0.12, 0.42, 0.18, spine);
    }
    if (o.skirt) { const sk = cyl(0.2, 0.33, 0.56, 8, o.skirt, 0, -0.27, 0, hips); sk.scale.z = 0.85; }
    if (o.shorts) { const sk = cyl(0.205, 0.25, 0.3, 8, o.shorts, 0, -0.12, 0, hips); sk.scale.z = 0.8; }
    if (o.number) {
      const num = plane(0.26, 0.24, 256, 236, (ctx, w, h) => { text(ctx, o.number, w / 2, h / 2 + 6, 190, "#f2c14e"); }, spine);
      num.position.set(0, 0.32, 0.18); num.userData.redraw = true; P.extras.number = num;
    }
    const arm = (side) => {
      const sh = grp(spine, side * 0.29 * (o.bulk ? 1.24 : 1), 0.5, 0);
      sph(0.09 * rb, o.sleeve || o.top, 0, -0.01, 0, sh, 0);
      cyl(0.085 * rb, 0.074 * rb, 0.32, 6, o.sleeve || o.top, 0, -0.15, 0, sh);
      const el = grp(sh, 0, -0.3, 0);
      const fa = cyl(0.075 * rb, 0.066 * rb, 0.29, 6, o.forearm || o.sleeve || o.top, 0, -0.13, 0, el);
      if (o.trim) cyl(0.072, 0.072, 0.05, 6, o.trim, 0, -0.27, 0, el);
      const hand = grp(el, 0, -0.33, 0);
      const palm = sph(0.068, o.skin, 0, 0, 0.005, hand, 0); palm.scale.set(0.9, 1.15, 0.8);
      const thumb = cyl(0.02, 0.018, 0.07, 4, o.skin, -side * 0.0 + 0, -0.01, 0.055, hand); thumb.rotation.x = 0.9;
      return { sh, el, hand, fa, palm };
    };
    P.armL = arm(1); P.armR = arm(-1);
    const neck = grp(spine, 0, 0.58, 0); P.neck = neck;
    cyl(0.07 * bw, 0.08 * bw, 0.13, 6, o.skin, 0, 0.04, 0, neck);
    const head = grp(neck, 0, 0.27, 0); P.head = head; head.scale.setScalar(o.headScale || 1);
    const skull = sph(0.24, o.skin, 0, 0, 0, head, 1); skull.scale.set(1, 1.06, 0.95);
    const ear = (s) => { const e = sph(0.05, o.skin, s * 0.232, -0.01, -0.01, head, 0); e.scale.set(0.5, 1, 0.8); };
    ear(1); ear(-1);
    const nose = mesh(new THREE.ConeGeometry(0.036, 0.085, 4), M(o.skinDark || o.skin), 0, -0.035, 0.215, head); nose.rotation.x = PI / 2;
    // olhos
    const F = { eyes: {} };
    for (const s of [1, -1]) {
      const g = grp(head, s * 0.088, 0.02, 0.198);
      const sc = sph(0.05, C.eye, 0, 0, 0, g, 1); sc.scale.set(1, 1.2, 0.5);
      const pu = sph(0.028, C.pupil, 0, -0.004, 0.02, g, 1); pu.scale.set(1, 1.2, 0.55);
      const lid = box(0.125, 0.14, 0.035, o.skin, s * 0.088, 0, 0.214, head);
      const lash = box(0.1, 0.014, 0.02, C.brow, s * 0.088, -0.005, 0.226, head);
      const brow = box(0.095, 0.024, 0.03, o.browColor || C.brow, s * 0.088, 0.112, 0.222, head);
      F.eyes[s] = { g, pu, lid, lash, brow };
    }
    F.mo = sph(0.055, C.mouth, 0, -0.12, 0.196, head, 1);
    F.smile = mesh(new THREE.TorusGeometry(0.05, 0.012, 4, 10, PI), M(C.mouth), 0, -0.1, 0.212, head);
    F.line = box(0.075, 0.013, 0.02, C.mouth, 0, -0.118, 0.212, head);
    // dentes cerrados (esforco)
    F.teeth = grp(head, 0, -0.118, 0.205);
    box(0.105, 0.05, 0.03, C.mouth, 0, 0, 0, F.teeth);
    box(0.092, 0.036, 0.02, "#f4f0e6", 0, 0, 0.012, F.teeth);
    box(0.094, 0.005, 0.024, "#6a5a50", 0, 0, 0.013, F.teeth);
    for (const x of [-0.03, 0, 0.03]) box(0.004, 0.036, 0.024, "#b8aea0", x, 0, 0.013, F.teeth);
    F.teeth.visible = false;
    // rugas de aperto ao lado dos olhos
    F.squint = [];
    for (const s of [1, -1]) for (const k of [0, 1]) { const r = box(0.05, 0.009, 0.012, C.brow, s * 0.17, 0.035 - k * 0.04, 0.17, head); r.rotation.z = s * (k ? -0.45 : 0.35); r.rotation.y = s * 0.6; r.visible = false; F.squint.push(r); }
    F.tears = {};
    for (const s of [1, -1]) {
      const st = box(0.02, 1, 0.012, C.tear, s * 0.1, 0, 0.205, head, { emissive: "#1d6c80" });
      const dr = sph(0.022, M(C.tear, { emissive: "#2a90aa" }), s * 0.1, -0.1, 0.21, head, 0); dr.scale.set(0.9, 1.3, 0.7);
      F.tears[s] = { st, dr };
    }
    P.face = F;
    // cabelo / cabeca
    if (o.hair === "beanie") {
      const bg = grp(head, 0, 0.03, -0.012); bg.rotation.x = -0.13;
      const cap = mesh(new THREE.SphereGeometry(0.262, 9, 6, 0, 2 * PI, 0, 0.37 * PI), M(C.beanie), 0, 0, 0, bg); cap.scale.set(1, 1.22, 1);
      cyl(0.248, 0.248, 0.08, 9, "#211e27", 0, 0.135, 0, bg);
      box(0.06, 0.04, 0.012, "#701a31", 0.13, 0.135, 0.236, bg).rotation.y = 0.5;
    } else if (o.hair === "granny") {
      const hm = U(o.hairColor || C.grey); P.hairMat = hm;
      const cap = mesh(new THREE.SphereGeometry(0.258, 9, 6, 0, 2 * PI, 0, 0.34 * PI), hm, 0, 0.02, -0.03, head); cap.scale.set(1.03, 1.12, 1.05);
      sph(0.225, hm, 0, 0.0, -0.085, head, 1);
      sph(0.11, hm, 0, 0.2, -0.19, head, 1);
      if (o.streaks) { // fios grisalhos sobre o cabelo escuro
        for (let i = 0; i < 5; i++) { const a = -0.9 + i * 0.45; const st = mesh(new THREE.TorusGeometry(0.272, 0.016, 3, 12, 1.4), M(o.streaks), 0, 0.02, -0.03, head); st.rotation.set(0, PI / 2 + a * 0.5, 0.35); st.rotation.order = "YXZ"; st.rotation.x = -0.1 + a * 0.12; st.scale.set(1.03, 1.12, 1.05); }
        const bs = mesh(new THREE.TorusGeometry(0.11, 0.017, 3, 10, 2.4), M(o.streaks), 0, 0.2, -0.19, head); bs.rotation.set(0.6, 0.3, 0);
      }
    } else if (o.hair === "afro") {
      sph(0.3, o.hairColor || "#1d1416", 0, 0.12, -0.11, head, 1);
    } else if (o.hair === "short") {
      const cap = mesh(new THREE.SphereGeometry(0.25, 9, 6, 0, 2 * PI, 0, 0.36 * PI), M(o.hairColor || "#1c1517"), 0, 0.02, -0.02, head); cap.scale.set(1.02, 1.1, 1.03);
      sph(0.215, o.hairColor || "#1c1517", 0, 0.0, -0.07, head, 1);
    } else if (o.hair === "long") {
      const cap = mesh(new THREE.SphereGeometry(0.258, 9, 6, 0, 2 * PI, 0, 0.36 * PI), M(o.hairColor || "#2a1a14"), 0, 0.02, -0.02, head); cap.scale.set(1.04, 1.12, 1.05);
      box(0.46, 0.5, 0.18, o.hairColor || "#2a1a14", 0, -0.12, -0.14, head);
    } else if (o.hair === "cap") {
      const cap = mesh(new THREE.SphereGeometry(0.255, 9, 6, 0, 2 * PI, 0, 0.42 * PI), M(o.hairColor || "#2c5a8c"), 0, 0.03, -0.01, head); cap.scale.set(1.02, 1.05, 1.02);
      const bill = box(0.26, 0.025, 0.16, o.hairColor || "#2c5a8c", 0, 0.1, 0.26, head); bill.rotation.x = 0.15;
    }
    if (o.beard) { const b = box(0.24, 0.12, 0.09, o.beard, 0, -0.16, 0.15, head); b.rotation.x = -0.25; F.mo.position.z = 0.22; F.smile.position.z = 0.23; F.line.position.z = 0.235; }
    if (o.glasses) {
      for (const s of [1, -1]) { mesh(new THREE.TorusGeometry(0.06, 0.009, 4, 12), M(C.glasses), s * 0.088, 0.02, 0.245, head); box(0.012, 0.012, 0.22, C.glasses, s * 0.23, 0.03, 0.13, head); }
      box(0.06, 0.01, 0.01, C.glasses, 0, 0.035, 0.248, head);
    }
    pose(P, {});
    return P;
  }
  function setFace(P, f) {
    f = Object.assign({ blink: 0, lid: 0.3, mouth: 0, smile: 0, brow: 0.2, browY: 0, browL: 0, lookX: 0, lookY: 0, tears: 0, closed: 0, t: 0, teeth: 0, wide: 0, squint: 0 }, f);
    const F = P.face;
    const shut = Math.max(f.blink, f.closed);
    F.squint.forEach((r) => (r.visible = f.squint > 0.3));
    for (const s of [1, -1]) {
      const e = F.eyes[s];
      e.g.scale.set(1 + 0.3 * f.wide, Math.max(0.12, 1 - shut) * (1 + 0.35 * f.wide), 1);
      e.pu.position.x = f.lookX * 0.017; e.pu.position.y = -0.004 + f.lookY * 0.018;
      const lid = Math.max(f.lid, shut);
      e.lid.position.y = 0.088 - lid * 0.115 + 0.07;
      e.lash.visible = shut > 0.6;
      e.brow.position.y = 0.112 + f.browY + (s === 1 ? f.browL : 0) - f.lid * 0.012;
      e.brow.rotation.z = -s * f.brow;
      const T0 = F.tears[s];
      const on = f.tears > 0.01;
      T0.st.visible = on; T0.dr.visible = on;
      if (on) {
        const len = 0.03 + 0.13 * f.tears;
        T0.st.scale.y = len; T0.st.position.y = -0.03 - len / 2;
        const ph = ((f.t * 0.9 + (s > 0 ? 0 : 0.45)) % 1);
        T0.dr.position.y = -0.04 - len * (0.3 + 0.7 * ph);
      }
    }
    const open = f.mouth;
    F.mo.visible = open > 0.07;
    F.mo.scale.set(1 + 0.15 * Math.max(0, f.smile), clamp(open, 0.12, 1) * 0.85, 0.45);
    F.smile.visible = !F.mo.visible && Math.abs(f.smile) > 0.12;
    F.smile.rotation.z = f.smile > 0 ? PI : 0;
    F.smile.scale.set(1, Math.abs(f.smile) * 0.9 + 0.1, 1);
    F.smile.position.y = f.smile > 0 ? -0.085 : -0.15;
    F.line.visible = !F.mo.visible && !F.smile.visible;
    F.teeth.visible = f.teeth > 0.3;
    if (F.teeth.visible) { F.mo.visible = F.smile.visible = F.line.visible = false; F.teeth.scale.set(1 + 0.15 * f.teeth, 0.8 + 0.4 * f.teeth, 1); }
  }
  function pose(P, p) {
    P.root.position.set(p.x || 0, p.y || 0, p.z || 0);
    P.root.rotation.set(p.rx || 0, p.ry || 0, p.rz || 0);
    P.hips.position.y = 0.95 + (p.hipY || 0);
    P.hips.rotation.set(p.hipRx || 0, 0, 0);
    P.spine.rotation.set(p.sx || 0, p.sy || 0, p.sz || 0);
    P.neck.rotation.set(p.hx || 0, p.hy || 0, p.hz || 0);
    P.armL.sh.rotation.set(p.lsx || 0, p.lsy || 0, p.lsz == null ? 0.1 : p.lsz);
    P.armL.el.rotation.set(p.lex || 0, p.ley || 0, 0);
    P.armR.sh.rotation.set(p.rsx || 0, p.rsy || 0, p.rsz == null ? -0.1 : p.rsz);
    P.armR.el.rotation.set(p.rex || 0, p.rey || 0, 0);
    P.armL.hand.rotation.set(p.lhx || 0, p.lhy || 0, p.lhz || 0);
    P.armR.hand.rotation.set(p.rhx || 0, p.rhy || 0, p.rhz || 0);
    P.legL.hip.rotation.set(p.llx || 0, 0, p.llz || 0);
    P.legL.knee.rotation.set(p.lkx || 0, 0, 0);
    P.legR.hip.rotation.set(p.rlx || 0, 0, p.rlz || 0);
    P.legR.knee.rotation.set(p.rkx || 0, 0, 0);
    P.legL.foot.rotation.set(p.lfx || 0, 0, 0);
    P.legR.foot.rotation.set(p.rfx || 0, 0, 0);
    P.shadow.visible = p.shadow !== false;
    setFace(P, p.face || {});
  }
  const SIT = { hipY: -0.42, llx: -1.5, lkx: 1.5, rlx: -1.5, rkx: 1.5, lfx: 0.0, rfx: 0.0 };
  // ---------- luzes ----------
  function lights(parent, sky, ground, hi, key, ki, kp, extra) {
    parent.add(new THREE.HemisphereLight(sky, ground, hi));
    const d = new THREE.DirectionalLight(key, ki); d.position.set(...kp); parent.add(d); parent.add(d.target);
    if (extra) { const d2 = new THREE.DirectionalLight(extra[0], extra[1]); d2.position.set(...extra[2]); parent.add(d2); parent.add(d2.target); }
  }
  // ================= DEVIL IN A NEW DRESS =================
  const GOLD = M("#f0c14e", { emissive: "#6a4500" });
  const LAV = "#b9a0ea";
  const RED = "#c3122d";
  const nearest = (a) => a;

  // ---------- protagonista corpulento (original, inspirado no visual do Rick Ross) ----------
  function makeBoss(o) {
    o = Object.assign({ skin: "#7a4a2c", skinDark: "#5e3820", top: "#25222e", pants: "#1d1b25", shoes: LAV, sole: "#8f7bc9",
      bulk: 1.3, scale: 0.92, headScale: 1.04, browColor: "#120c0c", tux: true }, o || {});
    const P = makePerson(o);
    const sp = P.spine, hd = P.head;
    if (o.tux) {
      const shirt = box(0.13, 0.25, 0.02, "#f4f1ea", 0, 0.45, 0.222, sp); shirt.rotation.x = -0.08;
      for (const s of [1, -1]) { const lp = box(0.075, 0.27, 0.02, "#4a4560", s * 0.085, 0.44, 0.226, sp, { emissive: "#120f1c" }); lp.rotation.z = s * 0.28; lp.rotation.x = -0.08; }
      const bt = grp(sp, 0, 0.555, 0.232);
      for (const s of [1, -1]) { const w = mesh(new THREE.ConeGeometry(0.035, 0.07, 4), M("#08080b"), s * 0.034, 0, 0, bt); w.rotation.z = s * PI / 2; }
      sph(0.016, "#08080b", 0, 0, 0.004, bt, 0);
      box(0.05, 0.035, 0.012, LAV, 0.2, 0.47, 0.225, sp, { emissive: "#2a1a50" }); // lenco de bolso lavanda
      for (const y of [0.27, 0.15]) sph(0.014, "#2c2836", 0, y, 0.322, sp, 0);
    }
    if (o.tee) { box(0.2, 0.05, 0.02, "#d8d2c6", 0, 0.56, 0.2, sp); }
    // correntes de ouro grossas
    const ch1 = mesh(new THREE.TorusGeometry(0.17, 0.02, 4, 22), GOLD, 0, 0.47, 0.1, sp); ch1.rotation.x = PI / 2 - 0.75; ch1.scale.set(0.95, 1.2, 1);
    const ch2 = mesh(new THREE.TorusGeometry(0.22, 0.016, 4, 22), GOLD, 0, 0.42, 0.11, sp); ch2.rotation.x = PI / 2 - 0.9; ch2.scale.set(0.95, 1.3, 1);
    const med = cyl(0.05, 0.05, 0.02, 8, GOLD, 0, 0.27, 0.315, sp); med.rotation.x = PI / 2 - 0.25;
    // barba cheia
    const bc = o.beardColor || "#121012";
    const chin = sph(0.15, bc, 0, -0.27, 0.1, hd, 1); chin.scale.set(1.38, 1.05, 0.95);
    for (const s of [1, -1]) { const j = box(0.085, 0.22, 0.17, bc, s * 0.175, -0.12, 0.07, hd); j.rotation.z = s * 0.1; }
    box(0.16, 0.035, 0.04, bc, 0, -0.078, 0.222, hd);
    box(0.14, 0.05, 0.06, bc, 0, -0.17, 0.2, hd);
    P.face.mo.position.z = 0.222; P.face.smile.position.z = 0.236; P.face.line.position.z = 0.238; P.face.teeth.position.z = 0.222;
    // oculos escuros
    const shades = grp(hd, 0, 0.025, 0); P.shades = shades;
    for (const s of [1, -1]) {
      box(0.13, 0.125, 0.02, M("#0b0b12", { emissive: "#15153a" }), s * 0.09, -0.008, 0.25, shades);
      box(0.132, 0.014, 0.024, GOLD, s * 0.09, 0.056, 0.252, shades);
      box(0.012, 0.012, 0.22, "#0b0b12", s * 0.2, 0.02, 0.14, shades);
    }
    box(0.06, 0.012, 0.02, GOLD, 0, 0.03, 0.254, shades);
    for (const s of [1, -1]) { P.face.eyes[s].lid.visible = false; }
    if (o.capBack) {
      const cap = mesh(new THREE.SphereGeometry(0.255, 9, 6, 0, 2 * PI, 0, 0.42 * PI), M(o.capBack), 0, 0.03, -0.01, hd); cap.scale.set(1.02, 1.05, 1.02);
      const bill = box(0.26, 0.025, 0.16, o.capBack, 0, 0.1, -0.27, hd); bill.rotation.x = -0.15;
    }
    // relogio no pulso esquerdo (FK)
    const wb = cyl(0.083, 0.083, 0.05, 10, GOLD, 0, -0.255, 0, P.armL.el);
    const wf = cyl(0.045, 0.045, 0.025, 10, M("#fff8e0", { emissive: "#806a30" }), 0.08, -0.255, 0, P.armL.el); wf.rotation.z = PI / 2;
    P.watchFK = [wb, wf];
    return P;
  }

  // ---------- burro ("ass") ----------
  function makeDonkey() {
    const D = { parts: [] };
    const root = grp(scene); D.root = root;
    const part = (m) => { D.parts.push({ m, base: new THREE.Color(m.material.color.getHex()) }); return m; };
    const mat = (c) => U(c);
    const body = "#83746a", light = "#ddd3c6", dark = "#3a302c";
    part(box(0.42, 0.42, 0.95, mat(body), 0, 0.88, 0, root));
    part(box(0.36, 0.1, 0.8, mat(light), 0, 0.66, 0, root));
    for (const [x, z] of [[0.13, 0.33], [-0.13, 0.33], [0.13, -0.33], [-0.13, -0.33]]) {
      part(cyl(0.055, 0.045, 0.62, 6, mat(body), x, 0.38, z, root));
      part(box(0.09, 0.07, 0.11, mat(dark), x, 0.04, z + 0.01, root));
    }
    const neck = grp(root, 0, 1.0, 0.36); D.neck = neck; neck.rotation.x = 0.55;
    part(box(0.2, 0.46, 0.24, mat(body), 0, 0.2, 0, neck));
    part(box(0.05, 0.42, 0.08, mat(dark), 0, 0.22, -0.13, neck));
    const head = grp(neck, 0, 0.42, 0.02); D.head = head; head.rotation.x = -0.55 + 0.35;
    part(box(0.26, 0.27, 0.34, mat(body), 0, 0, 0.05, head));
    part(box(0.22, 0.19, 0.24, mat(light), 0, -0.04, 0.3, head));
    for (const s of [1, -1]) part(box(0.035, 0.035, 0.01, mat(dark), s * 0.05, -0.02, 0.425, head));
    const jaw = grp(head, 0, -0.12, 0.08); D.jaw = jaw;
    part(box(0.2, 0.06, 0.3, mat(light), 0, -0.02, 0.17, jaw));
    D.eyes = [];
    for (const s of [1, -1]) {
      const e = grp(head, s * 0.12, 0.06, 0.13);
      part(sph(0.048, mat("#f7f3ec"), 0, 0, 0, e, 1));
      const pu = part(sph(0.027, mat("#1b1115"), s * 0.018, 0, 0.032, e, 1));
      D.eyes.push({ e, pu });
      const ear = grp(head, s * 0.08, 0.13, -0.06); ear.rotation.z = -s * 0.28; ear.rotation.x = -0.25;
      const em = part(mesh(new THREE.ConeGeometry(0.05, 0.32, 4), mat(body), 0, 0.16, 0, ear));
      part(mesh(new THREE.ConeGeometry(0.03, 0.22, 4), mat("#c9a59a"), 0, 0.14, 0.022, ear));
      D["ear" + s] = ear;
    }
    const tail = grp(root, 0, 1.02, -0.48); D.tail = tail;
    part(cyl(0.02, 0.02, 0.4, 4, mat(body), 0, -0.2, 0, tail));
    part(sph(0.05, mat(dark), 0, -0.42, 0, tail, 0));
    D.cracks = [];
    for (let i = 0; i < 7; i++) { const c = box(0.006, 0.12 + hash(i) * 0.1, 0.006, basic({ color: "#3d3d44" }), (hash(i * 3) - 0.5) * 0.3, 0.6 + hash(i * 5) * 0.5, 0.48, root); c.rotation.z = (hash(i * 7) - 0.5) * 1.2; c.visible = false; D.cracks.push(c); }
    return D;
  }
  const STONE = new THREE.Color("#8f9097");
  function donkeyPose(D, p) {
    p = Object.assign({ x: 0, y: 0, z: 0, ry: 0, neck: 0.55, head: 0, jaw: 0, ears: 0, tail: 0, lookX: 0, lookY: 0, wide: 0, stone: 0, cracks: false }, p);
    D.root.position.set(p.x, p.y, p.z); D.root.rotation.set(0, p.ry, 0);
    D.neck.rotation.x = p.neck; D.head.rotation.x = -p.neck + 0.35 + p.head; D.head.rotation.y = p.headY || 0;
    D.jaw.rotation.x = p.jaw;
    for (const s of [1, -1]) { D["ear" + s].rotation.z = -s * (0.28 + p.ears); }
    D.tail.rotation.x = 0.25 + 0.1 * Math.sin(p.tail); D.tail.rotation.z = 0.3 * Math.sin(p.tail);
    D.eyes.forEach((E, i) => { E.e.scale.setScalar(1 + 0.35 * p.wide); E.pu.position.y = p.lookY * 0.014; E.pu.position.z = 0.032 + p.lookX * 0.01; });
    // pedra: sobe dos cascos ate as orelhas
    D.root.updateWorldMatrix(true, true);
    D.parts.forEach(({ m, base }) => {
      const y = wpos(m).y - D.root.position.y; const k = clamp(p.stone * 2.2 - y / 1.7 * 1.2, 0, 1);
      m.material.color.copy(base).lerp(STONE, k);
    });
    D.cracks.forEach((c) => (c.visible = p.cracks));
  }

  // ---------- monstro de duas cabecas ----------
  function makeMonster() {
    const Mo = {}; const root = grp(scene); Mo.root = root;
    const skin = "#6c40a8", belly = "#b893e6";
    const b = sph(0.42, skin, 0, 0.86, 0, root, 1); b.scale.set(1.08, 1.15, 0.9);
    const bl = sph(0.3, belly, 0, 0.8, 0.2, root, 1); bl.scale.set(1.0, 1.1, 0.5);
    for (let i = 0; i < 5; i++) { const sp2 = sph(0.04, "#8f63cf", (hash(i) - 0.5) * 0.6, 0.7 + hash(i * 2) * 0.5, 0.33, root, 0); sp2.scale.z = 0.4; }
    Mo.legs = [];
    for (const s of [1, -1]) {
      const lg = grp(root, s * 0.2, 0.42, 0); cyl(0.11, 0.12, 0.38, 6, skin, 0, -0.2, 0, lg); box(0.2, 0.08, 0.26, "#4a2a7a", 0, -0.38, 0.05, lg); Mo.legs.push(lg);
      const ar = grp(root, s * 0.43, 1.02, 0.02); ar.rotation.z = s * 0.5; cyl(0.06, 0.05, 0.34, 6, skin, 0, -0.17, 0, ar); sph(0.07, skin, 0, -0.36, 0, ar, 0); Mo["arm" + s] = ar;
    }
    Mo.heads = [];
    for (const s of [1, -1]) {
      const nk = grp(root, s * 0.17, 1.22, 0); nk.rotation.z = -s * 0.3;
      cyl(0.1, 0.13, 0.36, 6, skin, 0, 0.16, 0, nk);
      const h = grp(nk, 0, 0.42, 0);
      const sk = sph(0.24, skin, 0, 0, 0, h, 1); sk.scale.set(1, 0.95, 0.95);
      const H = { nk, h, pu: [], br: [], sc: [] };
      for (const e of [1, -1]) {
        const g = grp(h, e * 0.085, 0.05, 0.19);
        const sc = sph(0.07, "#fbf7ef", 0, 0, 0, g, 1); sc.scale.z = 0.6; H.sc.push(g);
        H.pu.push(sph(0.035, "#140c18", 0, 0, 0.04, g, 1));
        const br = box(0.09, 0.022, 0.03, "#2a1440", e * 0.085, 0.15, 0.2, h); H.br.push(br);
      }
      H.mo = sph(0.075, "#2a0a20", 0, -0.1, 0.19, h, 1);
      H.tooth = [1, -1].map((e) => { const t = mesh(new THREE.ConeGeometry(0.018, 0.04, 3), M("#ffffff"), e * 0.03, -0.075, 0.245, h); t.rotation.x = PI; return t; });
      const hc = s > 0 ? "#f2c14e" : "#7fe8c0";
      for (const e of [1, -1]) { const hn = mesh(new THREE.ConeGeometry(0.04, 0.16, 4), M(hc), e * 0.12, 0.2, 0, h); hn.rotation.z = -e * 0.4; }
      if (s < 0) { box(0.14, 0.03, 0.03, "#2a1440", 0, 0.2, 0.18, h); }
      Mo.heads.push(H);
    }
    return Mo;
  }
  function monHead(H, f) {
    f = Object.assign({ mouth: 0, lookX: 0, lookY: 0, brow: 0, wide: 0, turn: 0, tilt: 0 }, f);
    H.h.rotation.set(f.nod || 0, f.turn, f.tilt);
    H.mo.scale.set(1, clamp(f.mouth, 0.15, 1.2), 0.5);
    H.tooth.forEach((t) => (t.visible = f.mouth > 0.25));
    H.pu.forEach((p) => p.position.set(f.lookX * 0.025, f.lookY * 0.025, 0.04));
    H.sc.forEach((g) => g.scale.setScalar(1 + 0.3 * f.wide));
    H.br.forEach((b, i) => { b.rotation.z = (i ? 1 : -1) * f.brow; b.position.y = 0.15 + 0.02 * f.wide; });
  }

  // ---------- carros ----------
  function makeCar(o) {
    o = Object.assign({ L: 3.4, Wd: 1.5, color: "#c0102a", convertible: true, limo: false }, o);
    const g = grp(scene); const L = o.L, Wd = o.Wd; const car = { g, wheels: [] };
    const paint = M(o.color);
    box(L, 0.42, Wd, paint, 0, 0.5, 0, g);
    const hood = box(L * 0.3, 0.12, Wd * 0.96, paint, L * 0.33, 0.74, 0, g); hood.rotation.z = -0.07;
    box(L * 0.22, 0.12, Wd * 0.96, paint, -L * 0.38, 0.74, 0, g);
    for (const s of [1, -1]) box(L * 0.98, 0.06, 0.02, "#e6e2ea", 0, 0.6, s * (Wd / 2 + 0.005), g, { emissive: "#3a3640" });
    for (const s of [1, -1]) box(0.14, 0.16, Wd * 1.02, "#d8d6e0", s * (L / 2 + 0.03), 0.36, 0, g, { emissive: "#2a2830" });
    for (const z of [0.5, -0.5]) {
      box(0.04, 0.09, 0.3, M("#fffbe6", { emissive: "#fff2c0" }), L / 2 + 0.01, 0.6, z, g);
      box(0.04, 0.08, 0.3, M("#ff3040", { emissive: "#c00010" }), -L / 2 - 0.01, 0.6, z, g);
    }
    box(0.03, 0.16, 0.6, "#24222a", L / 2 + 0.005, 0.5, 0, g);
    for (const x of [L / 2 - 0.6, -L / 2 + 0.6]) for (const s of [1, -1]) {
      const w = grp(g, x, 0.33, s * (Wd / 2 - 0.08)); w.rotation.x = PI / 2;
      cyl(0.33, 0.33, 0.24, 12, "#141418", 0, 0, 0, w);
      cyl(0.2, 0.2, 0.25, 10, GOLD, 0, 0, 0, w);
      for (let i = 0; i < 3; i++) box(0.36, 0.03, 0.26, "#d2a83a", 0, 0, 0, w).rotation.y = i * PI / 3;
      car.wheels.push(w);
    }
    if (o.limo) {
      box(L * 0.72, 0.5, Wd * 0.92, paint, -L * 0.06, 0.98, 0, g);
      box(L * 0.68, 0.24, Wd * 0.94, M("#2b1c4e", { emissive: "#1a0f36" }), -L * 0.06, 1.02, 0, g);
      box(L * 0.7, 0.05, Wd * 0.9, "#26242e", -L * 0.06, 1.25, 0, g);
      for (let i = 0; i < 5; i++) box(0.05, 0.26, Wd * 0.95, paint, -L * 0.4 + i * L * 0.17, 1.02, 0, g);
      const ws = box(0.05, 0.42, Wd * 0.88, M("#3b2a66", { emissive: "#140c30" }), L * 0.3, 0.98, 0, g); ws.rotation.z = 0.55;
    }
    if (o.convertible) {
      const wsf = grp(g, L * 0.1, 0.78, 0); wsf.rotation.z = 0.55;
      box(0.04, 0.04, Wd * 0.9, "#d8d6e0", 0, 0.4, 0, wsf, { emissive: "#2a2830" });
      for (const zz of [1, -1]) box(0.04, 0.4, 0.04, "#d8d6e0", 0, 0.2, zz * Wd * 0.45, wsf, { emissive: "#2a2830" });
      mesh(new THREE.PlaneGeometry(Wd * 0.84, 0.36), basic({ color: "#bfe6ff", transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide }), 0.01, 0.2, 0, wsf).rotation.y = PI / 2;
      const cream = "#efe3cf";
      for (const z of [-0.36, 0.36]) { box(0.48, 0.12, 0.52, cream, -L * 0.04, 0.77, z, g); box(0.12, 0.5, 0.52, cream, -L * 0.04 - 0.27, 1.0, z, g); }
      box(0.48, 0.12, Wd * 0.86, cream, -L * 0.3, 0.77, 0, g); box(0.12, 0.45, Wd * 0.86, cream, -L * 0.3 - 0.27, 0.98, 0, g);
      const sw = mesh(new THREE.TorusGeometry(0.14, 0.02, 4, 14), M("#1a1a20"), L * 0.06, 1.0, -0.36, g); sw.rotation.y = PI / 2; sw.rotation.x = 0.0; sw.rotation.z = 0; sw.rotation.order = "YXZ"; sw.rotation.x = -0.5;
      car.wheel = sw;
      // cereja no capo
      const ch = grp(g, L / 2 - 0.25, 0.83, 0); car.cherry = ch;
      for (const s of [1, -1]) { sph(0.075, M("#d0102e", { emissive: "#3a0008" }), 0, 0, s * 0.07, ch, 1); const st = cyl(0.008, 0.008, 0.16, 4, "#3a7d3b", 0, 0.1, s * 0.035, ch); st.rotation.x = -s * 0.45; }
      const lf = mesh(new THREE.OctahedronGeometry(0.05, 0), M("#3b9447"), 0.03, 0.2, 0.02, ch); lf.scale.set(1, 0.3, 0.6);
    }
    return car;
  }
  function carSeat(car, which) { // posicao do mundo para a raiz de quem senta
    const L = car.L || 3.4;
    const loc = { driver: [-0.14, 0.27, -0.36], pass: [-0.14, 0.27, 0.36], back: [-L * 0.3 - 0.1, 0.27, 0] }[which];
    car.g.updateWorldMatrix(true, false);
    return car.g.localToWorld(new THREE.Vector3(...loc));
  }

  // ---------- props ----------
  function makeBone(parent) {
    const g = grp(parent || scene); const c = "#f4ecda";
    cyl(0.025, 0.025, 0.22, 6, c, 0, 0, 0, g).rotation.z = PI / 2;
    for (const x of [-0.12, 0.12]) for (const y of [-0.025, 0.025]) sph(0.038, c, x, y, 0, g, 0);
    return g;
  }
  function makeFlute() {
    const g = grp(scene);
    cyl(0.03, 0.03, 0.006, 10, M("#e8f4ff", { transparent: true, opacity: 0.7 }), 0, 0.003, 0, g);
    cyl(0.005, 0.005, 0.09, 5, M("#e8f4ff", { transparent: true, opacity: 0.7 }), 0, 0.05, 0, g);
    cyl(0.034, 0.014, 0.13, 10, M("#e8f4ff", { transparent: true, opacity: 0.35, depthWrite: false }), 0, 0.16, 0, g);
    const liq = cyl(0.03, 0.013, 0.09, 10, M("#ff9fb6", { emissive: "#7a1f3a" }), 0, 0.145, 0, g); g.userData.liq = liq;
    return g;
  }
  function makeBottle(parent, x, y, z) {
    const g = grp(parent, x, y, z);
    cyl(0.05, 0.05, 0.22, 10, M("#f6a8bd", { emissive: "#5a1a2e", transparent: true, opacity: 0.92 }), 0, 0.11, 0, g);
    cyl(0.02, 0.045, 0.06, 10, M("#f6a8bd", { emissive: "#5a1a2e" }), 0, 0.25, 0, g);
    cyl(0.018, 0.018, 0.07, 8, GOLD, 0, 0.31, 0, g);
    const lb = plane(0.08, 0.08, 128, 128, (ctx, w, h) => { ctx.fillStyle = "#fbf6ee"; ctx.fillRect(0, 0, w, h); text(ctx, "ROSÉ", w / 2, h / 2 + 4, 40, "#a3122d"); }, g); lb.position.set(0, 0.11, 0.051);
    return g;
  }
  function makeSprite(pw, ph) { const ct = canvasTex(pw, ph, () => {}); const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: ct.tex, transparent: true, depthTest: false })); sp.userData.ct = ct; sp.renderOrder = 10; scene.add(sp); sp.userData.key = null; return sp; }
  function drawSprite(sp, key, fn) { if (sp.userData.key === key) return; sp.userData.key = key; const { ctx, c, tex } = sp.userData.ct; ctx.clearRect(0, 0, c.width, c.height); fn(ctx, c.width, c.height); tex.needsUpdate = true; }
  function bubble(ctx, w, h, thought) {
    ctx.fillStyle = "#ffffff"; ctx.strokeStyle = "#1b1030"; ctx.lineWidth = 12;
    ctx.beginPath(); ctx.ellipse(w / 2, h * 0.42, w * 0.44, h * 0.33, 0, 0, 7); ctx.fill(); ctx.stroke();
    if (thought) { for (const [x, y, r] of [[0.36, 0.84, 0.06], [0.28, 0.95, 0.035]]) { ctx.beginPath(); ctx.arc(w * x, h * y, w * r, 0, 7); ctx.fill(); ctx.stroke(); } }
    else { ctx.beginPath(); ctx.moveTo(w * 0.4, h * 0.7); ctx.lineTo(w * 0.28, h * 0.97); ctx.lineTo(w * 0.56, h * 0.72); ctx.fill(); ctx.stroke(); ctx.fillRect(w * 0.38, h * 0.62, w * 0.2, h * 0.1); }
  }
  const sparkle = makeSprite(256, 256);
  drawSprite(sparkle, "s", (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); g.addColorStop(0, "rgba(255,250,220,1)"); g.addColorStop(0.25, "rgba(255,230,150,0.55)"); g.addColorStop(1, "rgba(255,220,120,0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#fffbe8"; ctx.beginPath(); ctx.moveTo(w / 2, 0); ctx.lineTo(w * 0.54, h * 0.46); ctx.lineTo(w, h / 2); ctx.lineTo(w * 0.54, h * 0.54); ctx.lineTo(w / 2, h); ctx.lineTo(w * 0.46, h * 0.54); ctx.lineTo(0, h / 2); ctx.lineTo(w * 0.46, h * 0.46); ctx.closePath(); ctx.fill();
  });
  const sparkle2 = makeSprite(256, 256); { const { ctx } = sparkle2.userData.ct; ctx.drawImage(sparkle.userData.ct.c, 0, 0); sparkle2.userData.ct.tex.needsUpdate = true; }
  const bub = makeSprite(512, 400);
  const bub2 = makeSprite(512, 400);

  // ================= CENARIOS =================
  const SETS = {};
  // RUA: fachada do clube, tapete vermelho, cordas de veludo, calcada e rua
  (function () {
    const g = grp(scene); SETS.rua = g;
    lights(g, "#b9a8ff", "#2a1c4a", 1.1, "#ffe2c0", 1.0, [2, 4, 4], ["#ff5aa0", 0.45, [-4, 3, -1]]);
    box(30, 0.1, 20, "#1b1730", 0, -0.05, 3, g);
    box(30, 0.14, 3.2, "#3b3458", 0, 0.07, -1.0, g);
    box(30, 0.16, 0.12, "#8d86b0", 0, 0.08, 0.6, g);
    for (let i = 0; i < 12; i++) box(1.0, 0.012, 0.12, "#e8dca0", -11 + i * 2, 0.005, 3.4, g, { emissive: "#3a3410" });
    // fachada
    box(30, 6, 0.2, "#2b1f40", 0, 3, -2.7, g);
    box(30, 0.3, 0.3, "#3d2c5a", 0, 3.4, -2.55, g);
    for (let i = 0; i < 14; i++) for (let j = 0; j < 2; j++) { const x = -6.5 + i * 1.0; if (Math.abs(x) < 1.3) continue; box(0.5, 0.7, 0.04, M(hash(i * 3 + j) > 0.4 ? "#ffcf7a" : "#3a2d60", { emissive: hash(i * 3 + j) > 0.4 ? "#a86a1a" : "#120a26" }), x, 1.6 + j * 1.25, -2.58, g); }
    // porta dourada
    box(1.5, 2.5, 0.08, "#f0c14e", 0, 1.25, -2.58, g, { emissive: "#5a3a00" });
    box(1.3, 2.35, 0.06, M("#ffb85a", { emissive: "#ff9a30" }), 0, 1.2, -2.54, g);
    box(0.05, 2.3, 0.07, "#f0c14e", 0, 1.2, -2.5, g, { emissive: "#5a3a00" });
    const vip = plane(1.4, 0.55, 512, 200, (ctx, w, h) => { ctx.shadowColor = "#ff4fb0"; ctx.shadowBlur = 30; ctx.lineWidth = 10; ctx.strokeStyle = "#ff8ad0"; ctx.font = `900 150px ${FONT}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.strokeText("VIP", w / 2, h / 2 + 8); ctx.fillStyle = "#fff0fa"; ctx.fillText("VIP", w / 2, h / 2 + 8); }, g);
    vip.position.set(0, 2.95, -2.48);
    // toldo
    box(2.0, 0.08, 1.0, "#a3122d", 0, 2.65, -2.1, g);
    // tapete
    box(1.25, 0.02, 3.1, "#a3122d", 0, 0.15, -1.0, g);
    // cordas
    for (const s of [1, -1]) {
      const pts = [];
      for (const z of [-2.1, -1.0, 0.1]) { cyl(0.03, 0.035, 0.85, 6, GOLD, s * 0.85, 0.57, z, g); sph(0.05, GOLD, s * 0.85, 1.02, z, g, 0); cyl(0.09, 0.09, 0.04, 8, GOLD, s * 0.85, 0.16, z, g); pts.push(z); }
      for (let k = 0; k < 2; k++) for (let q = 0; q < 2; q++) {
        const z0 = pts[k], z1 = pts[k + 1], zm = (z0 + z1) / 2;
        const A = new THREE.Vector3(s * 0.85, 0.95, q ? zm : z0), Bp = new THREE.Vector3(s * 0.85, q ? 0.95 : 0.72, q ? z1 : zm);
        if (q) { A.y = 0.72; Bp.y = 0.95; }
        const r = cyl(1, 1, 1, 5, "#7a0c22", 0, 0, 0, g); bridge(r, A, Bp, 0.022);
      }
    }
    // postes
    SETS.postes = [];
    for (const x of [-3.2, 3.2, -7]) {
      cyl(0.05, 0.06, 3.4, 6, "#2a2638", x, 1.7, 0.35, g); box(0.5, 0.06, 0.08, "#2a2638", x + (x > 0 ? -0.22 : 0.22), 3.38, 0.35, g);
      const lp = box(0.22, 0.08, 0.2, M("#fff0c0", { emissive: "#ffd070" }), x + (x > 0 ? -0.42 : 0.42), 3.32, 0.35, g);
      const cone = mesh(new THREE.ConeGeometry(1.0, 3.2, 14, 1, true), basic({ color: "#ffd890", transparent: true, opacity: 0.07, depthWrite: false, side: THREE.DoubleSide }), x + (x > 0 ? -0.42 : 0.42), 1.7, 0.35, g);
    }
    // predios ao fundo e lua
    for (let i = 0; i < 9; i++) { const h = 7 + hash(i) * 5; box(2.4, h, 1, "#1d1436", -10 + i * 2.6, h / 2, -6, g); for (let k = 0; k < 6; k++) if (hash(i * 9 + k) > 0.5) box(0.25, 0.35, 0.02, M("#ffd890", { emissive: "#7a5a20" }), -10.6 + i * 2.6 + (k % 3) * 0.55, 6.6 + Math.floor(k / 3) * 0.8, -5.48, g); }
    sph(0.6, basic({ color: "#fff2c4" }), 3.5, 9.5, -7, g, 1);
  })();
  // limusine na rua
  const limo = makeCar({ L: 7.2, Wd: 1.6, color: "#6a6286", convertible: false, limo: true });
  limo.L = 7.2;
  // carro vermelho cereja
  const redCar = makeCar({ L: 3.5, color: "#c40f2c", convertible: true });
  redCar.L = 3.5;
  // tag de papel na traseira
  const tagP = plane(0.5, 0.26, 512, 266, (ctx, w, h) => {
    ctx.fillStyle = "#f8f4e8"; ctx.fillRect(0, 0, w, h); ctx.strokeStyle = "#222"; ctx.lineWidth = 6; ctx.strokeRect(10, 10, w - 20, h - 20);
    text(ctx, "TEMPORARY TAG", w / 2, 50, 40, "#1a1a1a"); text(ctx, "4D7-2010", w / 2, 140, 104, "#111"); text(ctx, "EXP 12/30", w / 2, 222, 34, "#a3122d");
  }, redCar.g, { side: THREE.DoubleSide });
  tagP.position.set(-3.5 / 2 - 0.025, 0.52, 0); tagP.rotation.y = -PI / 2;
  for (const s of [1, -1]) { const tp = box(0.005, 0.06, 0.12, "#e9e2c0", -1.78, 0.62, s * 0.2, redCar.g, { transparent: true, opacity: 0.8 }); tp.rotation.x = s * 0.5; }

  // interior da limusine
  (function () {
    const g = grp(scene); SETS.limoIn = g;
    lights(g, "#b18cff", "#2a1440", 1.0, "#ffd9f0", 0.9, [1, 3, 2], ["#7a5aff", 0.5, [-2, 2, -2]]);
    box(2.0, 0.05, 7, "#1d1628", 0, 0, -2, g);
    box(2.0, 0.05, 7, "#141020", 0, 1.35, -2, g);
    box(1.9, 0.02, 0.04, M("#c29bff", { emissive: "#a070ff" }), 0, 1.32, -2, g).scale.set(1, 1, 150);
    for (const s of [1, -1]) {
      box(0.55, 0.38, 6.5, "#efe3cf", s * 0.7, 0.19, -2.2, g);
      box(0.15, 0.5, 6.5, "#e6d6bd", s * 0.95, 0.62, -2.2, g);
      box(0.05, 1.35, 7, "#1a1424", s * 1.0, 0.68, -2, g);
      for (let i = 0; i < 6; i++) box(0.02, 0.32, 0.8, M("#20163a", { emissive: "#140c2a" }), s * 0.975, 1.0, 0.6 - i * 1.1, g);
      box(0.02, 0.02, 6.5, M("#c29bff", { emissive: "#8a60ff" }), s * 0.93, 0.4, -2.2, g);
    }
    box(2.0, 1.35, 0.05, "#1a1424", 0, 0.68, 1.3, g);
    // luzes da cidade passando nas janelas
    SETS.bokeh = [];
    for (let i = 0; i < 26; i++) { const s = i % 2 ? 1 : -1; const b = sph(0.035 + hash(i) * 0.03, basic({ color: hash(i * 5) > 0.5 ? "#ffd890" : "#ff8ad0" }), s * 0.99, 0.9 + hash(i * 3) * 0.2, 0, g, 0); b.userData.z0 = hash(i * 11) * 7; SETS.bokeh.push(b); }
    // bar com balde de gelo e garrafa
    box(0.5, 0.5, 0.4, "#2a2236", 0.65, 0.25, -4.2, g);
    const bk = cyl(0.11, 0.09, 0.2, 10, "#cfd2dc", 0.6, 0.6, -4.2, g, { emissive: "#2a2a36" });
    for (let i = 0; i < 5; i++) box(0.05, 0.05, 0.05, M("#e6f6ff", { transparent: true, opacity: 0.85 }), 0.55 + hash(i) * 0.1, 0.7, -4.25 + hash(i * 2) * 0.1, g).rotation.set(i, i * 2, 0);
    const bt = makeBottle(g, 0.6, 0.55, -4.2); bt.rotation.z = 0.25;
  })();

  // ESTUDIO (tux)
  (function () {
    const g = grp(scene); SETS.estudio = g;
    lights(g, "#9a8acc", "#1a1030", 0.75, "#fff0f8", 1.3, [1.5, 5, 3], ["#c29bff", 0.7, [-2, 2, -2]]);
    box(12, 0.1, 12, "#191424", 0, -0.05, 0, g);
    const bd = mesh(new THREE.CylinderGeometry(4, 4, 8, 24, 1, true, PI * 0.75, PI * 0.5), M("#2a2040", { side: THREE.DoubleSide }), 0, 4, 1.5, g);
    const pool = mesh(new THREE.CircleGeometry(0.85, 24), basic({ color: "#fff1d0", transparent: true, opacity: 0.18, depthWrite: false }), 0, 0.005, 0, g); pool.rotation.x = -PI / 2;
    mesh(new THREE.ConeGeometry(0.9, 4.6, 18, 1, true), basic({ color: "#fff1d0", transparent: true, opacity: 0.06, depthWrite: false, side: THREE.DoubleSide }), 0, 2.3, 0, g);
    const sw = plane(0.42, 0.62, 256, 380, (ctx, w, h) => { ctx.fillStyle = "#ffffff"; rrect(ctx, 0, 0, w, h, 18); ctx.fill(); ctx.fillStyle = LAV; rrect(ctx, 16, 16, w - 32, h * 0.66, 10); ctx.fill(); text(ctx, "LAVENDER", w / 2, h * 0.84, 40, "#2a1a50"); }, g);
    SETS.swatch = sw; sw.position.set(0.27, 0.44, 0.35);
  })();

  // BECO (cypher, passado)
  (function () {
    const g = grp(scene); SETS.beco = g;
    lights(g, "#ffd9a8", "#3a1c10", 1.1, "#ffe1b0", 1.3, [-2, 4, 3], ["#ff9a5a", 0.5, [3, 2, 1]]);
    box(12, 0.1, 12, "#3a2a24", 0, -0.05, 0, g);
    const brick = plane(8, 4.5, 512, 288, (ctx, w, h) => { ctx.fillStyle = "#6a3424"; ctx.fillRect(0, 0, w, h); ctx.strokeStyle = "#3e1d14"; ctx.lineWidth = 3; for (let y = 0; y < h; y += 18) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); for (let x = (y / 18) % 2 ? 0 : 20; x < w; x += 40) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + 18); ctx.stroke(); } } }, g, { transparent: false });
    brick.material = new THREE.MeshLambertMaterial({ map: brick.userData.ct.tex }); brick.position.set(0, 2.25, -2.2);
    cyl(0.05, 0.06, 3.4, 6, "#2a2018", 1.8, 1.7, -1.6, g); box(0.24, 0.08, 0.2, M("#fff0c0", { emissive: "#ffd070" }), 1.6, 3.34, -1.6, g);
    const bb = grp(g, 0.05, 0, 0.35); box(0.44, 0.26, 0.16, "#2b2b33", 0, 0.13, 0, bb); for (const s of [1, -1]) { cyl(0.07, 0.07, 0.02, 10, "#111", s * 0.13, 0.13, 0.085, bb).rotation.x = PI / 2; cyl(0.03, 0.03, 0.025, 8, "#888", s * 0.13, 0.13, 0.09, bb).rotation.x = PI / 2; }
    SETS.boombox = bb;
    cyl(0.25, 0.22, 0.6, 8, "#4a5a4a", -1.6, 0.3, -1.6, g);
  })();

  // CEU (escada do Senhor)
  (function () {
    const g = grp(scene); SETS.ceu = g;
    lights(g, "#fff2d8", "#a07a50", 1.3, "#fff6e0", 1.2, [0, 6, 3]);
    const lad = grp(g, 0, 0, -0.3); lad.rotation.x = -0.12; SETS.escada = lad;
    for (const s of [1, -1]) box(0.06, 16, 0.06, GOLD, s * 0.3, 8, 0, lad);
    for (let i = 0; i < 48; i++) box(0.6, 0.04, 0.04, GOLD, 0, 0.3 + i * 0.33, 0, lad);
    SETS.nuvens = [];
    for (let i = 0; i < 26; i++) { const c = grp(g, (hash(i) - 0.5) * 7, hash(i * 2) * 12, -1.5 - hash(i * 3) * 4); for (let k = 0; k < 4; k++) sph(0.35 + hash(i * 7 + k) * 0.3, M("#fff8f0", { emissive: "#6a5a50" }), k * 0.4 - 0.6, hash(k + i) * 0.2, 0, c, 1); SETS.nuvens.push(c); }
    SETS.raios = [];
    for (let i = 0; i < 5; i++) { const r = mesh(new THREE.ConeGeometry(0.6 + i * 0.2, 14, 10, 1, true), basic({ color: "#fff4c8", transparent: true, opacity: 0.08, depthWrite: false, side: THREE.DoubleSide }), (i - 2) * 0.5, 9, -1, g); r.rotation.z = (i - 2) * 0.08; SETS.raios.push(r); }
    SETS.luzTopo = sph(1.4, basic({ color: "#fffbe8" }), 0, 15, -1.5, g, 1);
  })();

  // ESTRADA (carro correndo): o mundo anda, o carro fica
  (function () {
    const g = grp(scene); SETS.estrada = g;
    lights(g, "#a898ff", "#1a1236", 1.0, "#ffe2c0", 1.0, [2, 4, 3], ["#ff4fa0", 0.4, [-3, 2, -2]]);
    box(80, 0.1, 9, "#1b1730", 0, -0.05, 0, g);
    box(80, 0.02, 0.1, "#e8e2c0", 0, 0.005, 2.0, g, { emissive: "#3a3620" }); box(80, 0.02, 0.1, "#e8e2c0", 0, 0.005, -2.0, g, { emissive: "#3a3620" });
    box(80, 0.3, 4, "#2b2444", 0, 0.15, -4.2, g);
    SETS.faixas = []; for (let i = 0; i < 16; i++) SETS.faixas.push(box(1.2, 0.02, 0.1, M("#f2e6a0", { emissive: "#5a5020" }), 0, 0.006, 0, g));
    SETS.lampEst = []; for (let i = 0; i < 6; i++) { const l = grp(g); cyl(0.05, 0.06, 3.4, 6, "#2a2638", 0, 1.7, 0, l); const b = box(0.24, 0.08, 0.2, M("#fff0c0", { emissive: "#ffd070" }), 0, 3.34, 0.25, l); mesh(new THREE.ConeGeometry(1.0, 3.2, 12, 1, true), basic({ color: "#ffd890", transparent: true, opacity: 0.07, depthWrite: false, side: THREE.DoubleSide }), 0, 1.7, 0.25, l); SETS.lampEst.push(l); }
    SETS.predios = []; for (let i = 0; i < 14; i++) { const h = 4 + hash(i) * 6; const b = grp(g); box(2.6, h, 1.5, i % 2 ? "#1d1436" : "#261a44", 0, h / 2, 0, b); for (let k = 0; k < 6; k++) if (hash(i * 5 + k) > 0.45) box(0.3, 0.4, 0.02, M("#ffd890", { emissive: "#7a5a20" }), -0.7 + (k % 3) * 0.7, 1.2 + Math.floor(k / 3) * 1.3, 0.76, b); b.userData.h = h; SETS.predios.push(b); }
    // placas de PARE
    SETS.placas = [];
    for (let i = 0; i < 2; i++) {
      const p = grp(g); cyl(0.035, 0.035, 2.1, 6, "#b9bfd0", 0, 1.05, 0, p);
      const hd = grp(p, 0, 2.15, 0);
      const oc = cyl(0.33, 0.33, 0.04, 8, M("#d41a2a", { emissive: "#3a0008" }), 0, 0, 0, hd); oc.rotation.x = PI / 2; oc.rotation.y = PI / 8;
      const tx = plane(0.5, 0.2, 256, 100, (ctx, w, h) => text(ctx, "STOP", w / 2, h / 2 + 4, 80, "#ffffff"), hd, { side: THREE.DoubleSide }); tx.position.z = 0.025;
      p.userData.hd = hd; SETS.placas.push(p);
    }
    SETS.vento = []; for (let i = 0; i < 14; i++) SETS.vento.push(box(1.4, 0.012, 0.012, basic({ color: "#ffffff", transparent: true, opacity: 0.0, depthWrite: false }), 0, 0, 0, g));
  })();

  // ---------- elenco ----------
  const hero = makeBoss();
  const heroYoung = makeBoss({ top: "#efeae0", pants: "#2d3c66", shoes: "#f2f2ee", sole: "#cfd0da", tux: false, tee: true, capBack: "#a3122d" });
  const lady = makePerson({ skin: "#8a5636", top: RED, pants: RED, skirt: RED, shoes: RED, hair: "long", hairColor: "#1b1013", scale: 0.84, browColor: "#1b1013" });
  { const gw = cyl(0.27, 0.42, 0.66, 10, RED, 0, -0.6, 0, lady.hips); gw.scale.z = 0.85;
    for (const s of [1, -1]) { const hn = mesh(new THREE.ConeGeometry(0.035, 0.11, 4), M("#e0182e", { emissive: "#3a0008" }), s * 0.11, 0.25, 0.03, lady.head); hn.rotation.z = -s * 0.35; sph(0.02, GOLD, s * 0.235, -0.09, 0.0, lady.head, 0); }
    lady.face.smile.material = M("#b0102a"); lady.face.mo.material = M("#7a0a20");
    lady.purse = box(0.16, 0.1, 0.05, GOLD, 0, -0.06, 0.03, lady.armR.hand); }
  const donkey = makeDonkey();
  const monster = makeMonster();
  const friend = makePerson({ skin: "#7a4a2e", top: "#5d6b3a", pants: "#2b3350", shoes: "#e8e4da", hair: "short", scale: 0.86 });
  { const hood = mesh(new THREE.TorusGeometry(0.15, 0.06, 5, 12), M("#4c5830"), 0, 0.6, -0.08, friend.spine); hood.rotation.x = PI / 2 - 0.3; }
  const brace = grp(friend.head, 0, -0.118, 0.226); friend.brace = brace;
  { const wm = M("#e6ecf2", { emissive: "#5a6270" }); box(0.11, 0.004, 0.006, wm, 0, 0, 0.006, brace); for (const x of [-0.04, -0.013, 0.013, 0.04]) box(0.006, 0.05, 0.008, wm, x, 0, 0.006, brace); box(0.012, 0.012, 0.012, wm, 0.056, 0, 0, brace); box(0.012, 0.012, 0.012, wm, -0.056, 0, 0, brace); }
  const shards = []; for (let i = 0; i < 12; i++) { const s = mesh(new THREE.TetrahedronGeometry(0.018 + hash(i) * 0.012, 0), M(i % 3 ? "#e6ecf2" : "#fff6d0", { emissive: "#5a6270" }), 0, 0, 0, scene); shards.push(s); }
  const crew = [
    makePerson({ skin: "#4e2e1c", top: "#3d5f8a", pants: "#2a2f45", shoes: "#2a2a35", hair: "afro" }),
    makePerson({ skin: "#6a3e26", top: "#8a3a2a", pants: "#30364d", shoes: "#f2f2ee", hair: "cap", hairColor: "#1e2a4a" }),
  ];
  const outs = [
    makePerson({ skin: "#c99a7a", top: "#4f6fd0", pants: "#2a2f45", shoes: "#2a2a35", hair: "short", hairColor: "#5a3a20" }),
    makePerson({ skin: "#5a3622", top: "#c98a2e", pants: "#30364d", skirt: "#30364d", shoes: "#2a2a35", hair: "long", hairColor: "#1e1416" }),
    makePerson({ skin: "#9a6a4a", top: "#3d8a6a", pants: "#2a2f45", shoes: "#f2f2ee", hair: "cap", hairColor: "#5a2a6a", beard: "#2a1a10" }),
    makePerson({ skin: "#7a4a2e", top: "#8a5ab8", pants: "#262c42", shoes: "#2a2a35", hair: "afro", hairColor: "#20141a" }),
  ];
  const cert = plane(0.5, 0.36, 400, 288, (ctx, w, h) => { ctx.fillStyle = "#fbf6e6"; ctx.fillRect(0, 0, w, h); ctx.strokeStyle = "#c99a2e"; ctx.lineWidth = 10; ctx.strokeRect(12, 12, w - 24, h - 24); text(ctx, "ACCEPTANCE", w / 2, 92, 52, "#2a1a50"); ctx.fillStyle = "#c7c0b0"; for (let i = 0; i < 3; i++) ctx.fillRect(70, 140 + i * 26, w - 140, 8); ctx.fillStyle = "#d0102e"; ctx.beginPath(); ctx.arc(w - 80, h - 66, 30, 0, 7); ctx.fill(); }, scene, { side: THREE.DoubleSide });
  const bone = makeBone();
  const flute = makeFlute();
  const bills = []; const billTex = canvasTex(128, 64, (ctx, w, h) => { ctx.fillStyle = "#5fae5a"; ctx.fillRect(0, 0, w, h); ctx.strokeStyle = "#2e6a30"; ctx.lineWidth = 6; ctx.strokeRect(5, 5, w - 10, h - 10); text(ctx, "$", w / 2, h / 2 + 3, 44, "#1f4a22"); });
  for (let i = 0; i < 30; i++) bills.push(mesh(new THREE.PlaneGeometry(0.22, 0.11), basic({ map: billTex.tex, side: THREE.DoubleSide }), 0, 0, 0, scene));
  const goldStack = grp(scene); for (let i = 0; i < 9; i++) box(0.2, 0.07, 0.1, GOLD, ((i % 3) - 1) * 0.21, 0.035 + Math.floor(i / 3) * 0.075, (i % 2) * 0.04, goldStack);
  const ikHL = makeIK(hero, 1), ikHR = makeIK(hero, -1);
  const ikLady = makeIK(lady, -1);
  const ikOut = makeIK(outs[0], -1);
  // relogio grande no mundo (para o close com IK)
  const bigWatch = grp(scene);
  { const bandM = GOLD; const band = mesh(new THREE.TorusGeometry(0.075, 0.03, 6, 18), bandM, 0, 0, 0, bigWatch); band.rotation.x = PI / 2;
    const face = cyl(0.058, 0.058, 0.03, 16, M("#f7f1de", { emissive: "#5a4a20" }), 0, 0, 0.1, bigWatch); face.rotation.x = PI / 2;
    const rim = mesh(new THREE.TorusGeometry(0.06, 0.012, 4, 16), M("#f0c14e", { emissive: "#806020" }), 0, 0, 0.116, bigWatch);
    for (let i = 0; i < 12; i++) { const d = mesh(new THREE.OctahedronGeometry(0.008, 0), M("#ffffff", { emissive: "#c0d8ff" }), Math.cos(i * PI / 6) * 0.06, Math.sin(i * PI / 6) * 0.06, 0.124, bigWatch); }
    box(0.004, 0.035, 0.004, "#2a1a10", 0, 0.015, 0.118, bigWatch); const mh = box(0.004, 0.045, 0.004, "#2a1a10", 0.012, 0.012, 0.12, bigWatch); mh.rotation.z = -1.0; }
  const sleeveCuff = cyl(1, 1, 1, 8, "#f4f1ea", 0, 0, 0, scene);

  // ---------- ajudantes de pose ----------
  const walkP = (ph, a = 0.5) => ({ llx: Math.sin(ph) * a, lkx: 0.25 + 0.3 * Math.max(0, Math.sin(ph + 1.2)), rlx: -Math.sin(ph) * a, rkx: 0.25 + 0.3 * Math.max(0, Math.sin(-ph + 1.2)), lsx: -Math.sin(ph) * a * 0.6, rsx: Math.sin(ph) * a * 0.6, hipY: -0.02 * Math.abs(Math.cos(ph)) });
  const CARSIT = { hipY: -0.42, llx: -1.45, lkx: 1.2, rlx: -1.45, rkx: 1.2, shadow: false };
  function seat(P, car, which, extra) { const s = carSeat(car, which); pose(P, Object.assign({ x: s.x, y: s.y, z: s.z, ry: car.g.rotation.y + PI / 2 }, CARSIT, extra || {})); }
  function boss(p, f) { // pose do heroi com oculos
    pose(hero, Object.assign({}, p, { face: Object.assign({ lid: 0.3, brow: -0.1 }, f || {}) }));
    hero.shades.position.y = 0.025 - (p.shadesDown || 0) * 0.07; hero.shades.position.z = (p.shadesDown || 0) * 0.02;
  }
  function holdFlute(P, ikk, pos, tilt) { flute.position.copy(pos); flute.rotation.set(0, 0, tilt || 0); ik(ikk, pos.clone().add(new THREE.Vector3(0, 0.05, 0)), new THREE.Vector3(-0.4, -1, -0.2)); }

  // ================= PLANOS =================
  const SH = {
    osso(t, lt) {
      show(SETS.rua, hero, lady, donkey.root, bone, flute);
      const look = ss(0.05, 0.45, lt);
      boss({ x: -0.25, z: -0.95, ry: 0.15 + 0.25 * look, sx: -0.04, sy: 0.05,
        lsx: -0.1, lsz: 0.15, lex: -0.3, hx: -0.06, hy: 0.55 * look, hz: -0.04 * look },
        { smile: 0.75 * look + 0.1, mouth: talk(t) * 0.45, brow: -0.15 - 0.1 * look, browY: 0.01 * look });
      // ela segura o osso e da ao burro
      const gv = ss(B.give - 0.25, B.give + 0.35, t), bn = ss(B.bone - 0.05, B.bone + 0.2, t);
      pose(lady, { x: 0.38, z: -0.6, ry: -0.35 + 0.75 * gv, sx: 0.04, sz: -0.03, hx: 0.06, hy: 0.25 - 0.45 * look + 0.2 * gv,
        lsx: -0.2, lsz: 0.15, lex: -0.4, rsx: -0.15, rsz: -0.25, rex: -0.5,
        face: { smile: 0.75, lid: 0.35, brow: -0.1, lookX: 0.5 - 0.9 * gv, lookY: -0.1, blink: blinkAt(t, 2) } });
      donkeyPose(donkey, { x: 1.5, z: -0.2, ry: -PI / 2 + 0.3, neck: 0.6 - 0.15 * gv, head: 0.1 * gv, jaw: 0.35 * gv * (1 - bn) + 0.06 * bn, ears: -0.2 * gv + 0.15 * Math.sin(t * 5),
        tail: t * (bn > 0.5 ? 18 : 3), wide: 0.4 * gv, lookX: 0.6 });
      const handRest = wpos(lady.spine, [-0.3, 0.12, 0.25]);
      const dmouth = wpos(donkey.head, [0, -0.1, 0.45]);
      const tgt = handRest.clone().lerp(dmouth.clone().add(new THREE.Vector3(-0.08, 0.02, 0)), gv * (1 - bn * 0.3));
      lady.armR.hand.visible = true;
      const r = ik(ikLady, tgt, new THREE.Vector3(-0.3, -1, 0.2));
      donkey.root.updateWorldMatrix(true, true);
      if (bn < 0.5) { bone.position.copy(r.T.clone().add(new THREE.Vector3(0.03, 0.02, 0.03))); bone.rotation.set(0, 0.6, 0.2); }
      else { const p = wpos(donkey.head, [0, -0.13, 0.33]); bone.position.copy(p); bone.quaternion.copy(donkey.head.getWorldQuaternion(new THREE.Quaternion())); bone.rotateY(PI / 2); }
      flute.position.set(0, -5, 0);
      return cam([{ t: 0, p: [0.5, 1.4, 3.9], l: [0.5, 1.0, -0.5], fov: 46 }, { t: 2.95, p: [0.55, 1.38, 3.55], l: [0.52, 1.0, -0.5], fov: 46, e: (u) => u }], lt);
    },
    relogio(t, lt) {
      show(SETS.rua, hero, bigWatch, sparkle, sparkle2);
      boss({ x: -0.25, z: -0.95, ry: 0.15, sx: -0.06, hx: 0.08, hy: 0.1, rsz: -0.12 }, { smile: 0.6, mouth: talk(t) * 0.4, brow: -0.2 });
      pose(lady, { x: 0.45, z: -1.35, ry: -0.4, face: { smile: 0.6, lid: 0.3 } });
      const up = eOut(clamp(lt / 0.45, 0, 1));
      const W0 = wpos(hero.spine, [0.42, 0.05, 0.2]), W1 = wpos(hero.spine, [0.12, 0.42, 0.55]);
      const tgt = W0.clone().lerp(W1, up); tgt.y += 0.005 * Math.sin(t * 3);
      const r = ik(ikHL, tgt, new THREE.Vector3(1, -0.4, 0.2), { noHand: false });
      ikHL.hand.scale.set(1.05, 1.1, 1.0);
      const cp = new THREE.Vector3(W1.x + 0.05, W1.y + 0.2, W1.z + 1.1);
      // relogio: eixo da pulseira no antebraco, mostrador para a camera
      const wp = r.T.clone().sub(r.dir.clone().multiplyScalar(0.07 * 0.92));
      const yAx = r.dir.clone(); const toC = cp.clone().sub(wp).normalize(); const zAx = toC.sub(yAx.clone().multiplyScalar(toC.dot(yAx))).normalize(); const xAx = new THREE.Vector3().crossVectors(yAx, zAx);
      bigWatch.position.copy(wp); bigWatch.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(xAx, yAx, zAx)); bigWatch.scale.setScalar(0.92);
      // brilho em "wrist"
      const sk = ss(B.wrist - 2.95 - 0.1, B.wrist - 2.95 + 0.1, lt);
      const fp = wpos(bigWatch, [0.03, 0.03, 0.13]);
      sparkle.position.copy(fp); const sc = (0.05 + 0.3 * sk * (0.7 + 0.3 * Math.sin(t * 20))); sparkle.scale.set(sc, sc, 1); sparkle.material.rotation = t * 2;
      sparkle2.position.copy(wpos(bigWatch, [-0.045, -0.02, 0.13])); const s2 = 0.12 * ss(B.wrist - 2.95 + 0.2, B.wrist - 2.95 + 0.4, lt) * (0.6 + 0.4 * Math.sin(t * 13)); sparkle2.scale.set(s2, s2, 1);
      const WL = bigWatch.position;
      return cam([{ t: 0, p: [WL.x + 0.1, WL.y + 0.22, WL.z + 1.25], l: [WL.x, WL.y + 0.2, WL.z], fov: 40 }, { t: 1.65, p: [WL.x + 0.05, WL.y + 0.2, WL.z + 1.0], l: [WL.x, WL.y + 0.2, WL.z], fov: 40, e: (u) => u }], lt);
    },
    pedra(t, lt) {
      show(SETS.rua, donkey.root, bone, sparkle);
      const st = ss(B.turn + 0.05, B.stoneEnd, t);
      const shock = ss(B.turn - 0.05, B.turn + 0.2, t);
      donkeyPose(donkey, { x: 1.5, z: -0.2, ry: -PI / 2 + 0.3, neck: 0.45 - 0.1 * shock * (1 - st), head: -0.1 * shock, jaw: 0.06 + 0.12 * shock * (1 - st), ears: 0.35 * shock, tail: st > 0.6 ? 0 : t * 3, wide: shock, lookX: 0.8, lookY: 0.3, stone: st, cracks: st > 0.98 });
      donkey.root.updateWorldMatrix(true, true);
      const p = wpos(donkey.head, [0, -0.13, 0.33]); bone.position.copy(p); bone.quaternion.copy(donkey.head.getWorldQuaternion(new THREE.Quaternion())); bone.rotateY(PI / 2);
      bone.children.forEach((c) => c.material.color && null);
      // reflexo dourado vindo do relogio
      const hp = wpos(donkey.head, [0.0, 0.08, 0.2]);
      sparkle.position.set(hp.x - 0.55, hp.y + 0.05, hp.z + 0.25); const k = 0.25 * (1 - ss(0.1, 0.5, lt)); sparkle.scale.set(k, k, 1);
      const dust = st > 0.98 ? 1 : 0;
      return cam([{ t: 0, p: [hp.x - 0.9, hp.y - 0.05, hp.z + 1.9], l: [hp.x + 0.05, hp.y - 0.4, hp.z], fov: 42 }, { t: 1.33, p: [hp.x - 0.8, hp.y - 0.04, hp.z + 1.6], l: [hp.x + 0.05, hp.y - 0.4, hp.z], fov: 42, e: (u) => u }], lt);
    },
    limo(t, lt) {
      show(SETS.rua, limo.g);
      limo.g.position.set(0.2, 0, 2.0); limo.g.rotation.y = 0;
      const u = lt / 1.11;
      return { p: [lerp(7.6, 6.5, eIO(u)), lerp(1.75, 1.35, eIO(u)), lerp(4.1, 3.55, eIO(u))], l: [lerp(-1.6, -1.0, eIO(u)), lerp(0.55, 0.7, eIO(u)), 2.0], fov: 50 };
    },
    limoDentro(t, lt) {
      show(SETS.limoIn, hero, flute);
      SETS.bokeh.forEach((b) => { b.position.z = 1.2 - ((b.userData.z0 + t * 3.2) % 7); });
      const sipK = ss(B.rose - 0.35, B.rose + 0.1, t) * (1 - ss(B.alone - 0.1, B.alone + 0.3, t));
      boss({ x: -0.65, y: 0.0, z: -0.3, ry: PI / 2 - 0.25, ...SIT, hipY: -0.5, sx: -0.12, lsx: -0.3, lsz: 0.55, lex: -0.5, hx: -0.05 - 0.12 * sipK, hy: 0.2 - 0.2 * sipK },
        { smile: 0.5 * (1 - sipK), mouth: sipK * 0.25, brow: -0.15, browY: 0.01 });
      const rest = wpos(hero.spine, [-0.25, 0.22, 0.38]), mouthP = wpos(hero.head, [-0.03, -0.24, 0.27]);
      const fp = rest.clone().lerp(mouthP, sipK);
      holdFlute(hero, ikHR, fp, -0.9 * sipK);
      flute.userData.liq.scale.y = 1 - 0.35 * ss(B.rose, B.alone, t);
      return cam([{ t: 0, p: [0.6, 1.1, 1.15], l: [-0.6, 0.95, -0.35], fov: 50 }, { t: B.alone - 7.04, p: [0.55, 1.12, 1.25], l: [-0.6, 0.95, -0.4], fov: 50 }, { t: 1.95, p: [0.8, 1.25, 1.2], l: [-0.7, 0.65, -1.0], fov: 66 }], lt);
    },
    monstro(t, lt) {
      show(SETS.rua, monster.root, bub);
      const m = monster; const mind = ss(B.mind - 0.1, B.mind + 0.2, t), own = ss(B.own - 0.1, B.own + 0.35, t);
      const walk = Math.max(0, t - B.own + 0.05);
      m.root.position.set(-4.0 + 0.5 * walk, Math.abs(Math.sin(walk * 9)) * 0.04 * (walk > 0 ? 1 : 0), -1.0); m.root.rotation.set(0, -0.15 + 0.5 * own, 0.04 * Math.sin(t * 3));
      m.legs[0].rotation.x = walk > 0 ? Math.sin(walk * 9) * 0.5 : 0; m.legs[1].rotation.x = -m.legs[0].rotation.x;
      m.arm1.rotation.z = 0.5 + 0.15 * Math.sin(t * 6); m["arm-1"].rotation.z = -0.5 - 0.6 * own;
      const ta = Math.sin(t * 11) > 0 ? 1 : 0;
      const A = m.heads[0], Bh = m.heads[1];
      const argue = 1 - own;
      monHead(A, { mouth: lt < 1.3 ? talk(t) * 1.1 : 0.2 + 0.5 * own, turn: -0.5 * argue + 0.35 * own, tilt: 0.1, lookX: -0.8 * argue + 0.5 * own, brow: 0.35, wide: 0.6 * own });
      monHead(Bh, { mouth: lt < 1.3 ? talk(t + 0.17) * 1.1 * (1 - mind) : 0.1, turn: 0.5 * argue - 0.9 * own, tilt: -0.1, lookX: 0.8 * argue - 0.6 * own, lookY: 0.5 * mind, brow: -0.3, wide: 0.0 });
      // balao de pensamento da cabeca B: ideia propria
      bub.visible = mind > 0.01;
      const hp = wpos(Bh.h, [0, 0.3, 0]); bub.position.set(-3.7, hp.y + 0.42, hp.z + 0.1); const k = eBack(mind); bub.scale.set(0.62 * k, 0.48 * k, 1);
      drawSprite(bub, "idea", (ctx, w, h) => { bubble(ctx, w, h, true); ctx.fillStyle = "#ffd34a"; ctx.strokeStyle = "#1b1030"; ctx.lineWidth = 8; ctx.beginPath(); ctx.arc(w / 2, h * 0.37, 52, 0, 7); ctx.fill(); ctx.stroke(); ctx.fillStyle = "#9a9aa8"; ctx.fillRect(w / 2 - 26, h * 0.37 + 46, 52, 30); ctx.strokeRect(w / 2 - 26, h * 0.37 + 46, 52, 30); });
      return cam([{ t: 0, p: [-3.55, 1.65, 2.3], l: [-3.95, 1.35, -1.0], fov: 46 }, { t: 2.47, p: [-3.45, 1.6, 2.0], l: [-3.75, 1.35, -1.0], fov: 46, e: (u) => u }], lt);
    },
    carro(t, lt) {
      show(SETS.rua, redCar.g, hero, goldStack, ...bills);
      redCar.g.position.set(3.2, 0, 1.6); redCar.g.rotation.y = 0;
      const ex = ss(B.excess - 0.1, B.excess + 0.3, t);
      seat(hero, redCar, "driver", { sx: -0.08, hx: -0.05, hy: -0.6 + 0.3 * ex, lsx: -0.5 - 1.6 * ex, lsz: 0.5 + 0.6 * ex, lex: -0.6 + 0.3 * ex, rsx: -0.5 - 1.6 * ex, rsz: -0.5 - 0.6 * ex, rex: -0.6 + 0.3 * ex });
      setFace(hero, { smile: 0.8, mouth: talk(t) * 0.5 + 0.2 * ex, brow: -0.2, lid: 0.3 });
      redCar.g.updateWorldMatrix(true, true);
      const bk = redCar.g.localToWorld(new THREE.Vector3(-3.5 * 0.3, 0.84, 0));
      goldStack.position.copy(bk); goldStack.scale.setScalar(0.4 + 0.9 * ex); goldStack.rotation.y = 0.3;
      bills.forEach((b, i) => {
        const tt = t - B.excess - (i % 15) * 0.07; const on = tt > 0;
        b.visible = on;
        if (!on) { b.position.set(0, -9, 0); return; }
        const a = hash(i) * PI * 2, sp2 = 0.8 + hash(i * 3) * 0.8;
        b.position.set(bk.x + Math.cos(a) * sp2 * 0.5 * tt, bk.y + 0.2 + 3.2 * tt - 3.4 * tt * tt * 0.6, bk.z + Math.sin(a) * sp2 * 0.6 * tt);
        b.rotation.set(tt * (4 + i % 5), tt * 3 + i, tt * 2);
      });
      const hp = wpos(hero.head);
      return cam([{ t: 0, p: [7.6, 2.0, 5.4], l: [3.3, 0.85, 1.5], fov: 46 }, { t: 1.2, p: [7.1, 2.1, 5.2], l: [3.2, 0.95, 1.5], fov: 46 }, { t: 3.18, p: [6.5, 2.2, 4.9], l: [3.1, 1.0, 1.5], fov: 46, e: (u) => u }], lt);
    },
    tux(t, lt) {
      show(SETS.estudio, hero, sparkle);
      const sh = ss(B.shoes - 0.4, B.shoes + 0.2, t), lv = ss(B.lavender - 0.05, B.lavender + 0.3, t);
      const tap = lv * Math.max(0, Math.sin((t - B.lavender) * 10)) * 0.25;
      boss({ x: 0, z: 0, ry: 0.1 + 0.12 * Math.sin(t * 1.1), sx: -0.05, hx: -0.06 + 0.1 * sh, hy: 0.15 - 0.2 * sh, lsx: -0.1, lsz: 0.18, lex: -0.25, rfx: -tap, rlx: -tap * 0.3 },
        { smile: 0.7, mouth: talk(t) * 0.4, brow: -0.25, browY: 0.012 * lv });
      // ajeita a gravata borboleta com a mao direita no inicio
      const bt = wpos(hero.spine, [-0.04, 0.53, 0.3]), rest = wpos(hero.spine, [-0.36, -0.05, 0.12]);
      const adj = 1 - ss(0.9, 1.4, lt);
      ik(ikHR, rest.clone().lerp(bt, adj), new THREE.Vector3(-1, -0.6, 0.3));
      SETS.swatch.scale.setScalar(Math.max(0.001, 0.55 * eBack(clamp((t - B.lavender) / 0.3, 0, 1))));
      const fs = wpos(hero.legR.foot, [0, 0.03, 0.15]); sparkle.position.copy(fs); const k = 0.18 * lv * (0.6 + 0.4 * Math.sin(t * 15)); sparkle.scale.set(k, k, 1);
      const top = { p: [0.2, 1.3, 2.5], l: [0.0, 1.1, 0], fov: 42 }, low = { p: [0.3, 0.5, 1.7], l: [0.15, 0.22, 0], fov: 42 };
      return cam([{ t: 0, ...top }, { t: B.shoes - 14.64 - 0.35, ...top, p: [0.15, 1.3, 2.2] }, { t: B.shoes - 14.64 + 0.25, ...low }, { t: 3.31, ...low, p: [0.22, 0.5, 1.5] }], lt);
    },
    outsiders(t, lt) {
      show(SETS.rua, hero, ...outs, cert);
      const zH = lerp(-2.0, -0.3, lt / 3.1);
      const ac = ss(B.acceptance - 0.25, B.acceptance + 0.15, t);
      const ph = lt * 6.5;
      boss(Object.assign({ x: 0, z: zH, ry: 0.0 - 0.3 * ac }, walkP(ph, 0.4), { sx: -0.06, hy: -0.45 * ac, hx: -0.05, lsx: -0.2 }),
        { smile: 0.3 - 0.6 * ac, mouth: talk(t) * 0.45, brow: -0.35 * ac, browY: 0.01 });
      // mao direita para cima: "nao preciso"
      const palm = wpos(hero.spine, [-0.5, 0.55, 0.25]), rest = wpos(hero.spine, [-0.36, -0.05, 0.1]);
      ik(ikHR, rest.clone().lerp(palm, ac * (1 - ss(B.outsiders + 0.2, B.outsiders + 0.6, t))), new THREE.Vector3(-1, -0.8, -0.3));
      ikHR.hand.scale.set(1.4, 1.5, 0.7);
      const xs = [[-1.1, -0.5, 0.7], [-1.15, -1.5, 0.9], [1.1, -0.9, -0.8], [1.15, -1.8, -0.6]];
      outs.forEach((P, i) => {
        const [x, z, ry] = xs[i]; const reach = Math.sin(t * 6 + i) * 0.2;
        pose(P, { x, z, ry, sx: 0.15, lsx: -1.3 - reach, lsz: 0.2, lex: -0.4, rsx: -1.1 + reach, rsz: -0.2, rex: -0.5, hx: -0.15, hy: -ry * 0.4,
          face: { mouth: 0.3 + 0.3 * Math.abs(Math.sin(t * 8 + i)), brow: 0.4, lid: 0.1, wide: 0.4, lookX: i < 2 ? 0.6 : -0.6, blink: blinkAt(t, 20 + i) } });
      });
      // o primeiro estende o certificado
      const cp = wpos(hero.spine, [-0.6, 0.45, 0.45]);
      const hand0 = wpos(outs[0].spine, [-0.2, 0.3, 0.45]);
      const cpos = hand0.clone().lerp(cp, 0.55 * ac);
      ik(ikOut, cpos.clone().add(new THREE.Vector3(-0.05, -0.12, 0)), new THREE.Vector3(-1, -0.5, 0.2));
      cert.position.copy(cpos); cert.rotation.set(0, 0.5, 0.06);
      const hp = wpos(hero.head);
      return cam([{ t: 0, p: [0.15, 1.6, 3.2], l: [0.0, 1.15, -1.4], fov: 52 }, { t: 3.1, p: [0.15, 1.65, 4.1], l: [0.0, 1.2, -0.5], fov: 52, e: (u) => u }], lt);
    },
    cypher(t, lt) {
      show(SETS.beco, heroYoung, friend, ...crew, SETS.boombox);
      const beat = Math.abs(Math.sin(t * PI * 1.45));
      const ring = [[heroYoung, 0.62, -0.1], [crew[0], -0.95, -0.55], [crew[1], 0.95, -0.75], [friend, -0.5, -0.05]];
      ring.forEach(([P, x, z], i) => {
        const ry = Math.atan2(-x, 0.9 - z);
        const rap = (P === friend && t > B.yeezy - 0.2) || (P === heroYoung && t < B.yeezy - 0.2);
        const g = rap ? Math.sin(t * 9 + i) : 0;
        const base = { x, z, ry, sx: 0.05 + 0.04 * beat, hx: 0.1 * beat - 0.05, lsx: rap ? -1.0 + 0.4 * g : -0.15, lsz: 0.3, lex: rap ? -1.3 : -0.2, rsx: rap ? -0.6 - 0.3 * g : -0.15, rsz: -0.3, rex: rap ? -1.0 : -0.2,
          face: { mouth: rap ? talk(t) * 0.9 : 0.05, smile: rap ? 0.3 : 0.6, lid: 0.25, brow: rap ? -0.3 : 0.0, blink: blinkAt(t, 30 + i) } };
        if (P === heroYoung) { pose(P, base); P.shades.position.y = 0.025; } else pose(P, base);
      });
      friend.brace.visible = false;
      SETS.boombox.scale.setScalar(1 + 0.04 * beat);
      const a = lerp(0.55, 0.15, lt / 2.1);
      return { p: [Math.sin(a - 0.35) * 3.4, 1.5, 0.3 + Math.cos(a - 0.35) * 3.4], l: [0.0, 1.0, -0.3], fov: 46 };
    },
    fio(t, lt) {
      show(SETS.beco, friend);
      pose(friend, { x: 0.2, z: 0.75, ry: 0.1, sx: 0.04, hx: -0.04 + 0.03 * Math.sin(t * 9), hy: 0.08, lsx: -0.9 + 0.3 * Math.sin(t * 9), lex: -1.2, rsx: -0.4, rex: -0.8,
        face: { teeth: 1, lid: 0.15, brow: -0.35, browY: -0.005, blink: 0, lookX: 0.1 } });
      friend.brace.visible = true;
      const hp = wpos(friend.head);
      return cam([{ t: 0, p: [hp.x + 0.12, hp.y + 0.02, hp.z + 1.4], l: [hp.x, hp.y - 0.22, hp.z], fov: 36 }, { t: 0.82, p: [hp.x + 0.1, hp.y + 0.02, hp.z + 1.2], l: [hp.x, hp.y - 0.22, hp.z], fov: 36, e: (u) => u }], lt);
    },
    quebra(t, lt) {
      show(SETS.beco, friend, ...shards);
      const br = t >= B.shattered;
      const joy = ss(B.shattered, B.shattered + 0.3, t);
      pose(friend, { x: 0.2, z: 0.75, ry: 0.1, sx: 0.04 - 0.08 * joy, hx: -0.04 - 0.15 * joy, hy: 0.08, lsx: -0.9 - 1.6 * joy, lsz: 0.3 + 0.4 * joy, lex: -1.2 + 0.7 * joy, rsx: -0.4 - 1.9 * joy, rsz: -0.3 - 0.4 * joy, rex: -0.8 + 0.4 * joy,
        face: br ? { smile: 1, mouth: 0.75, lid: 0.0, brow: -0.25, browY: 0.03, wide: 0.4 } : { teeth: 1, lid: 0.15, brow: -0.35 + 0.15 * Math.sin(t * 30), blink: 0 } });
      friend.brace.visible = !br;
      const c0 = wpos(friend.head, [0, -0.118, 0.24]);
      shards.forEach((s, i) => {
        const u = t - B.shattered; s.visible = br && u < 0.9;
        const a = (i / shards.length) * PI * 2;
        s.position.set(c0.x + Math.cos(a) * 1.0 * u, c0.y + Math.sin(a) * 0.6 * u + 1.2 * u - 2.8 * u * u, c0.z + 0.5 * u + hash(i) * 0.2 * u);
        s.rotation.set(u * 9 + i, u * 7, 0);
      });
      const hp = wpos(friend.head);
      return cam([{ t: 0, p: [hp.x + 0.1, hp.y + 0.02, hp.z + 1.2], l: [hp.x, hp.y - 0.22, hp.z], fov: 36 }, { t: 1.32, p: [hp.x + 0.15, hp.y + 0.05, hp.z + 1.7], l: [hp.x, hp.y - 0.25, hp.z], fov: 36, e: (u) => u }], lt);
    },
    escada(t, lt) {
      show(SETS.ceu, friend);
      const climb = lt * 0.95; const ph = lt * 7;
      const L = SETS.escada; L.updateWorldMatrix(true, false);
      const base = L.localToWorld(new THREE.Vector3(0, climb, 0.33));
      pose(friend, { x: base.x, y: base.y, z: base.z, ry: PI, sx: 0.12, hx: -0.4,
        lsx: -2.7 + 0.35 * Math.sin(ph), lsz: 0.15, lex: -0.3, rsx: -2.7 - 0.35 * Math.sin(ph), rsz: -0.15, rex: -0.3,
        llx: -0.6 + 0.5 * Math.sin(ph), lkx: 0.9 + 0.4 * Math.sin(ph), rlx: -0.6 - 0.5 * Math.sin(ph), rkx: 0.9 - 0.4 * Math.sin(ph), shadow: false,
        face: { smile: 0.8, lid: 0.0, brow: -0.2 } });
      friend.brace.visible = false;
      const glow = ss(B.ladder - 0.2, B.ladder + 0.3, t);
      SETS.raios.forEach((r, i) => (r.material.opacity = 0.06 + 0.08 * glow + 0.02 * Math.sin(t * 3 + i)));
      SETS.nuvens.forEach((c, i) => (c.position.x += 0));
      const cy = base.y + 0.9;
      return cam([{ t: 0, p: [0.9, cy - 0.6, 3.2], l: [0, cy + 0.2, -0.4], fov: 52 }, { t: 1.64, p: [0.6, cy + 0.3, 3.6], l: [0, cy + 1.6, -0.6], fov: 54, e: (u) => u }], lt);
    },
    estrada(t, lt) {
      show(SETS.estrada, redCar.g, hero, lady, monster.root);
      redCar.g.position.set(0, 0.03 * Math.sin(t * 23), 0); redCar.g.rotation.set(0, 0, 0.006 * Math.sin(t * 17));
      const V = 14; const off = t * V;
      redCar.wheels.forEach((w) => (w.rotation.y = -off / 0.33));
      SETS.faixas.forEach((f, i) => { f.position.x = 24 - ((i * 3 + off) % 48); });
      SETS.lampEst.forEach((l, i) => { l.position.set(20 - ((i * 8 + off) % 48), 0, -2.6); });
      SETS.predios.forEach((b, i) => { b.position.set(24 - ((i * 3.4 + off * 0.6) % 48), 0, -6.5); });
      const passes = [B.signs, B.matter];
      SETS.placas.forEach((p, i) => {
        const tp = passes[i]; const x = V * (tp - t) + 1.75; p.position.set(x, 0, -1.25);
        const after = Math.max(0, t - tp);
        p.userData.hd.rotation.y = after > 0 ? -after * 14 * Math.exp(-after * 1.2) : 0;
        p.rotation.z = after > 0 ? Math.min(0.5, after * 1.6) : 0;
      });
      SETS.vento.forEach((v, i) => { const u = (t * 2.2 + hash(i)) % 1; v.position.set(4 - u * 9, 0.4 + hash(i * 3) * 1.4, -1.0 + hash(i * 7) * 2.6); v.material.opacity = 0.5 * Math.sin(u * PI); });
      seat(hero, redCar, "driver", { sx: -0.1, hx: -0.05, hy: 0.35 * Math.sin(t * 0.9), face: {} });
      setFace(hero, { smile: 0.8, mouth: talk(t) * 0.5, brow: -0.2, lid: 0.3 });
      redCar.g.updateWorldMatrix(true, true);
      const wl = redCar.wheel; const wp = wpos(wl);
      for (const [k, s] of [[ikHL, 1], [ikHR, -1]]) ik(k, wp.clone().add(new THREE.Vector3(-0.05, 0.08 * s * 0 + 0.06, s * -0.1)), new THREE.Vector3(0, -1, s * 0.6));
      seat(lady, redCar, "pass", { sx: -0.05, hx: -0.05, hy: -0.4, lsx: -2.6, lsz: 0.4, lex: -0.4, rsx: -0.3, face: { smile: 1, mouth: 0.45, lid: 0.1, brow: -0.2 } });
      const bs = carSeat(redCar, "back");
      monster.root.position.set(bs.x - 0.05, bs.y + 0.1, bs.z); monster.root.rotation.set(0, PI / 2, 0); monster.root.scale.setScalar(0.62);
      monster.legs.forEach((l) => (l.rotation.x = -1.4));
      monster.arm1.rotation.z = 2.4 + 0.3 * Math.sin(t * 8); monster["arm-1"].rotation.z = -2.4 - 0.3 * Math.sin(t * 8 + 1);
      monHead(monster.heads[0], { mouth: 0.8, wide: 0.5, turn: 0.3, lookX: 0.5 }); monHead(monster.heads[1], { mouth: 0.9, wide: 0.6, turn: -0.3, lookX: -0.5 });
      return cam([{ t: 0, p: [3.6, 2.5, 3.6], l: [-0.2, 0.9, -0.1], fov: 46 }, { t: 3.24, p: [3.0, 2.3, 3.3], l: [-0.3, 0.9, -0.1], fov: 46, e: (u) => u }], lt);
    },
    hater(t, lt) {
      show(SETS.rua, hero, donkey.root, bub, flute);
      monster.root.scale.setScalar(1);
      redCar.g.position.set(3.4, 0, 1.6); redCar.g.rotation.set(0, 0, 0);
      const mad = ss(B.mad - 0.15, B.mad + 0.2, t);
      const bray = Math.abs(Math.sin(t * 10));
      donkeyPose(donkey, { x: 0.85, z: -0.35, ry: PI / 2 - 0.4, neck: 0.75, head: -0.3 * bray, jaw: 0.45 * bray, ears: -0.3, tail: t * 9, wide: 0.5, lookX: 0.5, cracks: true });
      const sip = ss(B.talkin + 0.1, B.talkin + 0.45, t) * (1 - ss(B.talkin + 0.9, B.talkin + 1.2, t));
      boss({ x: 1.95, z: -0.3, ry: -0.6, sx: -0.06, hx: -0.05 - 0.1 * sip, hy: -0.15, lsx: -0.15, lsz: 0.25 + 0.5 * mad, lex: -0.3 - 0.9 * mad },
        { smile: 0.85, mouth: sip > 0.5 ? 0.2 : talk(t) * 0.4, brow: -0.3 + 0.2 * mad, browY: 0.012 * mad });
      const rest = wpos(hero.spine, [-0.25, 0.22, 0.38]), mouthP = wpos(hero.head, [-0.03, -0.24, 0.27]);
      holdFlute(hero, ikHR, rest.clone().lerp(mouthP, sip), -0.9 * sip);
      // balao de xingamento do burro
      const n = t < B.talkin ? 1 : t < B.mad ? 2 : 3;
      bub.visible = true;
      const hp = wpos(donkey.head, [0, 0.2, 0.2]); bub.position.set(hp.x + 0.05, hp.y + 0.45, hp.z + 0.2);
      const pop = eBack(clamp((t - 30.19) / 0.2, 0, 1)); bub.scale.set(0.8 * pop, 0.62 * pop, 1);
      drawSprite(bub, "hater" + n, (ctx, w, h) => { bubble(ctx, w, h, false); const s = ["HEE-HAW!", "#@%!", "#@%! &*!"][n - 1]; text(ctx, s, w / 2, h * 0.43, n === 1 ? 74 : 92, "#1b1030"); });
      return cam([{ t: 0, p: [1.45, 1.55, 4.4], l: [1.45, 1.1, -0.4], fov: 46 }, { t: 2.86, p: [1.5, 1.5, 3.9], l: [1.5, 1.1, -0.4], fov: 46, e: (u) => u }], lt);
    },
    tag(t, lt) {
      show(SETS.rua, hero, redCar.g);
      redCar.g.position.set(1.2, 0, 1.6); redCar.g.rotation.set(0, PI, 0);
      // carro virado: traseira (tag) aponta para +x
      const pt = ss(B.paper - 0.3, B.paper + 0.1, t), sd = ss(B.tag + 0.05, B.tag + 0.3, t);
      boss({ x: 3.25, z: 0.7, ry: 1.0 - 0.45 * pt + 0.4 * sd, sx: -0.06, hx: -0.04, hy: -0.35 * pt + 0.4 * sd, lsx: -0.2, lsz: 0.2, lex: -0.3 - 1.0 * sd, lsy: 0, shadesDown: sd },
        { smile: 0.75 + 0.25 * sd, mouth: talk(t) * 0.45, brow: -0.15, browY: 0.012 * sd, lid: 0.35, lookX: 0.3 });
      // aponta/da tapinha na tag
      redCar.g.updateWorldMatrix(true, true);
      const tg = wpos(tagP, [0, 0, 0.06]);
      const rest = wpos(hero.spine, [-0.36, -0.05, 0.1]);
      const tap = pt * (1 - 0.5 * ss(B.tag - 0.1, B.tag + 0.2, t)) + 0.04 * Math.sin(t * 16) * pt;
      ik(ikHR, rest.clone().lerp(tg, clamp(tap, 0, 1) * 0.92), new THREE.Vector3(-0.5, -1, 0.3));
      const hp = wpos(hero.head);
      const fr = new THREE.Vector3(Math.sin(1.0), 0, Math.cos(1.0));
      const endP = hp.clone().add(fr.clone().multiplyScalar(2.0)); endP.y += 0.05;
      return cam([{ t: 0, p: [6.6, 1.2, 1.2], l: [3.0, 1.0, 1.15], fov: 56 }, { t: 1.9, p: [6.2, 1.25, 1.15], l: [3.0, 1.0, 1.1], fov: 54 }, { t: 3.15, p: [endP.x, endP.y, endP.z], l: [hp.x, hp.y - 0.3, hp.z], fov: 42 }], lt);
    },
  };

  let shown = new Set();
  function show(...objs) { shown = new Set(objs.map((o) => (o && o.root ? o.root : o))); scene.children.forEach((o) => { if (!o.isLight) o.visible = shown.has(o); }); }
  const BG = { osso: "#140c2a", relogio: "#140c2a", pedra: "#140c2a", limo: "#140c2a", limoDentro: "#100a1e", monstro: "#140c2a", carro: "#140c2a", tux: "#0e0a18",
    outsiders: "#140c2a", cypher: "#2a160e", fio: "#2a160e", quebra: "#2a160e", escada: "#f2d9a8", estrada: "#120a26", hater: "#140c2a", tag: "#140c2a" };
  const T_PL = T.planos;

  function renderAt(t) {
    if (!ready) return;
    t = clamp(t, 0, T.fim - 1 / 60);
    let sh = T_PL[0];
    for (const p of T_PL) if (t >= p.start - 1e-6) sh = p;
    const lt = t - sh.start;
    curT = t;
    IKS.forEach((k) => { k.arm.sh.visible = true; k.parts.forEach((m) => (m.visible = false)); k.hand.scale.set(0.95, 1.1, 0.85); });
    monster.root.scale.setScalar(1); monster.legs.forEach((l) => (l.rotation.x = 0));
    bub.visible = true; hero.shades.position.set(0, 0.025, 0);
    redCar.g.rotation.set(0, 0, 0);
    const c = SH[sh.id](t, lt);
    scene.background = new THREE.Color(BG[sh.id]);
    scene.updateMatrixWorld(true);
    camera.position.set(...c.p); camera.fov = c.fov; camera.updateProjectionMatrix(); camera.lookAt(...c.l);
    renderer.render(scene, camera);
    window.__stageShot = sh.id;
  }

  let ready = false;
  window.__hf = window.__hf || {};
  window.__hf.buildReady = window.__hf.buildReady || {};
  window.__hf.buildReady["palco"] = (async () => {
    try { await Promise.race([document.fonts.load('900 100px "Nunito"'), new Promise((r) => setTimeout(r, 1500))]); } catch (e) {}
    scene.traverse((o) => { if (o.userData && o.userData.ct && o.userData.draw) redraw(o); });
    ready = true;
    for (const p of T_PL) renderAt(p.start + 0.01);
    renderAt(0);
  })();
  window.addEventListener("hf-seek", (e) => renderAt(e.detail.time));
  window.__renderStage = renderAt;
})();
