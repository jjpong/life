// 從骨架數次數。每個系列只看一個比例：低→高完成一下。點的格式：33 個 [x, y, 看得見的程度]，單位是畫面高度
const grow = (old, v, fade, k = 0.12) => (!old ? v : v > old ? old + (v - old) * k : Math.max(old * fade, v));   // 慢慢往上修，單張抖動不會把長度撐大
const cl = (v) => Math.min(1, Math.max(0, v));
// lo／hi：低於 lo 算到底、高於 hi 算做完；a／b：動作兩端的典型值，用來換算角色姿勢
const KIND = {
  squat: { lo: 0.76, hi: 0.89, a: 0.55, b: 0.97, flip: true }, bench: { lo: 0.7, hi: 0.86, a: 0.5, b: 0.97, flip: true },
  push: { lo: 0.74, hi: 0.83, a: 0.45, b: 0.95, flip: true }, dead: { lo: 0.8, hi: 0.92, a: 0.6, b: 0.98 }, rdl: { lo: 0.86, hi: 0.94, a: 0.72, b: 0.98, flip: true },
  press: { lo: 0.42, hi: 0.66, a: 0.15, b: 0.88 }, pull: { lo: -0.68, hi: -0.42, a: -0.94, b: -0.15 },
};
export const kindOf = (m) => (m.id === 'bb_rdl' ? 'rdl' : m.id === 'bw_push' ? 'push' : m.series);
export class Counter {
  constructor(m, side, goal = 0) { this.goal = goal; this.k = kindOf(m); this.K = KIND[this.k]; this.side = side; this.bar = m.id === 'bb_bench'; this.reset(); }
  reset() { this.n = 0; this.v = null; this.low = false; this.was = !this.bar && this.k !== 'push'; this.up = this.k === 'push'; this.fresh = -1e9; this.good = 0; this.max = 0; this.arm = 0; this.t = 0; this.ph = this.K.flip ? 0 : 0; this.at = 0; this.move = 0; this.warn = '看不到人'; this.lh = 0; this.ll = 0; }
  // 回傳是否剛完成一下
  push(p, t) {
    const dt = this.t ? Math.min(500, Math.max(1, t - this.t)) : 80; this.t = t;
    if (!p) { if (!this.gone) this.gone = t; if (t - this.gone > 600) this.warn = '看不到人'; return false; } this.gone = 0;
    const X = (i) => p[i * 3], Y = (i) => p[i * 3 + 1], S = (i) => p[i * 3 + 2], D = (a, b) => Math.hypot(X(a) - X(b), Y(a) - Y(b)), ok = (...i) => i.every((j) => S(j) > 0.45 && Y(j) > -0.04 && Y(j) < 1.04), fade = Math.pow(0.99, dt / 1000);
    let v = null; const legs = this.k === 'squat' || this.k === 'dead' || this.k === 'rdl';
    if (legs) {                                          // 髖部（深蹲）或肩膀（硬舉）離腳踝多高，跟站直時相比
      const u = this.k === 'squat' ? [23, 24] : [11, 12], L = ok(u[0], 27), R = ok(u[1], 28); if (!L && !R) { this.warn = '看不到腳，退後一點'; return false; }
      const h = (L ? Y(27) - Y(u[0]) : 0) + (R ? Y(28) - Y(u[1]) : 0), q = h / ((L ? 1 : 0) + (R ? 1 : 0)); this.max = grow(this.max, q, fade); if (this.max < 0.12) { this.warn = '離鏡頭太遠，靠近一點'; return false; } v = q / this.max;
    } else {
      const arms = [[11, 13, 15, 'L'], [12, 14, 16, 'R']].filter((a) => (this.side === 'B' || this.side === a[3]) && ok(a[0], a[1], a[2])); if (!arms.length) { this.warn = this.side === 'B' ? '看不到手，退後一點' : `看不到${this.side === 'L' ? '左' : '右'}手`; return false; }
      const len = Math.max(...arms.map((a) => D(a[0], a[1]) + D(a[1], a[2]))), tor = (D(11, 23) + D(12, 24)) / 2; this.arm = grow(this.arm, Math.max(len, this.k !== 'bench' && this.k !== 'push' && ok(11, 12, 23, 24) ? tor * 0.95 : 0), fade, t - this.fresh < 1000 ? 0.35 : 0.12); if (this.arm < 0.06) { this.warn = '離鏡頭太遠，靠近一點'; return false; }
      const w = arms.map((a) => S(a[2]) + 0.01), sum = w.reduce((a, b) => a + b, 0); v = 0; arms.forEach((a, i) => { v += w[i] / sum * (this.k === 'bench' || this.k === 'push' ? D(a[0], a[2]) : Y(a[0]) - Y(a[2])) / this.arm; });
      if (this.k === 'push' && ok(11, 23) | ok(12, 24) && Math.max(ok(11, 23) ? Y(23) - Y(11) : -9, ok(12, 24) ? Y(24) - Y(12) : -9) > this.arm * 0.52) { this.low = false; this.lh = this.ll = 0; this.v = null; this.ph = 0; this.up = true; this.was = false; this.warn = '撐好，身體打平再開始'; return false; }   // 還站著或跪著，不算
      if (this.k === 'push') { if (t - this.good > 1200) { this.up = true; this.was = this.low = false; } this.good = t; if (this.up) { this.up = false; this.fresh = t; const o = this.arm; this.arm = Math.max(len, o * 0.8); v *= o / this.arm; } }   // 剛趴好：重新量手長，撐直一下才開始數
      if (this.k === 'pull') { v = -v; this.wy = arms.reduce((s, a) => s + Y(a[2]), 0) / arms.length; if (v > 0.35) { this.low = false; this.lh = 0; this.v = null; this.ph = 0; this.warn = ''; return false; } }   // 手在肩膀下面＝還沒抓槓
    }
    this.warn = ''; const old = this.v; this.v = old === null ? v : old + (v - old) * (1 - Math.exp(-dt / 70)); if (old !== null && Math.abs(this.v - old) > 0.012 * dt / 80) this.move = t;
    const K = this.K, h = cl((this.v - K.a) / (K.b - K.a)); this.ph = K.flip ? 1 - h : h;
    if (this.v < K.lo) { this.ll += dt; this.lh = 0; if (this.ll > 90 && !this.low && this.was) { this.low = true; this.lt = t; this.ly = this.wy; } if (this.low && this.k === 'pull') this.ly = this.wy; } else if (this.v > K.hi) {
      this.lh += dt; this.ll = 0; if (this.lh > (this.k === 'push' && !this.was ? 200 : 90)) { this.was = true; const slip = this.k === 'pull' && Math.abs(this.wy - this.ly) > this.arm * 0.4; if (this.low) { this.low = false; const end = this.k === 'dead' && this.goal && this.n >= this.goal && t - this.lt > 1800;   // 放下槓再站起來，不算
        if (!slip && !end && t - this.at > 500) { this.at = t; this.n++; return true; } } }
    } else { this.ll = 0; this.lh = 0; }
    return false;
  }
}
