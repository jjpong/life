// 骨架辨識（背景執行緒、只用 CPU）。影像只在這裡處理，算完就丟
import { loadLiteRt, loadAndCompile, Tensor } from './litert.js';
const WASM = 'https://cdn.jsdelivr.net/npm/@litertjs/core@2.6.0/wasm/', MODEL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';
const sigmoid = (v) => 1 / (1 + Math.exp(-v));

function unpack(buf, name) {                             // .task 是未壓縮的 zip
  const v = new DataView(buf.buffer, buf.byteOffset, buf.byteLength); let e = buf.length - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('模型檔下載不完整'); let p = v.getUint32(e + 16, true);
  for (let i = v.getUint16(e + 10, true); i > 0; i--) {
    const size = v.getUint32(p + 24, true), nl = v.getUint16(p + 28, true), at = v.getUint32(p + 42, true);
    if (new TextDecoder().decode(buf.subarray(p + 46, p + 46 + nl)) === name) { const s = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true); return buf.slice(s, s + size); }
    p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  throw new Error('模型檔裡找不到 ' + name);
}
function fixBatch(m) {                                   // 批次大小 -1 改成 1，LiteRT 才收
  const v = new DataView(m.buffer, m.byteOffset, m.byteLength), u32 = (p) => v.getUint32(p, true);
  const field = (t, i) => { const vt = t - v.getInt32(t, true), o = 4 + i * 2 < v.getUint16(vt, true) ? v.getUint16(vt + 4 + i * 2, true) : 0; return o ? t + o + u32(t + o) : 0; };
  const each = (vec, f) => { for (let i = 0; vec && i < u32(vec); i++) { const p = vec + 4 + i * 4; f(p + u32(p)); } };
  each(field(u32(0), 2), (g) => each(field(g, 0), (t) => { const sig = field(t, 7); for (let i = 0; sig && i < u32(sig); i++) if (v.getInt32(sig + 4 + i * 4, true) === -1) v.setInt32(sig + 4 + i * 4, 1, true); }));
  return m;
}
class Picture {
  constructor() { this.buf = new Uint8Array(0); }
  async load(f) {
    const raw = typeof VideoFrame !== 'undefined' && f instanceof VideoFrame, k = raw ? f.format : null, W = raw ? f.codedWidth : f.width, H = raw ? f.codedHeight : f.height; this.W = W; this.H = H;
    if (['NV12', 'I420', 'RGBA', 'RGBX', 'BGRA', 'BGRX'].includes(k)) {   // 直接拿攝影機原始資料，不經過顯示卡
      const o = { rect: { x: 0, y: 0, width: W, height: H } }, n = f.allocationSize(o); if (this.buf.length < n) this.buf = new Uint8Array(n); this.pl = await f.copyTo(this.buf, o); this.kind = k; this.full = f.colorSpace?.fullRange === true;
    } else {
      if (!this.g || this.g.canvas.width !== W || this.g.canvas.height !== H) this.g = new OffscreenCanvas(W, H).getContext('2d', { willReadFrequently: true });
      this.g.drawImage(f, 0, 0, W, H); this.buf = new Uint8Array(this.g.getImageData(0, 0, W, H).data.buffer); this.pl = [{ offset: 0, stride: W * 4 }]; this.kind = 'RGBA';
    }
  }
  // 以 (cx,cy) 為中心、邊長 s、轉 a 弧度的方塊，縮成 N×N。躺著的人要轉正，模型才認得
  crop(cx, cy, s, a, N, out, k, b) {
    const { buf, W, H, pl } = this, yuv = this.kind === 'NV12' || this.kind === 'I420', nv = this.kind === 'NV12', bgr = this.kind[0] === 'B', c = Math.cos(a) * s / N, n = Math.sin(a) * s / N;
    const P = pl[0].offset, S = pl[0].stride, U = yuv ? pl[1].offset : 0, US = yuv ? pl[1].stride : 0, V = yuv && !nv ? pl[2].offset : 0, yo = this.full ? 0 : 16, yk = this.full ? 1 : 1.164, ck = this.full ? 1 : 1.138, d = Math.max(0, s / N / 4);
    let o = 0; const Y = (x, y) => buf[P + (y < 0 ? 0 : y >= H ? H - 1 : y | 0) * S + (x < 0 ? 0 : x >= W ? W - 1 : x | 0)];
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++, o += 3) {
      const u = i + 0.5 - N / 2, v = j + 0.5 - N / 2, x = cx + u * c - v * n, y = cy + u * n + v * c; let r = 0, g = 0, l = 0;
      if (x >= 0 && y >= 0 && x < W && y < H) {
        const ix = x | 0, iy = y | 0;
        if (yuv) {
          const q = (((Y(x - d, y - d) + Y(x + d, y - d) + Y(x - d, y + d) + Y(x + d, y + d)) / 4) - yo) * yk, xx = ix >> 1, yy = (iy >> 1) * US, cb = (nv ? buf[U + yy + xx * 2] : buf[U + yy + xx]) - 128, cr = (nv ? buf[U + yy + xx * 2 + 1] : buf[V + yy + xx]) - 128;
          r = q + 1.402 * ck * cr; g = q - ck * (0.344 * cb + 0.714 * cr); l = q + 1.772 * ck * cb; r = r < 0 ? 0 : r > 255 ? 255 : r; g = g < 0 ? 0 : g > 255 ? 255 : g; l = l < 0 ? 0 : l > 255 ? 255 : l;
        } else { const p = P + iy * S + ix * 4; r = buf[p + (bgr ? 2 : 0)]; g = buf[p + 1]; l = buf[p + (bgr ? 0 : 2)]; }
      }
      out[o] = r * k + b; out[o + 1] = g * k + b; out[o + 2] = l * k + b;
    }
    return out;
  }
}
const anchors = []; for (const [n, k] of [[28, 2], [14, 2], [7, 6]]) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) for (let i = 0; i < k; i++) anchors.push((x + 0.5) / n, (y + 0.5) / n);
let det, pose, roi = null, tried = -1e9; const i224 = new Float32Array(224 * 224 * 3), i256 = new Float32Array(256 * 256 * 3), pic = new Picture();
async function infer(m, data, n) { const t = new Tensor(data, [1, n, n, 3]), r = await m.run(t), out = r.map((o) => { const a = o.toTypedArray().slice(); o.delete(); return a; }); t.delete(); return out; }
const box = (ax, ay, bx, by) => ({ x: ax, y: ay, s: Math.hypot(bx - ax, by - ay) * 2.5, a: Math.atan2(by - ay, bx - ax) + Math.PI / 2 });   // 由髖部指向頭頂的方向決定要轉幾度
async function detect() {
  const { W, H } = pic, S = Math.max(W, H), out = await infer(det, pic.crop(W / 2, H / 2, S, 0, 224, i224, 2 / 255, -1), 224), b = out.find((a) => a.length === 27048), sc = out.find((a) => a.length === 2254); let q = 0;
  for (let i = 1; i < 2254; i++) if (sc[i] > sc[q]) q = i; if (sigmoid(sc[q]) < 0.5) return null;
  const at = (k) => [W / 2 - S / 2 + (b[q * 12 + k] / 224 + anchors[q * 2]) * S, H / 2 - S / 2 + (b[q * 12 + k + 1] / 224 + anchors[q * 2 + 1]) * S]; return box(...at(4), ...at(6));
}
async function points(now) {
  if (!roi) { if (now - tried < 250) return null; tried = now; roi = await detect(); if (!roi) return null; }
  const { x, y, s, a } = roi, out = await infer(pose, pic.crop(x, y, s, a, 256, i256, 1 / 255, 0), 256), L = out.find((o) => o.length === 195), f = out.find((o) => o.length === 1);
  if (!f || f[0] < 0.5) { roi = null; return null; }
  const c = Math.cos(a), n = Math.sin(a), px = (i) => { const u = (L[i * 5] / 256 - 0.5) * s, v = (L[i * 5 + 1] / 256 - 0.5) * s; return [x + u * c - v * n, y + u * n + v * c]; }, r = new Float32Array(99);
  for (let i = 0; i < 33; i++) { const p = px(i); r[i * 3] = p[0] / pic.H; r[i * 3 + 1] = p[1] / pic.H; r[i * 3 + 2] = sigmoid(L[i * 5 + 3]); }   // 都以畫面高度為單位
  const nx = box(...px(33), ...px(34)), da = Math.atan2(Math.sin(nx.a - a), Math.cos(nx.a - a)); if (Math.hypot(nx.x - x, nx.y - y) > s * 0.06 || Math.abs(nx.s / s - 1) > 0.12 || Math.abs(da) > 0.12) roi = nx;
  return r;
}
let ms = 0, last = 0, gap = 70;
async function one(f, t) {
  const a = performance.now(); await pic.load(f); f.close(); const p = await points(a); ms += (performance.now() - a - ms) * 0.15;
  postMessage({ t: 'pose', p, at: t, asp: pic.W / pic.H, ms }, p ? [p.buffer] : []);
}
async function stream(s) { const rd = s.getReader(); try { for (;;) { const { value: f, done } = await rd.read(); if (done) return; const now = performance.now(); if (now - last < gap) { f.close(); continue; } last = now; await one(f, f.timestamp / 1000); } } catch (e) { postMessage({ t: 'err', m: String(e.message || e) }); } }
onmessage = async ({ data: m }) => {
  try {
    if (m.t === 'init') {
      const get = async (u) => { const c = await self.caches?.open('gym-pose-1').catch(() => null); let r = await c?.match(u).catch(() => null); if (!r) { r = await fetch(u); if (!r.ok) throw new Error('下載失敗 ' + r.status); await c?.put(u, r.clone()).catch(() => {}); } return new Uint8Array(await r.arrayBuffer()); };
      for (const k of ['log', 'warn', 'error']) { const real = console[k].bind(console); console[k] = (...a) => (/^(INFO|WARNING):/.test(String(a[0])) ? 0 : real(...a)); }
      self.Module = { locateFile: (f) => WASM + f };      // 從 blob 啟動的執行緒不知道檔案在哪，要明講
      const [task] = await Promise.all([get(MODEL), loadLiteRt(WASM)]);
      det = await loadAndCompile(fixBatch(unpack(task, 'pose_detector.tflite')), { accelerator: 'wasm' }); pose = await loadAndCompile(fixBatch(unpack(task, 'pose_landmarks_detector.tflite')), { accelerator: 'wasm' }); postMessage({ t: 'ready' });
    }
    if (m.t === 'gap') gap = m.v;
    if (m.t === 'stream') { roi = null; stream(m.s); }
    if (m.t === 'frame') await one(m.f, m.at);
  } catch (e) { postMessage({ t: 'err', m: String(e.message || e) }); }
};
