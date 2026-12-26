import * as T from 'three';
import { Build, paint, barGeo } from './items.js';
import { BAR_Y, DECK } from './moves.js';
const H = Math.PI / 2;
export const ROOM = { x: 13, z: 8.6 };
// 器材站：新增器材只要在這裡加一筆。ap＝走到哪裡、ry＝角色面向、rack＝槓的位置（角色座標）
export const STATIONS = [];
const st = (type, x, z, ry, ax, az, rack) => STATIONS.push({ i: STATIONS.length, type, x, z, ry, ap: [ax, az], rack });
for (const x of [-10.6, -7.7, -4.8, -1.9]) st('rack', x, -5.9, 0, x, -4.45, [0, 1.37, 0.3]);
for (const x of [2.2, 5.4, 8.6]) st('bench', x, -5.7, 0, x + 1.35, -4.9, [0, 1.06, -0.66]);
for (const z of [-1.7, 1.2, 4.1]) st('platform', -10.4, z, H, -8.6, z, [0, 0.225, 0.13]);
for (const z of [-2.2, -0.7, 0.8, 2.3]) st('bar', 11.2, z, -H, 9.9, z, null);
for (const x of [3.6, 6.7]) for (const z of [-1.2, 1.7]) st('flat', x, z, 0, x + 0.95, z + 0.3, null);
for (const x of [3.6, 6.7]) st('seat', x, 4.4, 0, x + 0.95, 4.7, null);
for (const x of [-5.4, -2.7, 0]) for (const z of [-1.4, 1.2, 3.8]) st('floor', x, z, 0, x, z, null);
for (const x of [8.3, 9.65, 11]) st('tread', x, 6.2, Math.PI, x, 7.75, null);
// 休息區：在入口旁邊的角落。每個座位也是一個位置，排在最後面，才不會影響原本的編號
const seat = (x, z, ry, ax, az) => st('lounge', x, z, ry, ax, az, null);
for (const z of [6.3, 7.1]) seat(-12.4, z, H, -11.62, z);
for (const x of [-11.45, -10.65, -9.85]) seat(x, 7.98, Math.PI, x, 7.2);
for (const z of [5.95, 6.75]) seat(-9.3, z, -H, -8.65, z);
export const FRIDGE = { x: -12.6, z: 5.25, ap: [-11.85, 5.3] };
export const SHELF = { db: { x: 2.6, z: 7.5, ap: [2.6, 6.55], name: '啞鈴架' }, kb: { x: -3.6, z: 7.5, ap: [-3.6, 6.55], name: '壺鈴架' } };
export const TYPE = { rack: '深蹲架', bench: '臥推架', platform: '硬舉台', bar: '單槓', flat: '平椅', seat: '靠背椅', floor: '自由區', tread: '跑步機', lounge: '休息區' };
export const SPAWN = [-7.2, 6];

