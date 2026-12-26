import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { plates } from './moves.js';
export const paint = new T.MeshLambertMaterial({ vertexColors: true });
export class Build {                                   // 把很多小零件併成一個網格，省繪圖次數
  constructor() { this.g = []; }
  add(geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone(); g.deleteAttribute('uv');
    g.applyMatrix4(new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), new T.Vector3(1, 1, 1)));
    const c = new T.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
    g.setAttribute('color', new T.BufferAttribute(a, 3)); this.g.push(g); return this;
  }
  box(c, w, h, d, x, y, z, rx, ry, rz) { return this.add(new T.BoxGeometry(w, h, d), c, x, y, z, rx, ry, rz); }
  cyl(c, r, h, x, y, z, rx, ry, rz, n = 12, r2 = r) { return this.add(new T.CylinderGeometry(r2, r, h, n), c, x, y, z, rx, ry, rz); }
  geo() { return mergeGeometries(this.g); }
  mesh() { return new T.Mesh(this.geo(), paint); }
}
const cache = new Map(), memo = (k, f) => { if (!cache.has(k)) cache.set(k, f()); return cache.get(k); };
const H = Math.PI / 2;
const PC = { 25: '#c93427', 20: '#2560b4', 15: '#e0a81c', 10: '#28804c', 5: '#eceff0', 2.5: '#c93427', 1.25: '#9aa5ab' };
const PR = { 25: [0.225, 0.055], 20: [0.225, 0.047], 15: [0.225, 0.04], 10: [0.225, 0.032], 5: [0.17, 0.025], 2.5: [0.13, 0.02], 1.25: [0.1, 0.016] };
export const barGeo = (kg, full) => memo(`b${kg}${full}`, () => {
  const b = new Build(), p = plates(kg);
  b.cyl('#b9c2c7', 0.014, 1.32, 0, 0, 0, 0, 0, H, 8);
  for (const s of [1, -1]) {
    b.cyl('#d3dade', 0.025, 0.4, s * 0.86, 0, 0, 0, 0, H, 10).cyl('#8b969c', 0.036, 0.02, s * 0.66, 0, 0, 0, 0, H, 12);
    let x = 0.675;
    const list = [...p.side]; if (full && !list.some((v) => v >= 10)) list.unshift(0);   // 硬舉一定要有大片墊高
    for (const v of list.slice(0, 8)) {
      const [r, w] = v ? PR[v] : [0.225, 0.02];
      b.cyl(v ? PC[v] : '#3a444a', r, w, s * (x + w / 2), 0, 0, 0, 0, H, 24).cyl('#c3cbcf', r * 0.3, w + 0.006, s * (x + w / 2), 0, 0, 0, 0, H, 14); x += w + 0.004;
    }
  }
  return b.geo();
});
export const dbGeo = (kg) => memo('d' + kg, () => {
  const r = 0.042 + Math.min(40, kg) * 0.0012, w = 0.05 + Math.min(40, kg) * 0.0018, b = new Build().cyl('#c3cbcf', 0.015, 0.14, 0, 0, 0, H, 0, 0, 8);
  for (const s of [1, -1]) b.cyl('#2c343a', r, w, 0, 0, s * (0.065 + w / 2), H, 0, 0, 6).cyl('#8b969c', r * 0.5, 0.006, 0, 0, s * (0.067 + w), H, 0, 0, 6);
  return b.geo();
});
const KC = (kg) => (kg >= 28 ? '#d9661f' : kg >= 24 ? '#28804c' : kg >= 20 ? '#7a4f9c' : kg >= 16 ? '#e0a81c' : kg >= 12 ? '#2560b4' : kg >= 8 ? '#c7568a' : '#8b969c');
export const kbGeo = (kg) => memo('k' + kg, () => {      // 原點在把手，壺身朝 -y
  const r = 0.068 + Math.min(40, kg) * 0.0012, d = 0.05 + r;
  return new Build().add(new T.TorusGeometry(0.045, 0.012, 6, 14), '#39434a', 0, -0.03, 0).add(new T.SphereGeometry(r, 14, 10), KC(kg), 0, -d - 0.02, 0).cyl('#39434a', r * 0.62, 0.02, 0, -d - r * 0.9 - 0.02, 0, 0, 0, 0, 14).geo();
});
export const plateGeo = (kg) => memo('p' + kg, () => { const r = kg >= 15 ? 0.17 : kg >= 8 ? 0.14 : 0.11; return new Build().cyl(kg >= 15 ? PC[15] : kg >= 8 ? PC[10] : PC[5], r, 0.035, 0, 0, 0, H, 0, 0, 22).cyl('#c3cbcf', r * 0.25, 0.04, 0, 0, 0, H, 0, 0, 12).geo(); });

// 飲料：原點在杯子中間，手握的位置
export const DRINKS = ['水', '運動飲料', '咖啡', '珍珠奶茶', '高蛋白'];
export const drinkGeo = (n) => memo('c' + n, () => {
  const b = new Build(), cy = (c, r, h, y, r2 = r) => b.cyl(c, r, h, 0, y, 0, 0, 0, 0, 14, r2);
  if (n === 0) { cy('#8fd0ea', 0.034, 0.17, 0); cy('#f4f8fa', 0.0348, 0.05, 0.01); cy('#8fd0ea', 0.034, 0.03, 0.1, 0.016); cy('#2560b4', 0.017, 0.022, 0.125); }
  else if (n === 1) { cy('#f0a02c', 0.036, 0.16, 0); cy('#2560b4', 0.0368, 0.06, 0.005); cy('#f0a02c', 0.036, 0.03, 0.095, 0.02); cy('#f4f8fa', 0.021, 0.03, 0.125); }
  else if (n === 2) { cy('#f7f4ee', 0.03, 0.13, 0, 0.04); cy('#6b4630', 0.036, 0.055, 0, 0.0395); cy('#2f2620', 0.042, 0.016, 0.07); }
  else if (n === 3) { cy('#d9b48a', 0.032, 0.16, 0, 0.043); cy('#2f211b', 0.0335, 0.045, -0.057, 0.0365); cy('#f4f8fa', 0.045, 0.012, 0.085); b.cyl('#c93427', 0.006, 0.13, 0, 0.13, 0.008, 0.12, 0, 0, 8); }
  else { cy('#3a444b', 0.036, 0.15, 0, 0.042); cy('#c93427', 0.044, 0.04, 0.09); cy('#1b252c', 0.014, 0.03, 0.12); }
  return b.geo();
});
