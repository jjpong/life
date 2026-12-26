// 沒在訓練時，從骨架認四個打招呼動作。編號跟 net.js 的 EMOTES 一樣：0 加油、1 讚、2 拍手、3 嗨
// 長度都用肩膀寬度當單位，坐在桌前只拍到上半身也能用。看最近一小段時間的整體動作，漏掉幾張、畫面慢一點都沒關係
export const HOWTO = ['雙手舉過頭', '一隻手比讚，舉在胸前停一秒', '胸前拍兩三下', '舉起一隻手左右揮'];
function swings(l, k, min) {                             // 來回了幾次：要動超過一定幅度才算轉向
  let lo = Infinity, hi = -Infinity; for (const s of l) { lo = Math.min(lo, s[k]); hi = Math.max(hi, s[k]); } const r = hi - lo; if (l.length < 4 || r < min) return [0, r, lo];
  const h = Math.max(min * 0.5, r * 0.45); let n = 0, d = 0, e = l[0][k]; for (const s of l) { const v = s[k]; if (!d) { if (Math.abs(v - e) > h) { d = Math.sign(v - e); e = v; } } else if ((v - e) * d > 0) e = v; else if ((e - v) * d > h) { d = -d; e = v; n++; } } return [n, r, lo];
}
export class Gesture {
  constructor() { this.at = 0; this.reset(); }
  reset() { this.w = 0; this.t = 0; this.log = []; this.down = 0; this.held = false; this.msg = ''; }
  // 回傳認到的動作編號，沒有就回 null；msg 是給人看的提示
  push(p, t) {
    if (t - this.t > 1500) this.reset(); this.t = t; if (!p) { this.msg = '看不到人'; return null; }
    const X = (i) => p[i * 3], Y = (i) => p[i * 3 + 1], V = (i) => p[i * 3 + 2]; if (V(11) < 0.4 || V(12) < 0.4) { this.msg = '看不到肩膀，退後一點'; return null; }
    const now = Math.hypot(X(11) - X(12), Y(11) - Y(12)); this.w = this.w ? this.w + (now - this.w) * 0.12 : now; const U = this.w; if (U < 0.06) { this.msg = '太遠了，靠近一點'; return null; }
    const sy = (Y(11) + Y(12)) / 2, sx = (X(11) + X(12)) / 2, nose = Math.min(1.1, Math.max(0.45, (sy - Y(0)) / U)), nx = (X(0) - sx) / U;
    const hand = [[15, 13], [16, 14]].map(([w, e]) => { const ok = V(w) > 0.3 && Y(w) < 1.04, x = (X(w) - sx) / U, y = (sy - Y(w)) / U, el = (Y(e) - Y(w)) / U; return { ok, x, y, el, high: (ok && y > nose) || (V(e) > 0.4 && (sy - Y(e)) / U > 0.3), up: ok && y > -0.45 && el > 0.22, face: Math.hypot(x - nx, y - nose) < 0.55 }; }), [L, R] = hand;
    const one = L.up !== R.up ? (L.up ? L : R) : null, two = L.ok && R.ok && Math.min(L.y, R.y) > -1.5 && Math.max(L.y, R.y) < nose + 0.1 && Math.abs(L.y - R.y) < 0.8;
    this.log.push({ t, cheer: L.high && R.high, one: !!one, side: one === L ? 1 : 2, x: one?.x, y: one?.y, face: one?.face, two, d: two ? Math.hypot(L.x - R.x, L.y - R.y) : 0 }); while (t - this.log[0].t > 2000) this.log.shift();
    const last = (ms) => this.log.filter((s) => t - s.t <= ms), most = (l, k, r) => l.length > 2 && l.filter((s) => s[k]).length >= l.length * r, span = (l) => (l.length ? t - l[0].t : 0);
    if (this.held) { if (L.up || R.up || L.high || R.high) this.down = t; else if (t - this.down > 250) this.held = false; }   // 加油和讚要先放下手才會再算
    let g = null; this.msg = '';
    const c = last(420), side = this.log.at(-1).side, w = last(1500).filter((s) => s.one && s.side === side), all = last(1500), cl = last(1700).filter((s) => s.two), th = last(950), ts = th.filter((s) => s.one && !s.face);
    const [wn, wr] = swings(w, 'x', 0.28), [cn, , near] = swings(cl, 'd', 0.42), rng = (k) => Math.max(...ts.map((s) => s[k])) - Math.min(...ts.map((s) => s[k]));
    if (most(c, 'cheer', 0.7)) { this.msg = '雙手舉高'; if (span(c) > 300 && !this.held) g = 0; }
    else if (cn >= 1 && near < 1.05 && cl.length >= all.length * 0.55) { this.msg = '拍手中，再拍一下'; if (cn >= 3) g = 2; }
    else if (w.length >= all.length * 0.5 && wn >= 1 && w.some((s) => s.y > -0.1)) { this.msg = '揮手中，繼續'; if (wn >= 2) g = 3; }
    else if (one && !one.face && !this.held && ts.length >= 3 && wr < 0.28) { const still = rng('x') < 0.2 && rng('y') < 0.2; if (still && ts.length >= th.length * 0.75) { this.msg = '比讚，停一下'; if (span(th) > 820 && ts[0].t - th[0].t < 160) g = 1; } }
    if (!this.msg && !L.ok && !R.ok) this.msg = '手舉到畫面裡';
    if (g === null || t - this.at < (g === this.was ? 3000 : 1500)) return null;
    this.at = t; this.was = g; this.log = []; this.held = true; this.down = t; return g;
  }
}