// 走路用的格子地圖
const C = 0.2, W = Math.round((ROOM.x * 2) / C), D = Math.round((ROOM.z * 2) / C), wall = new Uint8Array(W * D);
const cell = (x, z) => [Math.floor((x + ROOM.x) / C), Math.floor((z + ROOM.z) / C)];
const block = (x, z, hw, hd, m = 0.26) => { for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) { const a = (i + 0.5) * C - ROOM.x, b = (j + 0.5) * C - ROOM.z; if (Math.abs(a - x) < hw + m && Math.abs(b - z) < hd + m) wall[j * W + i] = 1; } };
for (const s of STATIONS) {
  if (s.type === 'rack') block(s.x, s.z, 1.05, 0.7); if (s.type === 'bench') block(s.x, s.z - 0.3, 1.0, 0.75);
  if (s.type === 'tread') block(s.x, s.z, 0.42, 0.95);
  if (s.type === 'platform') block(s.x + 0.13, s.z, 0.3, 1.1); if (s.type === 'flat' || s.type === 'seat') block(s.x, s.z - 0.2, 0.3, 0.65);
}
block(-12.5, 6.7, 0.42, 0.85, 0.16); block(-10.65, 8.05, 1.25, 0.42, 0.16); block(-10.65, 6.35, 0.4, 0.3, 0.14); for (const z of [5.95, 6.75]) block(-9.3, z, 0.22, 0.22, 0.12); block(FRIDGE.x, FRIDGE.z, 0.3, 0.38, 0.2); block(-12.5, 8.05, 0.5, 0.45, 0.1);
block(11.2, 0.05, 0.35, 3.2); block(SHELF.db.x, 7.65, 2.1, 0.45); block(SHELF.kb.x, 7.65, 1.6, 0.45);
for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) if (i < 2 || j < 2 || i > W - 3 || j > D - 3) wall[j * W + i] = 1;
export const free = (x, z) => { const [i, j] = cell(x, z); return i >= 0 && j >= 0 && i < W && j < D && !wall[j * W + i]; };
export function nearestFree(x, z) {
  if (free(x, z)) return [x, z];
  for (let r = 1; r < 25; r++) for (let a = 0; a < 16; a++) { const p = [x + Math.cos(a * Math.PI / 8) * r * C, z + Math.sin(a * Math.PI / 8) * r * C]; if (free(...p)) return p; }
  return SPAWN;
}
const sight = (a, b) => { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.08); for (let i = 0; i <= n; i++) if (!free(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n)) return false; return true; };
export function route(from, to) {
  from = nearestFree(...from); to = nearestFree(...to);
  if (sight(from, to)) return [to];
  const [si, sj] = cell(...from), [ti, tj] = cell(...to), S = sj * W + si, G = tj * W + ti, g = new Float32Array(W * D).fill(1e9), prev = new Int32Array(W * D).fill(-1), done = new Uint8Array(W * D);
  const heap = [[0, S]]; g[S] = 0;
  const push = (v) => { let i = heap.push(v) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const r = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { let c = i * 2 + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[i][0] <= heap[c][0]) break; [heap[c], heap[i]] = [heap[i], heap[c]]; i = c; } } return r; };
  while (heap.length) {
    const [, k] = pop(); if (done[k]) continue; done[k] = 1; if (k === G) break; const i = k % W, j = (k / W) | 0;
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const n = (j + b) * W + i + a; if (wall[n] || done[n] || (a && b && (wall[j * W + i + a] || wall[(j + b) * W + i]))) continue;
      const v = g[k] + (a && b ? 1.414 : 1); if (v < g[n]) { g[n] = v; prev[n] = k; push([v + Math.hypot(i + a - ti, j + b - tj), n]); }
    }
  }
  if (!done[G]) return [];
  const pts = [to]; for (let k = prev[G]; k >= 0 && k !== S; k = prev[k]) pts.push([((k % W) + 0.5) * C - ROOM.x, (((k / W) | 0) + 0.5) * C - ROOM.z]); pts.push(from); pts.reverse();
  const out = []; let a = 0; while (a < pts.length - 1) { let b = pts.length - 1; while (b > a + 1 && !sight(pts[a], pts[b])) b--; out.push(pts[b]); a = b; }
  return out;
}

