// The little football player: a jointed 3D figure, its poses, and the shader that
// splits each picture into paint-by-number layers (jersey, pants, helmet, ...).
// Local axes: +X is where the player faces, +Y is up, +Z is their right hand side.
import * as THREE from 'three';

export const PX = 46; // pixels per yard in the finished sprites
export const CELL = 176;
const TILT = 32 * Math.PI / 180; // camera height above the horizon

/** layer -> [picture number, colour channel] */
const LAYER = { jersey: [0, 0], pants: [0, 1], helmet: [0, 2], trim: [1, 0], skin: [1, 1], neutral: [1, 2], ball: [2, 0] };

const VERT = `
uniform float grow; varying vec3 n; varying float h;
void main(){ n = normalize(normalMatrix * normal); vec4 p = modelViewMatrix * vec4(position,1.0);
  p.xyz += n * grow; h = (modelMatrix * vec4(position,1.0)).y; gl_Position = projectionMatrix * p; }`;
const FRAG = `
uniform vec3 paint; uniform vec3 shine; uniform float gloss; uniform float flat_; varying vec3 n; varying float h;
void main(){
  if (flat_ > 0.5) { gl_FragColor = vec4(paint,1.0); return; }
  vec3 N = normalize(n); vec3 L = normalize(vec3(-0.35,0.8,0.55));
  float d = dot(N,L);
  float s = mix(0.46, 0.8, smoothstep(-0.25,0.15,d)); s = mix(s, 1.0, smoothstep(0.35,0.75,d));
  s *= mix(0.8, 1.0, smoothstep(0.0, 1.0, h));
  float k = pow(max(dot(N, normalize(L+vec3(0.,0.,1.))),0.0), 40.0) * gloss;
  gl_FragColor = vec4(paint * s + shine * k, 1.0);
}`;

function material(layer, level = 1, gloss = 0) {
  const m = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { grow: { value: 0 }, paint: { value: new THREE.Vector3() }, shine: { value: new THREE.Vector3() }, gloss: { value: gloss }, flat_: { value: 0 } } });
  m.userData = { layer, level };
  return m;
}

const ell = (rx, ry, rz) => { const g = new THREE.SphereGeometry(1, 28, 20); g.scale(rx, ry, rz); return g; };
/** a limb from the joint down, r0 at the top and r1 at the bottom, with round ends */
function limb(len, r0, r1) {
  const pts = [];
  for (let i = 0; i <= 8; i++) { const a = -Math.PI / 2 + (i / 8) * (Math.PI / 2); pts.push(new THREE.Vector2(Math.cos(a) * r1, -len + Math.sin(a) * r1)); }
  for (let i = 0; i <= 8; i++) { const a = (i / 8) * (Math.PI / 2); pts.push(new THREE.Vector2(Math.max(1e-4, Math.cos(a) * r0), Math.sin(a) * r0)); }
  return new THREE.LatheGeometry(pts, 20);
}

export const BUILDS = {
  skill: { torso: [0.2, 0.36, 0.25], pads: [0.23, 0.17, 0.4], belly: 0, thigh: 0.15, calf: 0.1, arm: 0.095, hip: 0.13 },
  big: { torso: [0.27, 0.38, 0.33], pads: [0.28, 0.2, 0.49], belly: 0.07, thigh: 0.2, calf: 0.13, arm: 0.12, hip: 0.18 },
};
const THIGH = 0.46, SHIN = 0.46, UPPER = 0.32, FORE = 0.3;

