import * as T from 'three';
import { DIM } from './moves.js';
import { paint, barGeo, dbGeo, kbGeo, plateGeo, drinkGeo } from './items.js';

export const LOOK = {
  body: ['女', '男', '不指定'], build: ['纖細', '標準', '壯碩'],
  skin: ['#fbe0cd', '#f2c9a8', '#e3ae85', '#cd9264', '#ab7348', '#885737', '#66402a', '#47291b'],
  hair: ['短髮', '平頭', '鮑伯頭', '長髮', '馬尾', '丸子頭', '捲髮', '運動頭巾', '棒球帽'],
  hairColor: ['#1f1b1a', '#4a2f22', '#7d5030', '#b98645', '#d9c08a', '#8d9499', '#a83a2c', '#3c5c9a', '#4f8f7a'],
  top: ['短袖', '長袖', '帽 T'], bottom: ['長褲', '及膝短褲'],
  topColor: ['#e9edee', '#2b3440', '#c93427', '#e07b2a', '#e0a81c', '#28804c', '#2f8c94', '#2560b4', '#6f529c', '#cc6d92'],
  bottomColor: ['#2b3440', '#5b6770', '#8b7a63', '#24406e', '#2c5a46', '#6b2f35', '#4a3b66', '#b9c0c4'],
  shoeColor: ['#eef1f2', '#2b3440', '#c93427', '#e0a81c', '#2f8c94', '#2560b4'],
};
export const cleanLook = (l = {}) => Object.fromEntries(Object.keys(LOOK).map((k) => [k, Number.isInteger(l[k]) && l[k] >= 0 && l[k] < LOOK[k].length ? l[k] : 0]));
export const randomLook = () => Object.fromEntries(Object.keys(LOOK).map((k) => [k, Math.floor(Math.random() * LOOK[k].length)]));

// 一圈一圈橢圓疊成的形狀：[高度, 半寬, 半厚, 前後偏移]
function loft(rings, n = 16) {
  const p = [], ix = [], all = [[rings[0][0], 0, 0, rings[0][3] || 0], ...rings, [rings.at(-1)[0], 0, 0, rings.at(-1)[3] || 0]];
  for (const [y, w, d, z = 0] of all) for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; p.push(Math.cos(a) * w, y, Math.sin(a) * d + z); }
  for (let r = 0; r < all.length - 1; r++) for (let i = 0; i < n; i++) { const a = r * n + i, b = r * n + ((i + 1) % n); ix.push(a, a + n, b, b, a + n, b + n); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
function cap(r0, r1, L, a = true, b = true) {            // 兩端圓頭的一段手腳，從 y=0 到 y=L
  const v = [];
  if (a) for (let i = 0; i <= 4; i++) { const t = (i / 4) * Math.PI / 2; v.push(new T.Vector2(Math.sin(t) * r0, -Math.cos(t) * r0)); } else v.push(new T.Vector2(0, 0), new T.Vector2(r0, 0));
  if (b) for (let i = 0; i <= 4; i++) { const t = (i / 4) * Math.PI / 2; v.push(new T.Vector2(Math.cos(t) * r1, L + Math.sin(t) * r1)); } else v.push(new T.Vector2(r1, L), new T.Vector2(0.0001, L));
  return new T.LatheGeometry(v, 10);
}
const ball = (r, sx = 1, sy = 1, sz = 1, w = 14, h = 10) => new T.SphereGeometry(r, w, h).scale(sx, sy, sz);
const lam = (c) => new T.MeshLambertMaterial({ color: c });
const V = () => new T.Vector3(), UP = new T.Vector3(0, 1, 0), X = new T.Vector3(1, 0, 0);
const A = V(), B = V(), C = V(), D = V(), E = V(), Q = new T.Quaternion(), M4 = new T.Matrix4();
const { L1, L2, SH, THIGH, SHIN } = DIM;
const disc = new T.CircleGeometry(0.34, 20).rotateX(-Math.PI / 2), shade = new T.MeshBasicMaterial({ color: '#0b1418', transparent: true, opacity: 0.28, depthWrite: false });
const bandMat = lam('#d9661f'), beltMat = lam('#39434a');

// 整個人併成一個網格，頭、身體、每段手腳各當一根骨頭：一個人只要畫一次，人多才跑得動
const bodyMat = new T.MeshLambertMaterial({ vertexColors: true });
function bake(root, list, bones) {
  const pos = [], nor = [], col = [], si = [], sw = [], ix = [], v = new T.Vector3(), n3 = new T.Matrix3(), m = new T.Matrix4();
  for (const { o, bone } of list) {
    m.identity(); if (o.parent !== root) { o.updateMatrix(); m.copy(o.matrix); } n3.getNormalMatrix(m); const p = o.geometry.attributes.position, q = o.geometry.attributes.normal, c = o.material.color, base = pos.length / 3, b = bones.indexOf(bone);
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m); pos.push(v.x, v.y, v.z); v.fromBufferAttribute(q, i).applyMatrix3(n3).normalize(); nor.push(v.x, v.y, v.z); col.push(c.r, c.g, c.b); si.push(b, 0, 0, 0); sw.push(1, 0, 0, 0); }
    const x = o.geometry.index; if (x) for (let i = 0; i < x.count; i++) ix.push(base + x.getX(i)); else for (let i = 0; i < p.count; i++) ix.push(base + i); o.geometry.dispose();
  }
  const g = new T.BufferGeometry(); for (const [k, a] of [['position', pos], ['normal', nor], ['color', col]]) g.setAttribute(k, new T.Float32BufferAttribute(a, 3)); g.setAttribute('skinIndex', new T.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new T.Float32BufferAttribute(sw, 4)); g.setIndex(ix); return g;
}