function lettering(text, w, h, color, size = 150) {
  const c = Object.assign(document.createElement('canvas'), { width: 1024, height: Math.round(1024 * h / w) }), g = c.getContext('2d');
  g.fillStyle = color; g.font = `900 ${size}px "PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 512, c.height / 2);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
  return new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }));
}

export function buildGym(scene) {
  const b = new Build(), { x: RX, z: RZ } = ROOM, WH = 4.8;
  const steel = '#39454c', steel2 = '#c93427', pad = '#262f35', wood = '#c99a62', chrome = '#c3cbcf';
  // 地板分區
  b.box('#5f7f86', RX * 2, 0.1, RZ * 2, 0, -0.05, 0);
  b.box('#4d6a72', 12.2, 0.012, 4.1, -6.2, 0.002, -6.35).box('#4d6a72', 10.6, 0.012, 3.9, 5.9, 0.002, -6.4);
  b.box('#d8b27c', 8.4, 0.012, 7.9, -2.7, 0.003, 1.3);                       // 自由區木地板
  for (let i = 0; i < 11; i++) b.box('#c39c66', 8.4, 0.004, 0.02, -2.7, 0.0095, -2.3 + i * 0.72);
  b.box('#4d6a72', 5.6, 0.012, 7.6, 5.4, 0.002, 1.9);
  // 牆：後牆一整排窗，看出去是山
  const wallC = '#f7fafa', low = '#c6d9dc';
  b.box(low, RX * 2, 1.0, 0.2, 0, 0.5, -RZ - 0.1).box(wallC, RX * 2, 0.9, 0.2, 0, WH - 0.45, -RZ - 0.1);
  for (let i = 0; i <= 8; i++) b.box('#f3f6f6', i % 8 ? 0.14 : 0.5, 2.9, 0.22, -RX + i * RX / 4, 2.45, -RZ - 0.1);
  b.box('#f3f6f6', RX * 2, 0.07, 0.24, 0, 2.95, -RZ - 0.1).box('#f3f6f6', RX * 2, 0.08, 0.34, 0, 1.03, -RZ - 0.06);
  const sky = new T.Mesh(new T.PlaneGeometry(60, 18), new T.MeshBasicMaterial({ color: '#a9d6ea' })); sky.position.set(0, 6, -RZ - 14); scene.add(sky);
  const ridge = (c, z, base, amp, seed) => { const s = new T.Shape(); s.moveTo(-32, -3); for (let i = 0; i <= 64; i++) { const x = -32 + i; s.lineTo(x, base + amp * (Math.sin(x * 0.21 + seed) * 0.6 + Math.sin(x * 0.53 + seed * 2) * 0.28 + Math.sin(x * 1.3 + seed * 3) * 0.1)); } s.lineTo(32, -3); const m = new T.Mesh(new T.ShapeGeometry(s), new T.MeshBasicMaterial({ color: c })); m.position.z = z; scene.add(m); };
  ridge('#7fb0b8', -RZ - 12, 4.2, 2.4, 1.2); ridge('#4f8a80', -RZ - 9, 2.6, 1.5, 3.3); ridge('#35695a', -RZ - 6, 1.35, 0.7, 5.1);
  // 側牆與前牆只畫朝內那一面，鏡頭在外面時不會擋住
  const side = (w, h, c, x, y, z, ry) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshLambertMaterial({ color: c })); m.position.set(x, y, z); m.rotation.y = ry; scene.add(m); };
  side(RZ * 2, WH - 1, wallC, -RX, 1 + (WH - 1) / 2, 0, H); side(RZ * 2, 1, low, -RX, 0.5, 0, H); side(RZ * 2, WH - 1, wallC, RX, 1 + (WH - 1) / 2, 0, -H); side(RZ * 2, 1, low, RX, 0.5, 0, -H);
  side(RX * 2, WH - 1, wallC, 0, 1 + (WH - 1) / 2, RZ, Math.PI); side(RX * 2, 1, low, 0, 0.5, RZ, Math.PI);
  const say = (t, w, h, c, x, y, z, ry, rx = 0, size) => { const m = lettering(t, w, h, c, size); m.position.set(x, y, z); m.rotation.set(rx, ry, 0, 'YXZ'); scene.add(m); return m; };
  say('一起練', 4.6, 1.5, '#c93427', -RX + 0.02, 3.0, 1.2, H, 0, 260);
  say('一下一下來', 5.6, 1.5, '#2560b4', RX - 0.02, 3.6, 0, -H, 0, 180);
  for (const [t, x, z] of [['深蹲・肩推', -6.25, -4.25], ['臥推', 5.4, -4.35], ['自由區', -2.7, 5.05], ['平椅', 5.15, 3.05], ['靠背椅', 5.15, 5.55], ['跑步機', 9.65, 4.75]]) say(t, 2.6, 0.55, '#f3f6f6', x, 0.02, z, 0, -H, 170);
  say('硬舉台', 2.2, 0.5, '#f3f6f6', -8.3, 0.02, 2.65, H, -H, 170); say('單槓', 2.2, 0.5, '#f3f6f6', 9.4, 0.02, 0.05, -H, -H, 170);
  say('啞鈴', 1.6, 0.5, '#f3f6f6', 2.6, 0.02, 6.1, 0, -H, 230); say('壺鈴', 1.6, 0.5, '#f3f6f6', -3.6, 0.02, 6.1, 0, -H, 230);

  const idle = {};                                       // 沒人用時放在架上的空槓
  const local = (s, x, y, z) => { const c = Math.cos(s.ry), n = Math.sin(s.ry); return [s.x + x * c + z * n, y, s.z - x * n + z * c]; };
  for (const s of STATIONS) {
    const box = (c, w, h, d, x, y, z, rx = 0) => { const p = local(s, x, y, z); b.add(new T.BoxGeometry(w, h, d).rotateX(rx), c, p[0], p[1], p[2], 0, s.ry); };
    if (s.type === 'rack') {
      box('#2f3a40', 2.3, 0.03, 2.2, 0, 0.012, 0.1);
      for (const d of [1, -1]) { box(steel, 0.075, 2.35, 0.075, d * 0.56, 1.18, 0.38); box(steel, 0.075, 2.35, 0.075, d * 0.56, 1.18, -0.72); box(steel, 0.075, 0.075, 1.1, d * 0.56, 2.32, -0.17); box(steel, 0.075, 0.06, 1.1, d * 0.56, 0.05, -0.17); box(steel2, 0.05, 0.05, 1.05, d * 0.56, 0.42, -0.17); box(steel2, 0.09, 0.09, 0.05, d * 0.56, 1.34, 0.33); }
      box(steel, 1.2, 0.075, 0.075, 0, 2.32, -0.72); box(steel, 1.2, 0.075, 0.075, 0, 2.32, 0.38); box(steel2, 1.2, 0.16, 0.03, 0, 2.2, 0.43);
    }
    if (s.type === 'bench') {
      box(pad, 0.32, 0.09, 1.3, 0, 0.385, -0.33); box(steel, 0.08, 0.05, 1.3, 0, 0.315, -0.33); box(steel, 0.5, 0.06, 0.06, 0, 0.04, 0.2); box(steel, 0.07, 0.3, 0.07, 0, 0.17, 0.2); box(steel, 0.07, 0.3, 0.07, 0, 0.17, -0.8);
      for (const d of [1, -1]) { box(steel, 0.07, 1.08, 0.07, d * 0.56, 0.54, -0.74); box(steel2, 0.08, 0.1, 0.04, d * 0.56, 1.05, -0.61); box(steel, 0.06, 0.05, 0.7, d * 0.56, 0.03, -0.55); } box(steel, 1.12, 0.06, 0.06, 0, 0.3, -0.76);
    }
    if (s.type === 'flat' || s.type === 'seat') {
      const f = s.type === 'flat';
      box(pad, 0.3, 0.09, f ? 1.3 : 0.44, 0, 0.385, f ? -0.33 : 0.02); box(steel, 0.07, 0.05, f ? 1.25 : 0.6, 0, 0.315, f ? -0.33 : -0.05);
      for (const z of f ? [0.2, -0.85] : [0.18, -0.4]) { box(steel, 0.5, 0.05, 0.06, 0, 0.03, z); box(steel, 0.06, 0.29, 0.06, 0, 0.17, z); }
      if (!f) { box(pad, 0.3, 0.72, 0.08, 0, 0.8, -0.245, -0.1); box(steel, 0.06, 0.6, 0.05, 0, 0.62, -0.31, -0.1); }
    }
    if (s.type === 'platform') { box(wood, 1.15, 0.03, 2.1, 0, 0.006, 0.1); for (const d of [1, -1]) box('#2f3a40', 0.62, 0.032, 2.1, d * 0.885, 0.007, 0.1); }
    if (s.type === 'bar') { box('#2f3a40', 1.3, 0.02, 1.5, 0, 0.008, 0); box(chrome, 1.5, 0.036, 0.036, 0, BAR_Y, 0); for (const d of [1, -1]) box(chrome, 0.034, 0.034, 0.3, d * 0.24, BAR_Y, 0.0); }
    if (s.type === 'tread') {                            // 面向窗外。全部併進場景，不增加繪圖次數
      box('#2f3a40', 0.82, 0.13, 1.8, 0, 0.085, 0); box('#171d21', 0.52, 0.03, 1.7, 0, DECK - 0.015, 0); for (const d of [1, -1]) { box('#c3cbcf', 0.13, 0.04, 1.75, d * 0.335, DECK - 0.01, 0); box(steel, 0.05, 0.98, 0.06, d * 0.37, 0.66, 0.82, 0.08); box(steel, 0.05, 0.05, 0.5, d * 0.37, 1.02, 0.64); }
      box(steel, 0.8, 0.07, 0.1, 0, 1.13, 0.86); box('#1b252c', 0.46, 0.2, 0.04, 0, 1.24, 0.9, -0.45); box('#7fd0b0', 0.38, 0.13, 0.02, 0, 1.245, 0.875, -0.45); box(steel2, 0.84, 0.08, 0.3, 0, 0.17, 0.82);
    }
    if (s.type === 'floor') box('#3c5a62', 1.5, 0.012, 1.5, 0, 0.008, 0);
    if (s.rack) { const m = new T.Mesh(barGeo(20, s.type === 'platform'), paint); m.position.set(...local(s, ...s.rack)); m.rotation.y = s.ry; m.castShadow = true; scene.add(m); idle[s.i] = m; }
  }
  for (const z of [-2.95, -1.45, 0.05, 1.55, 3.05]) b.box(steel, 0.08, 2.5, 0.08, 11.2, 1.25, z).box(steel, 0.9, 0.05, 0.08, 11.45, 0.03, z).box(steel, 0.08, 0.08, 1.4, 11.2, 2.47, Math.min(z + 0.75, 2.35));
  // 啞鈴架、壺鈴架
  for (const [s, w] of [[SHELF.db, 4], [SHELF.kb, 3]]) for (const [y, z] of [[0.35, 7.45], [0.75, 7.65], [1.12, 7.85]]) { b.box(steel, w, 0.05, 0.3, s.x, y, z, -0.18); for (const d of [1, -1]) b.box(steel, 0.07, 1.2, 0.5, s.x + d * w / 2, 0.6, 7.7); }
  [[0.35, 7.45, 0.075, 8], [0.75, 7.65, 0.062, 10], [1.12, 7.85, 0.048, 12]].forEach(([y, z, r, n]) => { for (let i = 0; i < n; i++) { const x = SHELF.db.x - 1.8 + (i * 3.6) / (n - 1); b.cyl(chrome, 0.014, 0.14, x, y + 0.03 + r, z, H, 0, 0, 6); for (const d of [1, -1]) b.cyl('#2c343a', r, 0.08, x, y + 0.03 + r, z + d * 0.1, H, 0, 0, 6); } });
  const kc = ['#8b969c', '#c7568a', '#2560b4', '#e0a81c', '#7a4f9c', '#28804c', '#d9661f'];
  [[0.35, 7.45, 0.105], [0.75, 7.65, 0.09], [1.12, 7.85, 0.075]].forEach(([y, z, r], j) => { for (let i = 0; i < 7; i++) { const x = SHELF.kb.x - 1.25 + (i * 2.5) / 6; b.add(new T.SphereGeometry(r, 10, 8), kc[(i + j * 2) % 7], x, y + r + 0.02, z).add(new T.TorusGeometry(r * 0.55, 0.012, 5, 10), '#39434a', x, y + r * 2.1 + 0.03, z); } });
  // 小東西：盆栽、飲水機、長椅
  for (const [x, z] of [[-12.2, -7.7], [12.2, -7.7], [-12.45, 8.1], [6.4, 7.7]]) { b.cyl('#e9edee', 0.24, 0.45, x, 0.22, z, 0, 0, 0, 14, 0.29); for (let i = 0; i < 9; i++) { const a = i * 0.7; b.add(new T.ConeGeometry(0.09, 0.95, 4), i % 2 ? '#2f7d55' : '#3f9a68', x + Math.cos(a) * 0.16, 0.85 + (i % 3) * 0.08, z + Math.sin(a) * 0.16, Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4); } }
  b.box('#eef2f3', 0.4, 1.15, 0.42, -12.6, 0.57, 4.45).cyl('#9fd0e6', 0.17, 0.42, -12.6, 1.36, 4.45);
  // 休息區：L 型沙發、矮桌、圓凳、飲料櫃。全部併進場景，不增加繪圖次數
  const sofa = '#c9693f', sofa2 = '#dc8157', oak = '#b98550';
  b.box('#e6d6b8', 4.5, 0.014, 3.5, -10.72, 0.004, 6.75).box('#cdb68d', 4.2, 0.004, 3.2, -10.72, 0.013, 6.75).box('#e6d6b8', 4.06, 0.004, 3.06, -10.72, 0.015, 6.75);
  b.box(sofa, 0.86, 0.3, 1.72, -12.42, 0.19, 6.7).box(sofa, 0.2, 0.52, 1.72, -12.82, 0.58, 6.7).box(sofa, 0.8, 0.55, 0.13, -12.42, 0.3, 5.79);
  for (const z of [6.3, 7.1]) b.box(sofa2, 0.62, 0.1, 0.76, -12.36, 0.385, z).box(sofa2, 0.12, 0.36, 0.74, -12.68, 0.62, z, 0, 0, 0.14);
  b.box(sofa, 2.5, 0.3, 0.86, -10.65, 0.19, 8.02).box(sofa, 2.5, 0.52, 0.2, -10.65, 0.58, 8.42).box(sofa, 0.13, 0.55, 0.8, -9.35, 0.3, 8.02);
  for (const x of [-11.45, -10.65, -9.85]) b.box(sofa2, 0.76, 0.1, 0.62, x, 0.385, 7.96).box(sofa2, 0.74, 0.36, 0.12, x, 0.62, 8.28, 0.14);
  b.box(oak, 0.86, 0.05, 0.66, -10.65, 0.4, 6.35); for (const x of [-11, -10.3]) for (const z of [6.1, 6.6]) b.box('#7d5a35', 0.05, 0.38, 0.05, x, 0.19, z);
  b.box('#2560b4', 0.24, 0.02, 0.17, -10.78, 0.435, 6.25, 0, 0.3).box('#f4f7f8', 0.23, 0.018, 0.16, -10.77, 0.454, 6.26, 0, 0.1).cyl('#e9edee', 0.05, 0.1, -10.42, 0.475, 6.5).add(new T.SphereGeometry(0.085, 8, 6), '#3f9a68', -10.42, 0.58, 6.5);
  for (const [z, c] of [[5.95, '#2f8c94'], [6.75, '#e0a81c']]) b.cyl(c, 0.25, 0.4, -9.3, 0.23, z, 0, 0, 0, 18).cyl('#39454c', 0.2, 0.05, -9.3, 0.02, z, 0, 0, 0, 14);
  b.box('#2b3b44', 0.6, 1.95, 0.8, FRIDGE.x, 0.98, FRIDGE.z).box('#dff1f5', 0.02, 1.4, 0.66, FRIDGE.x + 0.305, 1.02, FRIDGE.z).box('#c93427', 0.02, 0.17, 0.72, FRIDGE.x + 0.306, 1.83, FRIDGE.z);
  [0.42, 0.76, 1.1, 1.44].forEach((y, k) => { b.box('#93a7ae', 0.03, 0.02, 0.66, FRIDGE.x + 0.31, y, FRIDGE.z); for (let i = 0; i < 6; i++) b.cyl(['#58b4e0', '#f0a02c', '#6b4630', '#d9b48a'][k], 0.036, 0.2, FRIDGE.x + 0.325, y + 0.115, FRIDGE.z - 0.26 + i * 0.104, 0, 0, 0, 8); });
  say('休息區', 2.4, 0.7, '#c9693f', -RX + 0.02, 2.35, 7.05, H, 0, 230);
  const m = b.mesh(); m.receiveShadow = true; m.castShadow = true; scene.add(m);
  return idle;
}