export function makeFigure(build) {
  const b = BUILDS[build];
  const root = new THREE.Group(), meshes = [];
  const add = (parent, geo, layer, pos = [0, 0, 0], opt = {}) => {
    const m = new THREE.Mesh(geo, material(layer, opt.level, opt.gloss));
    m.position.set(...pos); if (opt.rot) m.rotation.set(...opt.rot);
    parent.add(m); meshes.push(m); return m;
  };
  const group = (parent, pos = [0, 0, 0]) => { const g = new THREE.Group(); g.position.set(...pos); parent.add(g); return g; };
  const pelvis = group(root);
  add(pelvis, ell(b.torso[0] * 1.02, 0.17, b.torso[2] * 1.02), 'pants');
  const chest = group(pelvis, [0, 0.06, 0]);
  add(chest, ell(...b.torso), 'jersey', [b.belly * 0.4, 0.27, 0]);
  add(chest, ell(b.torso[0] * 1.03, 0.045, b.torso[2] * 1.03), 'trim', [0, 0.05, 0]);
  const sh = 0.5;
  add(chest, ell(...b.pads), 'jersey', [0, sh, 0]);
  for (const f of [1, -1]) for (const z of [-0.075, 0.075]) add(chest, new THREE.BoxGeometry(0.04, 0.2, 0.06), 'trim', [f * (b.torso[0] + 0.0 + (f > 0 ? b.belly * 0.5 : 0)), 0.35, z]);
  const neck = group(chest, [0.03, sh + 0.14, 0]);
  add(neck, limb(0.1, 0.09, 0.1), 'skin', [0, 0.06, 0]);
  const head = group(neck, [0.03, 0.2, 0]);
  add(head, ell(0.235, 0.225, 0.2), 'helmet', [0, 0.03, 0], { gloss: 0.75 });
  add(head, ell(0.24, 0.232, 0.04), 'trim', [-0.004, 0.034, 0], { gloss: 0.4 });
  add(head, ell(0.13, 0.13, 0.135), 'skin', [0.125, -0.035, 0]);
  for (const y of [-0.02, -0.085, -0.145]) { const t = new THREE.TorusGeometry(0.165, 0.016, 8, 20, Math.PI * 0.95); add(head, t, 'neutral', [0.09, y, 0], { rot: [Math.PI / 2, 0, -Math.PI / 2 + 0.08], level: 0.72 }); }
  add(head, new THREE.CylinderGeometry(0.014, 0.014, 0.15, 8), 'neutral', [0.255, -0.08, 0], { level: 0.72 });
  const arms = {}, legs = {};
  for (const [k, z] of [['r', 1], ['l', -1]]) {
    const s = group(chest, [0, sh, z * (b.pads[2] - 0.07)]);
    add(s, limb(UPPER * 0.55, b.arm * 1.45, b.arm * 1.25), 'jersey');
    add(s, ell(b.arm * 1.33, 0.035, b.arm * 1.33), 'trim', [0, -UPPER * 0.55, 0]);
    add(s, limb(UPPER, b.arm, b.arm * 0.88), 'skin');
    const e = group(s, [0, -UPPER, 0]);
    add(e, limb(FORE, b.arm * 0.88, b.arm * 0.7), 'skin');
    const hand = group(e, [0, -FORE - 0.04, 0]);
    add(hand, ell(b.arm * 0.85, b.arm * 1.05, b.arm * 0.75), 'neutral', [0, 0, 0], { level: 0.92 });
    arms[k] = { s, e, hand };
    const hip = group(pelvis, [0, -0.06, z * b.hip]);
    add(hip, limb(THIGH, b.thigh, b.thigh * 0.74), 'pants');
    const kn = group(hip, [0, -THIGH, 0]);
    add(kn, limb(SHIN * 0.3, b.thigh * 0.74, b.calf * 1.1), 'pants');
    add(kn, limb(SHIN * 0.92, b.calf, b.calf * 0.72), 'trim', [0, -0.02, 0]);
    add(kn, limb(0.12, b.calf * 0.86, b.calf * 0.8), 'neutral', [0, -SHIN * 0.72, 0], { level: 0.95 });
    const foot = group(kn, [0, -SHIN, 0]);
    add(foot, ell(0.155, 0.072, 0.082), 'neutral', [0.06, -0.03, 0], { level: 0.3 });
    legs[k] = { hip, kn, foot };
  }
  const ball = new THREE.Group();
  const bm = new THREE.Mesh(ell(0.17, 0.1, 0.1), material('ball', 1, 0.2)); ball.add(bm); meshes.push(bm);
  const lace = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.02, 0.03), material('neutral', 1)); lace.position.y = 0.095; ball.add(lace); meshes.push(lace);
  const fig = { root, pelvis, chest, neck, head, arms, legs, ball, meshes };

  fig.pose = p => {
    const v = (a, d) => a ?? d;
    root.position.set(0, 0, 0); root.rotation.set(0, 0, 0);
    pelvis.rotation.set(v(p.roll, 0), v(p.turn, 0), -v(p.tip, 0), 'YXZ');
    chest.rotation.set(v(p.side, 0), v(p.twist, 0), -v(p.lean, 0.1), 'YXZ');
    neck.rotation.set(0, -v(p.twist, 0) * 0.8, v(p.look, v(p.lean, 0.1) * 0.8));
    for (const [k, z] of [['r', 1], ['l', -1]]) {
      const [sw, out, el, tw] = p['arm' + k] ?? [0, 0.15, 0.3, 0];
      arms[k].s.rotation.set(-z * out, 0, sw, 'XYZ'); arms[k].e.rotation.set(z * (tw ?? 0), 0, el);
      const [hs, ho, kb] = p['leg' + k] ?? [0, 0.08, 0];
      legs[k].hip.rotation.set(-z * ho, 0, hs, 'XYZ'); legs[k].kn.rotation.set(0, 0, -kb);
      legs[k].foot.rotation.set(0, 0, v(p['foot' + k], Math.max(-0.5, Math.min(0.4, kb - hs - v(p.tip, 0)))));
    }
    ball.removeFromParent();
    if (p.ball) { const [k, x, y, z, rot] = p.ball; (k === 'chest' ? chest : arms[k].hand).add(ball); ball.position.set(x, y, z); ball.rotation.set(0, 0, rot ?? 0); }
    root.updateMatrixWorld(true);
    let low = Infinity; const q = new THREE.Vector3();
    for (const m of meshes) { if (!inTree(m, root)) continue; const a = m.geometry.attributes.position; for (let i = 0; i < a.count; i += 3) low = Math.min(low, q.fromBufferAttribute(a, i).applyMatrix4(m.matrixWorld).y); }
    root.position.y = -low + v(p.air, 0);
  };
  return fig;
}
const inTree = (o, r) => { while (o) { if (o === r) return true; o = o.parent; } return false; };

