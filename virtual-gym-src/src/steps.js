// 從骨架看有沒有在跑或踏步，算出步頻。只要看得到肩膀就行
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// 四種線索各自找規律：身體上下（一步一次）、左右擺動／手臂／膝蓋（兩步一次）
const KINDS = {
  bounce: { steps: 1, gain: 1, need: 0.5 },
  knees: { steps: 2, gain: 2, need: 0.55 },
  arms: { steps: 2, gain: 2.5, need: 0.6 },
  sway: { steps: 2, gain: 1.5, need: 0.65 },
};
const DT = 1000 / 30;

function analyse(b, now, steps) {
  const span = now - b[0].t, n = Math.floor(span / DT);
  if (b.length / (span / 1000) < (steps === 1 ? 8 : 5)) return null;      // 張數太少會算錯節奏
  if (b.length < 10 || span < (steps === 1 ? 1300 : 1900)) return null;
  const y = new Float64Array(n);
  for (let i = 0, k = 0; i < n; i++) {                 // 重新取樣成固定 30Hz
    const tt = b[0].t + i * DT;
    while (k < b.length - 2 && b[k + 1].t < tt) k++;
    const p = b[k], q = b[k + 1];
    y[i] = p.v + (q.v - p.v) * clamp((tt - p.t) / Math.max(1, q.t - p.t), 0, 1);
  }
  const w = 15 * steps, x = new Float64Array(n);        // 去掉慢速晃動、前後移動
  for (let i = 0; i < n; i++) {
    let s = 0, c = 0;
    for (let j = Math.max(0, i - w); j <= Math.min(n - 1, i + w); j++) { s += y[j]; c++; }
    x[i] = y[i] - s / c;
  }
  const rms = (len) => { const f = Math.max(0, n - len); let s = 0; for (let i = f; i < n; i++) s += x[i] * x[i]; return Math.sqrt(s / (n - f)); };
  const corr = (lag) => {
    let s = 0, a = 0, c = 0;
    for (let i = lag; i < n; i++) { s += x[i] * x[i - lag]; a += x[i] * x[i]; c += x[i - lag] * x[i - lag]; }
    return s / (Math.sqrt(a * c) + 1e-12);
  };
  const LO = 8 * steps, HI = Math.min(steps === 1 ? 30 : 46, Math.floor(n * 0.65)), r = [], peaks = [];
  for (let l = LO - 1; l <= HI + 1; l++) r[l] = corr(l);
  let max = 0;
  for (let l = LO; l <= HI; l++) if (r[l] >= r[l - 1] && r[l] >= r[l + 1]) { peaks.push(l); max = Math.max(max, r[l]); }
  let spm = 0;
  if (peaks.length) {
    let l = peaks.find((p) => r[p] > max * 0.8);
    // 左右腳力道不同時，取「一步」而不是「兩步」
    if (steps === 1) l = peaks.find((p) => r[p] > 0.05 && Math.abs(p * 2 - l) <= 2) ?? l;
    const d = r[l - 1] - 2 * r[l] + r[l + 1];
    spm = (60000 * steps) / ((l + (d ? clamp((0.5 * (r[l - 1] - r[l + 1])) / d, -0.5, 0.5) : 0)) * DT);
  }
  return { amp: rms(45 * steps), recent: rms(20 * steps), quality: max, spm };
}

class Detector {
  constructor() { this.threshold = 0.0075; this.reset(); }
  reset() { this.ch = {}; for (const k in KINDS) this.ch[k] = []; this.scale = 0; this.cadence = 0; this.level = 0; this.quality = 0; this.by = ''; this.miss = 0; this.nextEval = 0; this.t = 0; }
  // v 的單位都是「畫面高度」；看不到的線索傳 null
  push(t, v, shoulderWidth) {
    if (this.t && (t - this.t > 700 || t < this.t)) this.reset();
    this.t = t;
    this.scale = this.scale ? this.scale + (shoulderWidth - this.scale) * 0.02 : shoulderWidth;
    for (const k in KINDS) {
      const b = this.ch[k];
      if (v[k] == null) { b.length = 0; continue; }
      b.push({ t, v: v[k] / this.scale });
      while (t - b[0].t > (KINDS[k].steps === 1 ? 2600 : 3600)) b.shift();
    }
    if (t >= this.nextEval) { this.nextEval = t + 100; this.evaluate(t); }
    return this.cadence;
  }
  evaluate(now) {
    let hit = null; this.level = 0; this.quality = 0;
    for (const k in KINDS) {
      const K = KINDS[k], a = this.ch[k].length ? analyse(this.ch[k], now, K.steps) : null;
      if (!a) continue;
      const level = a.amp / (this.threshold * K.gain), need = level < 1.8 ? K.need + 0.2 : K.need;   // 起伏越小，要求越有規律
      const ok = level > 1 && a.recent > this.threshold * K.gain * 0.6 && a.quality > need;
      if (ok && !hit) hit = { k, spm: a.spm, wait: level < 1.8 ? 9 : 4 };
      if (k === 'bounce' || ok) { this.level = Math.max(this.level, level); this.quality = Math.max(this.quality, a.quality); }
      if (k === 'bounce') this.still = a.recent < this.threshold * 0.6;
    }
    this.hits = hit ? (this.hits || 0) + 1 : 0;
    if (hit && (this.cadence || this.hits >= hit.wait)) {   // 連續 0.4–0.9 秒都成立才起步
      this.cadence = this.cadence && Math.abs(hit.spm - this.cadence) < 40 ? this.cadence + (hit.spm - this.cadence) * 0.3 : hit.spm;
      this.by = hit.k; this.miss = 0;
    } else if (!hit && ++this.miss > (this.still ? 0 : 5)) { this.cadence = 0; this.by = ''; }
  }
}


// 跟 Counter 同樣的用法：warn 是看不清楚的原因，hint 是還沒開始時的提示
export class Stepper {
  constructor() { this.d = new Detector(); this.warn = '看不到人'; this.hint = ''; this.n = 0; this.t = 0; this.live = false; }
  get cadence() { return this.d.cadence; }
  push(p, t) {
    this.t = t; if (!p) { this.gone = this.gone || t; if (t - this.gone > 600) { this.warn = '看不到人'; this.d.reset(); } return false; } this.gone = 0;
    const X = (i) => p[i * 3], Y = (i) => p[i * 3 + 1], V = (i) => p[i * 3 + 2], ok = (...i) => i.every((j) => V(j) > 0.7 && Y(j) < 0.98);
    if (V(11) < 0.45 || V(12) < 0.45 || Y(11) > 1.02 || Y(12) > 1.02) { this.warn = '看不到肩膀，調整鏡頭或退後一點'; return false; }
    const w = Math.hypot(X(11) - X(12), Y(11) - Y(12)); if (w < 0.07) { this.warn = '太遠了，靠近一點，或轉過來面對鏡頭'; return false; }
    this.d.push(t, { bounce: (Y(11) + Y(12)) / 2, sway: (X(11) + X(12)) / 2, arms: ok(15, 16) ? Y(15) - Y(16) : null, knees: ok(25, 26) ? Y(25) - Y(26) : null }, w);
    this.warn = ''; this.hint = this.cadence ? `看到你在動，每分鐘 ${Math.round(this.cadence / 5) * 5} 步` : '看得清楚。踏幾步試試看'; return false;
  }
}
export const STEP = 0.45;                                // 原地跑沒有真的距離，用每步 45 公分估
export const paceOf = (spm) => spm * 60 * STEP / 1000;
