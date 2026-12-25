// 沒在訓練時，從骨架認四個打招呼動作。編號跟 net.js 的 EMOTES 一樣：0 加油、1 讚、2 拍手、3 嗨
// 長度都用肩膀寬度當單位，坐在桌前只拍到上半身也能用
export const HOWTO = ['雙手舉過頭', '一隻手比讚，舉在胸前停一秒', '胸前拍三下', '舉一隻手左右揮'];
const HOLD = { 0: 450, 1: 850 };
export class Gesture {
  constructor() { this.reset(); }
  reset() { this.w = 0; this.hold = [0, 0]; this.claps = []; this.apart = false; this.turns = []; this.px = this.dir = this.ext = null; this.still = null; this.free = [1, 1]; this.at = this.at || 0; this.t = 0; }
  // 回傳認到的動作編號，沒有就回 null
  push(p, t) {
    if (!p || t - this.t > 1500) { const a = this.at; this.reset(); this.at = a; this.t = t; if (!p) return null; } this.t = t;
    const X = (i) => p[i * 3], Y = (i) => p[i * 3 + 1], ok = (i) => p[i * 3 + 2] > 0.45 && Y(i) > -0.03 && Y(i) < 1.03; if (!ok(11) || !ok(12)) return null;
    const now = Math.abs(X(11) - X(12)); this.w = this.w ? this.w + (now - this.w) * 0.1 : now; const U = this.w; if (U < 0.07) return null;
    const sy = (Y(11) + Y(12)) / 2, hand = [[15, 13], [16, 14]].map(([w, e]) => ({ ok: ok(w), x: X(w) / U, y: (sy - Y(w)) / U, el: (Y(e) - Y(w)) / U})), [L, R] = hand, nose = (sy - Y(0)) / U, nx = X(0) / U;
    // 加油：兩手都高過鼻子
    const cheer = L.ok && R.ok && L.y > nose + 0.1 && R.y > nose + 0.1;
    // 拍手：兩手在胸前，分開又合起來
    if (L.ok && R.ok && Math.min(L.y, R.y) > -1.3 && Math.max(L.y, R.y) < nose) { const d = Math.hypot(L.x - R.x, L.y - R.y); if (this.apart) { this.far = Math.max(this.far, d); if (d < this.far - 0.35 && d < 1.25) { this.apart = false; this.near = d; this.claps.push(t); } } else { this.near = Math.min(this.near ?? d, d); if (d > this.near + 0.35) { this.apart = true; this.far = d; } } } else { this.apart = false; this.near = undefined; }
    this.claps = this.claps.filter((c) => t - c < 2600);
    // 嗨：只有一隻手舉高，左右來回
    const up = hand.filter((h) => h.ok && h.y > 0.15 && h.el > 0.35), one = up.length === 1 && !hand.some((h) => h !== up[0] && h.ok && h.y > 0) ? up[0] : null;
    if (one) { if (this.ext === null) { this.ext = one.x; this.dir = 0; } if (!this.dir) { if (Math.abs(one.x - this.ext) > 0.18) { this.dir = Math.sign(one.x - this.ext); this.ext = one.x; } } else if ((one.x - this.ext) * this.dir > 0) this.ext = one.x; else if ((this.ext - one.x) * this.dir > 0.18) { this.dir *= -1; this.ext = one.x; this.turns.push(t); } } else { this.ext = null; this.turns = []; }
    this.turns = this.turns.filter((c) => t - c < 2200);
    // 讚：一隻手舉到胸前停住，不靠近臉。骨架看不清手指，所以不管拇指
    const th = hand.filter((h) => h.ok && h.y > -0.75 && h.y < 0.5 && h.el > 0.25 && Math.hypot(h.x - nx, h.y - nose) > 0.6), s = th.length === 1 && !hand.some((h) => h !== th[0] && h.ok && h.y > -0.85) ? th[0] : null;
    if (!s || !this.still || Math.hypot(s.x - this.still[0], s.y - this.still[1]) > 0.22) { this.still = s && [s.x, s.y]; this.hold[1] = 0; }
    let g = null; [cheer, !!s].forEach((on, i) => { if (on) { this.hold[i] = this.hold[i] || t; if (t - this.hold[i] >= HOLD[i] && this.free[i]) g = g ?? i; } else { this.hold[i] = 0; this.free[i] = 1; } });
    if (g !== 0) { if (this.claps.length >= 3) g = 2; else if (this.turns.length >= 3) g = 3; }
    if (g === null || t - this.at < 2500) return null;                                    // 做完一個要隔一下；加油和讚要先放下手才會再算
    this.at = t; this.claps = []; this.turns = []; if (g < 2) this.free[g] = 0; return g;
  }
}