/* ---------------- poses ---------------- */
const S = Math.sin, TAU = Math.PI * 2;
const mix = (a, b, t) => (Array.isArray(a) ? Array.from({ length: Math.max(a.length, b.length) }, (_, i) => mix(a[i] ?? 0, b[i] ?? 0, t)) : a + (b - a) * t);
/** in-between of key poses, t from 0 to 1 */
function tween(keys, t) {
  const x = Math.min(keys.length - 1.0001, t * (keys.length - 1)), i = Math.floor(x), f = x - i, a = keys[i], b = keys[i + 1], o = {};
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) o[k] = k === 'ball' ? (f < 0.5 ? a.ball : b.ball) : a[k] === undefined ? b[k] : b[k] === undefined ? a[k] : mix(a[k], b[k], f);
  return o;
}
const leg = (ph, sp) => { const s = S(ph), c = Math.cos(ph); return [0.15 + s * 0.85 * sp, 0.05, 0.25 + Math.max(0, c) * 1.45 * sp + Math.max(0, -s) * 0.25]; };
const TUCK = [-0.25, 0.22, 1.75, -0.35];
function run(t, sp = 1, carry = false) {
  const ph = t * TAU;
  const o = { lean: 0.3 * sp + 0.06, twist: S(ph) * 0.22, legr: leg(ph, sp), legl: leg(ph + Math.PI, sp), air: Math.abs(Math.cos(ph)) * 0.07 * sp,
    armr: [-S(ph) * 0.95 * sp, 0.16, 1.45], arml: [S(ph) * 0.95 * sp, 0.16, 1.45] };
  if (carry) { o.armr = TUCK; o.ball = ['r', 0.0, 0.02, -0.1, 1.1]; }
  return o;
}
const GUARD = { lean: 0.5, armr: [1.15, 0.12, 0.75], arml: [1.15, 0.12, 0.75] };