export class Avatar {
  constructor(look, cast = true) { this.cast = cast; this.g = new T.Group(); this.parts = {}; this.items = []; this.itemKey = ''; this.setLook(look); }
  setLook(l) {
    this.look = l = cleanLook(l);
    this.dispose(); for (const c of [...this.g.children]) if (!this.items.includes(c)) this.g.remove(c);
    const vis = this.parts.shadow?.visible ?? true, k = [0.92, 1, 1.13][l.build], f = l.body === 0, m = l.body === 1, sw = (f ? 0.162 : m ? 0.192 : 0.178) * (1 + (k - 1) * 0.6);
    this.sw = sw;
    const mt = { skin: lam(LOOK.skin[l.skin]), top: lam(LOOK.topColor[l.topColor]), bot: lam(LOOK.bottomColor[l.bottomColor]), shoe: lam(LOOK.shoeColor[l.shoeColor]), hair: lam(LOOK.hairColor[l.hairColor]), dark: lam('#23201f'), sole: lam('#f3f5f5'), lip: lam(new T.Color(LOOK.skin[l.skin]).multiplyScalar(0.62)) };
    const all = [], P = this.parts = {}, mesh = (n, g, mat, to = this.g) => { const o = new T.Mesh(g, mat); to.add(o); if (n) P[n] = o; all.push(o); return o; };
    P.shadow = new T.Mesh(disc, shade); P.shadow.renderOrder = 1; P.shadow.visible = vis; this.g.add(P.shadow);
    // 軀幹：上衣下襬蓋過褲頭，怎麼動都不會露出肚子
    const torso = P.torso = new T.Group(); this.g.add(torso);
    const wa = (f ? 0.132 : 0.152) * k, hi = (f ? 0.165 : 0.158) * k, ch = (f ? 0.158 : m ? 0.186 : 0.172) * k, hood = l.top === 2, lo = hood ? 1.07 : 1;
    mesh('', loft([[-0.13, hi * 0.55, 0.09 * k], [-0.09, hi * 0.95, 0.118 * k], [0, hi, 0.122 * k], [0.1, wa * 1.02, 0.108 * k]]), mt.bot, torso);
    mesh('', loft([[-0.055, hi * 1.07 * lo, 0.13 * k * lo], [0.03, hi * 1.04 * lo, 0.127 * k * lo], [0.13, wa * 1.08 * lo, 0.116 * k * lo], [0.27, ch * 0.97 * lo, 0.124 * k * lo, 0.004], [0.37, ch * 1.04 * lo, 0.124 * k * lo, 0.004], [0.43, sw * 1.12, 0.104 * k], [0.468, sw * 0.98, 0.09 * k], [0.5, sw * 0.62, 0.074], [0.535, 0.066, 0.062]], 18), mt.top, torso);
    if (hood) { mesh('', new T.TorusGeometry(0.083, 0.036, 8, 16).rotateX(1.25), mt.top, torso).position.set(0, 0.52, -0.035); mesh('', new T.BoxGeometry(0.2, 0.09, 0.02), mt.top, torso).position.set(0, 0.1, 0.12 * k); }
    mesh('', cap(0.052, 0.05, 0.12), mt.skin, torso).position.set(0, 0.48, 0);
    // 頭
    const head = P.head = new T.Group(); this.g.add(head);
    mesh('', loft([[-0.135, 0.035, 0.035, 0.03], [-0.12, 0.06, 0.066, 0.02], [-0.07, 0.096, 0.104, 0.008], [0, 0.116, 0.124], [0.06, 0.115, 0.122], [0.11, 0.09, 0.096], [0.14, 0.05, 0.055], [0.15, 0.015, 0.016]], 18), mt.skin, head);
    for (const s of [1, -1]) {
      mesh('', ball(0.026, 0.5, 1, 0.8, 8, 6), mt.skin, head).position.set(s * 0.117, -0.01, -0.005);
      mesh('', ball(0.0145, 1, 1.35, 0.5, 8, 6), mt.dark, head).position.set(s * 0.043, 0.004, 0.115);
      const b = mesh('', new T.BoxGeometry(0.036, 0.007, 0.008), mt.hair, head); b.position.set(s * 0.043, 0.037, 0.113); b.rotation.z = -s * 0.1;
    }
    mesh('', ball(0.014, 1, 0.9, 1, 8, 6), mt.skin, head).position.set(0, -0.026, 0.122);
    const mouth = mesh('', new T.TorusGeometry(0.022, 0.0042, 5, 10, Math.PI * 0.7).rotateZ(Math.PI * 1.15), mt.lip, head); mouth.position.set(0, -0.048, 0.108); mouth.rotation.x = 0.25;
    this.hair(l.hair, mt, head, mesh);
    // 手腳
    const ar = (f ? 0.039 : 0.044) * k, lg = (f ? 0.073 : 0.076) * k, slv = l.top > 0;
    for (const s of ['l', 'r']) {
      mesh(s + 'ua', cap(ar * 1.12, ar * 0.92, L1), mt.skin); mesh(s + 'fa', cap(ar * 0.92, ar * 0.72, L2 - 0.05), mt.skin);
      mesh(s + 'sl', slv ? cap(ar * 1.36, ar * 1.2, L1) : cap(ar * 1.36, ar * 1.4, L1 * 0.66, true, false), mt.top);
      if (slv) mesh(s + 'sf', cap(ar * 1.22, ar * 1.05, L2 - 0.075, true, false), mt.top);
      mesh(s + 'hd', ball(0.041, 0.85, 1.15, 0.95, 10, 8), mt.skin);
      mesh(s + 'th', cap(lg * 1.14, lg * 0.86, THIGH), mt.bot);
      if (l.bottom === 1) { mesh(s + 'kn', cap(lg * 0.87, lg * 0.98, 0.075, true, false), mt.bot); mesh(s + 'sh', cap(lg * 0.74, lg * 0.52, SHIN), mt.skin); mesh(s + 'so', cap(lg * 0.6, lg * 0.6, 0.1), mt.sole); }
      else mesh(s + 'sh', cap(lg * 0.88, lg * 0.7, SHIN - 0.015), mt.bot);
      if (s === 'r') { const t = mesh('tm', cap(0.017, 0.015, 0.075), mt.skin); t.name = 'tm'; }
      const ft = P[s + 'ft'] = new T.Group(); this.g.add(ft);
      mesh('', loft([[-0.058, 0.044, 0.125, 0.045], [-0.03, 0.05, 0.13, 0.045], [0.0, 0.045, 0.09, 0.015], [0.03, 0.043, 0.056, -0.012]], 14), mt.shoe, ft);
      mesh('', loft([[-0.078, 0.046, 0.13, 0.045], [-0.054, 0.052, 0.136, 0.045]], 14), mt.sole, ft);
    }
    // 併起來：原本的零件只留下位置，拿來當骨頭
    const list = all.map((o) => ({ o, bone: o.parent === this.g ? o : o.parent })), bones = [...new Set(list.map((x) => x.bone))], g = bake(this.g, list, bones);
    for (const { o } of list) if (o.parent !== this.g) o.parent.remove(o); const real = bones.map((b) => { const e = new T.Object3D(); this.g.remove(b); this.g.add(e); for (const k in P) if (P[k] === b) P[k] = e; return e; });
    const body = this.body = new T.SkinnedMesh(g, bodyMat); body.castShadow = this.cast; body.boundingSphere = new T.Sphere(new T.Vector3(0, 1.1, 0), 1.7); this.g.add(body); body.bind(new T.Skeleton(real, real.map(() => new T.Matrix4())), new T.Matrix4());
  }
  dispose() { if (this.body) { this.body.geometry.dispose(); this.body.skeleton.dispose(); this.body = null; } }
  hair(h, mt, head, mesh) {
    const put = (g, x, y, z, mat = mt.hair) => { const o = mesh('', g, mat, head); o.position.set(x, y, z); return o; };
    const shell = (r, cut, tilt, sz = 1.06) => put(new T.SphereGeometry(r, 18, 10, 0, Math.PI * 2, 0, cut).scale(1, 1.12, sz).rotateX(-tilt), 0, 0.022, -0.004);
    if (h === 1) return shell(0.124, 1.35, 0.42);
    if (h === 7) { shell(0.125, 1.5, 0.45); const b = put(new T.CylinderGeometry(0.128, 0.13, 0.04, 20, 1, true).scale(1, 1, 1.06), 0, 0.066, -0.004, mt.top); b.material.side = T.DoubleSide; b.rotation.x = -0.12; return; }
    if (h === 8) { shell(0.123, 1.75, 0.6); put(new T.SphereGeometry(0.131, 18, 8, 0, Math.PI * 2, 0, 1.45).scale(1, 1.05, 1.06), 0, 0.045, 0, mt.top); const v = put(new T.CylinderGeometry(0.105, 0.105, 0.012, 18, 1, false, -Math.PI / 2, Math.PI).scale(1, 1, 1.25), 0, 0.062, 0.09, mt.top); v.rotation.x = 0.12; return; }
    if (h === 6) { for (let i = 0; i < 26; i++) { const a = i * 2.4, y = 1 - i / 17, r = Math.sqrt(Math.max(0, 1 - y * y)), z = Math.sin(a) * r; if (z > 0.35 && y < 0.55) continue; put(ball(0.05, 1, 1, 1, 8, 6), Math.cos(a) * r * 0.108, 0.035 + y * 0.115, z * 0.11 - 0.008); } return; }
    shell(0.128, 1.62, 0.5);
    const fr = put(ball(0.07, 1.35, 0.5, 0.5), 0.02, 0.105, 0.082); fr.rotation.z = -0.18; fr.rotation.x = 0.5;
    if (h === 2) put(loft([[-0.11, 0.115, 0.075, -0.055], [-0.05, 0.136, 0.095, -0.045], [0.05, 0.13, 0.1, -0.03]], 16), 0, 0, 0);
    if (h === 3) put(loft([[-0.27, 0.07, 0.03, -0.1], [-0.2, 0.108, 0.045, -0.1], [-0.08, 0.13, 0.08, -0.06], [0.05, 0.13, 0.1, -0.03]], 16), 0, 0, 0);
    if (h === 4) { put(ball(0.034), 0, 0.055, -0.145); const t = put(loft([[-0.24, 0.012, 0.012], [-0.17, 0.034, 0.03], [-0.06, 0.042, 0.036], [0.01, 0.02, 0.02]], 10), 0, 0.05, -0.165); t.rotation.x = 0.16; }
    if (h === 5) put(ball(0.062, 1, 0.9, 1), 0, 0.155, -0.055);
  }
  setItem(it) {                                          // it：{eq,kg,side,load,full}
    const key = it ? JSON.stringify(it) : ''; if (key === this.itemKey) return;
    this.itemKey = key; this.it = it; for (const o of this.items) this.g.remove(o); this.items = [];
    if (!it) return;
    const add = (g, mat = paint) => { const o = new T.Mesh(g, mat); o.castShadow = this.cast; this.items.push(o); this.g.add(o); return o; };
    if (it.eq === 'dk') add(drinkGeo(it.kg));
    else if (it.eq === 'bb') add(barGeo(it.kg, it.full));
    else if (it.eq === 'db' || it.eq === 'kb') { const g = (it.eq === 'db' ? dbGeo : kbGeo)(it.kg); add(g); if (it.load === 'pair' && it.side === 'B') add(g); }
    else if (it.load === 'add') { add(plateGeo(it.kg)); add(new T.CylinderGeometry(0.006, 0.006, 1, 5), beltMat); add(new T.CylinderGeometry(0.006, 0.006, 1, 5), beltMat); }
    else if (it.load === 'assist') { add(new T.CylinderGeometry(0.018, 0.018, 1, 6), bandMat); }
  }
  seg(o, a, b, fix) { if (!o) return; o.position.copy(a); D.subVectors(b, a); const l = D.length() || 1; o.quaternion.setFromUnitVectors(UP, D.divideScalar(l)); if (fix) o.scale.set(1, l, 1); }
  // 兩段骨頭：從 a 到 t，關節往 pole 方向彎
  ik(a, t, l1, l2, pole, mid) {
    D.subVectors(t, a); let d = D.length(); const max = (l1 + l2) * 0.999;
    if (d > max) { t.copy(a).addScaledVector(D, max / d); d = max; } if (d < Math.abs(l1 - l2) + 0.02) d = Math.abs(l1 - l2) + 0.02;
    D.subVectors(t, a).normalize(); E.set(...pole).addScaledVector(D, -E.dot(D)).normalize();
    const c = (l1 * l1 + d * d - l2 * l2) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - c * c));
    return mid.copy(a).addScaledVector(D, c).addScaledVector(E, h);
  }
  // rack：槓在架上的位置；k：0 在架上、1 在手上
  apply(p, rack, k = 1) {
    const P = this.parts, s = Math.sin(p.th), c = Math.cos(p.th), [hx, hy, hz] = p.hip;
    P.torso.position.set(hx, hy, hz); P.torso.rotation.x = p.th;
    const nb = 0.5; A.set(hx, hy + nb * c, hz + nb * s);
    const na = p.th * 0.45 + p.head * 0.55; P.head.position.set(A.x, A.y + 0.2 * Math.cos(na), A.z + 0.2 * Math.sin(na)); P.head.rotation.x = p.head;
    P.shadow.position.set(hx, 0.012, hz + s * 0.2); const sc = 1 + Math.abs(s) * 0.5; P.shadow.scale.set(1, 1, sc);
    const hand = {};
    for (const [q, d] of [['l', 1], ['r', -1]]) {
      A.set(hx + d * this.sw, hy + (SH - 0.02) * c, hz + (SH - 0.02) * s); B.set(...p[q + 'h']); this.ik(A, B, L1, L2, p[q + 'p'], C);
      this.seg(P[q + 'ua'], A, C); this.seg(P[q + 'sl'], A, C); this.seg(P[q + 'fa'], C, B); this.seg(P[q + 'sf'], C, B); this.seg(P[q + 'hd'], B, D.copy(B).multiplyScalar(2).sub(C)); P[q + 'hd'].position.copy(B);
      hand[q] = B.clone();
      A.set(hx + d * 0.088, hy - 0.03 * c, hz - 0.03 * s); B.set(...p[q + 'f']); this.ik(A, B, THIGH, SHIN, p[q + 'k'], C);
      this.seg(P[q + 'th'], A, C); this.seg(P[q + 'sh'], C, B); this.seg(P[q + 'kn'], C, B);
      if (P[q + 'so']) { P[q + 'so'].position.copy(B); P[q + 'so'].rotation.set(0, 0, 0); }
      const ft = P[q + 'ft']; ft.position.copy(B); ft.rotation.set(p[q + 't'], d * 0.18, 0, 'YXZ'); hand['k' + q] = C.clone();
    }
    const tm = p.thumb > 0.5; P.tm.scale.setScalar(tm ? 1 : 0); if (tm) { P.tm.position.copy(hand.r); P.tm.position.y += 0.025; }
    const it = this.it, I = this.items; if (!it) return;
    if (it.eq === 'dk') {                                // 杯子平常是直的，靠近嘴巴才傾斜；珍珠奶茶用吸管，不用傾斜
      const w = (v) => Math.min(1, Math.max(0, v)), y = hand.r.y - hy, z = hand.r.z - hz, tilt = it.kg === 3 ? 0 : w((y - 0.42) / 0.16) * w((0.38 - z) / 0.1) * w((0.8 - y) / 0.1);
      I[0].position.set(hand.r.x + 0.01, hand.r.y + 0.015, hand.r.z + 0.045); I[0].rotation.set(-tilt * (it.kg < 2 ? 1.85 : 0.95), 0, 0);
    } else if (it.eq === 'bb') { A.addVectors(hand.l, hand.r).multiplyScalar(0.5); if (rack) A.lerpVectors(B.set(...rack), A.clone(), k); I[0].position.copy(A); }
    else if (it.eq === 'db' || it.eq === 'kb') {
      const list = it.load === 'one' ? [['m', 0]] : it.side === 'B' ? [['l', 1], ['r', -1]] : it.side === 'L' ? [['l', 1]] : [['r', -1]];
      list.forEach(([q, d], i) => {
        const o = I[i]; if (q === 'm') o.position.addVectors(hand.l, hand.r).multiplyScalar(0.5); else o.position.copy(hand[q]);
        if (it.eq === 'db') { o.rotation.set(0, p.dz * Math.PI / 2, 0); if (q !== 'm') o.position.y -= 0.01; }
        if (p.drop > 0.5) { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); o.quaternion.identity(); o.position.set(q === 'm' ? 0 : d * 0.36, 0.015 - o.geometry.boundingBox.min.y, q === 'm' ? 0.34 : 0.12); return; }   // 打招呼時先放地上
        else { A.set(p.bd[0] + (q === 'm' ? 0 : d * 0.45 * (1 + p.bd[1])), p.bd[1], p.bd[2]).normalize(); o.quaternion.setFromUnitVectors(B.set(0, -1, 0), A); }
      });
    } else if (it.load === 'add') {
      I[0].position.set(hx, hy - 0.42, hz + 0.13); for (const j of [1, 2]) { const d = j === 1 ? 1 : -1; A.set(hx + d * 0.13, hy - 0.02, hz + 0.07); B.set(hx, hy - 0.36, hz + 0.13); this.seg(I[j], B, A, true); I[j].position.addVectors(A, B).multiplyScalar(0.5); }
    } else if (it.load === 'assist') { I[0].visible = k > 0.5; A.set(0, 2.3, 0.02); B.set(hand.kr.x * 0.6, Math.min(hand.kr.y - 0.06, 2), hand.kr.z + 0.07); this.seg(I[0], B, A, true); I[0].position.addVectors(A, B).multiplyScalar(0.5); }
  }
}