/** every animation: number of pictures and the pose at step i */
const COMMON = {
  ready: [1, () => ({ lean: 0.55, armr: [0.25, 0.2, 0.7], arml: [0.25, 0.2, 0.7], legr: [0.55, 0.2, 0.85], legl: [0.55, 0.2, 0.85] })],
  stand: [1, () => ({ lean: 0.06, armr: [0.05, 0.2, 0.35], arml: [0.05, 0.2, 0.35], legr: [0.08, 0.12, 0.1], legl: [0.02, 0.12, 0.06] })],
  run: [8, i => run(i / 8)],
  block: [4, i => { const p = S(i / 4 * TAU) * 0.35; return { ...GUARD, twist: p * 0.3, armr: [1.35 + p * 0.3, 0.1, 0.35], arml: [1.35 - p * 0.3, 0.1, 0.35], legr: [0.35 + p, 0.2, 0.7], legl: [0.35 - p, 0.2, 0.7] }; }],
  fall: [4, i => tween([
    { tip: 0.1, lean: 0.35, armr: [0.6, 0.5, 0.6], arml: [0.4, 0.6, 0.6], legr: [0.5, 0.1, 0.9], legl: [-0.3, 0.1, 0.6] },
    { tip: 0.6, lean: 0.4, armr: [1.3, 0.5, 0.4], arml: [1.1, 0.7, 0.4], legr: [0.2, 0.15, 1.2], legl: [-0.4, 0.15, 0.9], air: 0.12 },
    { tip: 1.25, lean: 0.12, armr: [2.2, 0.5, 0.4], arml: [1.9, 0.7, 0.5], legr: [-0.05, 0.2, 0.8], legl: [-0.1, 0.2, 0.4], look: 0.4 },
    { tip: 1.5, lean: 0.02, armr: [2.4, 0.6, 0.6], arml: [2.0, 0.8, 0.7], legr: [0.1, 0.25, 0.35], legl: [0, 0.22, 0.1], look: 0.3 }], i / 3)],
  dive: [4, i => tween([
    { tip: 0.2, lean: 0.55, armr: [0.9, 0.4, 0.7], arml: [0.9, 0.4, 0.7], legr: [0.7, 0.1, 1.0], legl: [-0.4, 0.1, 0.5] },
    { tip: 0.75, lean: 0.4, armr: [1.7, 0.35, 0.3], arml: [1.7, 0.35, 0.3], legr: [0.1, 0.1, 0.8], legl: [-0.5, 0.1, 0.4], air: 0.16, look: 0.6 },
    { tip: 1.2, lean: 0.2, armr: [2.2, 0.3, 0.4], arml: [2.2, 0.3, 0.4], legr: [-0.1, 0.15, 0.5], legl: [-0.3, 0.12, 0.4], air: 0.1, look: 0.7 },
    { tip: 1.5, lean: 0.0, armr: [2.5, 0.35, 0.5], arml: [2.5, 0.35, 0.5], legr: [0, 0.2, 0.3], legl: [-0.05, 0.15, 0.15], look: 0.5 }], i / 3)],
  cele: [4, i => { const u = Math.abs(S(i / 4 * Math.PI)); return { lean: -0.05, armr: [2.75, 0.35, 0.25 + u * 0.3], arml: [2.75, 0.35, 0.25 + u * 0.3], legr: [0.1 + u * 0.4, 0.15, 0.15 + u * 0.8], legl: [0.05 + u * 0.15, 0.15, 0.15 + u * 0.5], air: u * 0.3, look: 0.15 }; }],
};
export const ANIMS = {
  big: { ...COMMON, stance: [1, () => ({ tip: 0.75, lean: 0.75, armr: [1.45, 0.02, 0.02], arml: [0.9, 0.25, 1.2], legr: [1.15, 0.3, 1.75], legl: [1.6, 0.3, 1.9], look: 1.0 })] },
  skill: {
    ...COMMON,
    split: [1, () => ({ lean: 0.32, armr: [0.1, 0.15, 0.6], arml: [0.3, 0.15, 0.7], legr: [-0.35, 0.08, 0.45], legl: [0.6, 0.08, 0.6] })],
    under: [1, () => ({ lean: 0.5, armr: [0.75, -0.1, 0.35], arml: [0.75, -0.1, 0.35], legr: [0.5, 0.18, 0.8], legl: [0.4, 0.18, 0.7] })],
    carry: [8, i => run(i / 8, 1, true)],
    drop: [6, i => { const r = run(i / 6, 0.55); return { ...r, lean: 0.08, armr: [0.65, 0.05, 1.65, -0.45], arml: [0.65, 0.05, 1.65, -0.45], ball: ['r', 0.02, -0.03, -0.12, 0.6] }; }],
    throw: [6, i => { const L = { legr: [-0.4, 0.12, 0.35], legl: [0.5, 0.12, 0.25] }, H = ['r', 0.03, -0.08, 0, 1.2];
      return tween([
        { lean: 0.02, twist: -0.3, armr: [0.65, 0.05, 1.65, -0.45], arml: [0.65, 0.05, 1.65, -0.45], ...L, ball: H },
        { lean: -0.12, twist: -0.75, armr: [0.9, 1.25, 1.7], arml: [1.2, 0.3, 0.4], ...L, ball: H },
        { lean: -0.08, twist: -0.6, armr: [2.1, 0.7, 1.2], arml: [1.1, 0.35, 0.4], ...L, ball: H },
        { lean: 0.18, twist: 0.25, armr: [2.6, 0.25, 0.25], arml: [0.4, 0.4, 0.9], legr: [-0.45, 0.1, 0.6], legl: [0.5, 0.12, 0.35] },
        { lean: 0.35, twist: 0.55, armr: [1.5, -0.05, 0.15], arml: [0, 0.4, 1.0], legr: [-0.35, 0.1, 0.8], legl: [0.5, 0.12, 0.45] },
        { lean: 0.35, twist: 0.6, armr: [0.6, -0.3, 0.3], arml: [-0.2, 0.35, 1.0], legr: [0.1, 0.1, 0.8], legl: [0.45, 0.12, 0.45] }], i / 5); }],
    catch: [3, i => tween([
      { lean: 0.1, armr: [1.3, 0.05, 0.9, -0.2], arml: [1.3, 0.05, 0.9, -0.2], legr: [0.7, 0.05, 0.9], legl: [-0.5, 0.05, 0.6] },
      { lean: -0.05, armr: [2.35, -0.05, 0.3, -0.2], arml: [2.35, -0.05, 0.3, -0.2], legr: [0.9, 0.05, 1.2], legl: [-0.3, 0.05, 0.4], air: 0.3, look: 0.2 },
      { lean: 0.1, armr: [0.9, 0.0, 1.6, -0.4], arml: [0.9, 0.0, 1.6, -0.4], legr: [0.6, 0.05, 0.7], legl: [-0.2, 0.05, 0.4], air: 0.05, ball: ['r', 0.02, -0.03, -0.12, 0.6] }], i / 2)],
    kick: [5, i => tween([
      { lean: 0.2, armr: [-0.5, 0.5, 0.5], arml: [0.6, 0.6, 0.4], legr: [-0.9, 0.05, 1.3], legl: [0.4, 0.05, 0.4] },
      { lean: 0.05, armr: [-0.6, 0.7, 0.4], arml: [0.8, 0.8, 0.3], legr: [0.0, 0.05, 0.9], legl: [0.15, 0.05, 0.25] },
      { lean: -0.1, armr: [-0.6, 0.8, 0.3], arml: [0.9, 0.7, 0.3], legr: [0.9, 0.02, 0.15], legl: [0.0, 0.05, 0.15] },
      { lean: -0.15, armr: [-0.6, 0.7, 0.3], arml: [1.2, 0.5, 0.3], legr: [1.75, -0.05, 0.1], legl: [-0.15, 0.05, 0.05], air: 0.06 },
      { lean: 0.1, armr: [-0.2, 0.4, 0.5], arml: [0.6, 0.4, 0.5], legr: [0.7, 0.05, 0.6], legl: [-0.1, 0.05, 0.2] }], i / 4)],
    kneel: [1, () => ({ lean: 0.25, armr: [0.6, 0.05, 1.5, -0.4], arml: [0.6, 0.05, 1.5, -0.4], legr: [-0.05, 0.1, 1.55], legl: [1.45, 0.1, 1.5], ball: ['r', 0.02, -0.03, -0.12, 0.6] })],
  },
};
/** directions drawn: right, up-right, up, down-right, down (the left ones are mirrored in the game) */
export const DIRS = { e: 0, ne: 45, n: 90, se: -45, s: -90 };

/* ---------------- taking the pictures ---------------- */
export function makeStudio() {
  const SS = 3, size = CELL * SS;
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true, premultipliedAlpha: true });
  r.setSize(size, size); r.setClearColor(0, 0); r.outputColorSpace = THREE.LinearSRGBColorSpace;
  const scene = new THREE.Scene(), half = CELL / PX / 2;
  const cam = new THREE.OrthographicCamera(-half, half, half, -half, 0.1, 50);
  // the spot on the grass under the player lands at (CELL/2, CELL*0.7)
  const up = CELL * 0.2 / PX;
  cam.position.set(0, S(TILT) * 20, Math.cos(TILT) * 20); cam.lookAt(0, 0, 0); cam.top = half + up; cam.bottom = -half + up; cam.updateProjectionMatrix();
  const turn = new THREE.Group(); scene.add(turn);
  const gl = r.getContext(), buf = new Uint8Array(size * size * 4);
  const figs = { skill: makeFigure('skill'), big: makeFigure('big') };
  const shot = () => {
    r.render(scene, cam); gl.readPixels(0, 0, size, size, gl.RGBA, gl.UNSIGNED_BYTE, buf);
    const out = new Uint8Array(CELL * CELL * 3), n = SS * SS;
    for (let y = 0; y < CELL; y++) for (let x = 0; x < CELL; x++) for (let c = 0; c < 3; c++) {
      let v = 0; for (let j = 0; j < SS; j++) for (let i = 0; i < SS; i++) v += buf[((size - 1 - (y * SS + j)) * size + x * SS + i) * 4 + c];
      out[(y * CELL + x) * 3 + c] = Math.round(v / n);
    }
    return out;
  };
  /** three RGB pictures: [jersey pants helmet] [trim skin neutral] [ball alpha -] */
  return function photograph(build, anim, i, dir) {
    const f = figs[build]; turn.clear(); turn.add(f.root); turn.rotation.y = DIRS[dir] * Math.PI / 180;
    f.pose(ANIMS[build][anim][1](i));
    // a dark outline: the same shapes, slightly bigger and inside out
    const hull = []; f.root.traverse(o => { if (o.isMesh) hull.push(o); });
    const shells = hull.map(o => { const m = material('ink'); m.side = THREE.BackSide; m.uniforms.grow.value = 0.03; m.uniforms.flat_.value = 1; const s = new THREE.Mesh(o.geometry, m); o.add(s); return s; });
    const pics = [0, 1, 2].map(k => {
      for (const o of hull) {
        const { layer, level } = o.material.userData, [pic, ch] = LAYER[layer], u = o.material.uniforms;
        u.paint.value.set(0, 0, 0); u.shine.value.set(0, 0, k === 1 ? 1 : 0); u.flat_.value = k === 2 && layer !== 'ball' ? 1 : 0;
        if (pic === k) u.paint.value.setComponent(ch, level);
        if (k === 2) { u.paint.value.y = 1; }
      }
      for (const s of shells) s.material.uniforms.paint.value.set(0, k === 2 ? 1 : 0, 0);
      return shot();
    });
    shells.forEach(s => { s.removeFromParent(); s.material.dispose(); });
    return pics;
  };
}
