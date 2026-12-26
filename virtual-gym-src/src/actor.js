import { Avatar } from './avatar.js';
import { MOVE, P, lerpPose, movePose, readyPose, repCurve, LEAD, emotePose, sitBase, restPose, REST_N, EM_MS, runPose, cadence, DECK, loungePose } from './moves.js';
import { STATIONS } from './gym.js';
const ease = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
const turn = (a, b, k) => { let d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; return a + d * k; };

// 一位在場的人（自己、電腦陪練、別台電腦的人）都用同一套；s 就是會傳到網路上的狀態
export class Actor {
  constructor(s, now, cast) { this.s = s; this.av = new Avatar(s.lk, cast); this.x = s.x; this.z = s.z; this.r = s.r; this.path = []; this.phase = 0; this.sub = ''; this.from = null; this.cut = -9; this.k = 0; this.now = now; this.last = null; }
  get g() { return this.av.g; }
  // 目前做到第幾下、這一下走到哪
  progress(now) {
    const { s } = this; if (s.act !== 'work') return { n: 0, u: 0, done: false, lead: false }; if (s.cm) return { n: this.cn2 ?? s.cn, u: 0, done: false, lead: now < s.t0, cam: true };
    const e = (now - s.t0) / 1000 - LEAD; if (e < 0) return { n: 0, u: 0, done: false, lead: true };
    const n = Math.floor(e / s.tp); return n >= s.tg ? { n: s.tg, u: 0, done: true } : { n, u: (e / s.tp) % 1, done: false };
  }
  walk(path, cb) { this.path = path; this.cb = cb; if (!path.length) this.arrive(); }
  arrive() { const f = this.cb; this.cb = null; this.path = []; f?.(); }
  update(dt, now, remote) {
    const { s, av } = this, m = MOVE[s.mv], st = this.spot || STATIONS[s.sid], at = (s.act === 'ready' || s.act === 'work') && m && st, sit = s.act === 'sit' && st, on = at || sit, dk = s.hd?.[0] === 'dk';
    let moving = 0;
    if (remote) {                                        // 別人的位置：平滑追上
      const dx = s.x - this.x, dz = s.z - this.z, d = Math.hypot(dx, dz);
      if (d > 5) { this.x = s.x; this.z = s.z; } else if (d > 0.02) { const v = Math.min(d, dt * Math.max(1.9, d * 2.2)); this.x += dx / d * v; this.z += dz / d * v; if (!on) { moving = v / dt; this.r = turn(this.r, Math.atan2(dx, dz), 1 - Math.exp(-dt * 10)); } }
      else if (!on) this.r = turn(this.r, s.r, 1 - Math.exp(-dt * 8));
    } else if (this.path.length) {
      let v = dt * 1.9; moving = 1.9;
      while (v > 0 && this.path.length) { const [tx, tz] = this.path[0], dx = tx - this.x, dz = tz - this.z, d = Math.hypot(dx, dz); if (d > 0.001) this.r = turn(this.r, Math.atan2(dx, dz), 1 - Math.exp(-dt * 12)); if (d <= v) { this.x = tx; this.z = tz; v -= d; this.path.shift(); } else { this.x += dx / d * v; this.z += dz / d * v; v = 0; } }
      if (!this.path.length) this.arrive();
    } else if (this.drive) { moving = this.drive; }
    if (!remote) { s.x = +this.x.toFixed(2); s.z = +this.z.toFixed(2); s.r = +this.r.toFixed(2); }
    // 目標姿勢
    const pr = this.progress(now); let sub, pose, k = 0; const em = s.em && s.act !== 'pick' && now >= s.em[1] - 500 && now - s.em[1] < EM_MS ? s.em[0] : null;
    if (at) {
      const belt = m.load === 'time' && s.cm, spm = belt ? (s.tp - 1) * 100 : 0;   // 鏡頭或藍牙跑步：人停下來，角色也停；步頻放在 tp 裡
      if (s.act === 'work' && !pr.done && now >= s.t0 && !(belt && s.kg < 0.3)) { sub = 'work'; if (pr.cam) this.ph = (this.ph || 0) + ((remote ? s.ph : this.ph2 ?? s.ph) - (this.ph || 0)) * (1 - Math.exp(-dt * (remote ? 3.5 : 14))); if (m.load === 'time') { this.phase += dt * (spm > 40 ? spm / 120 : cadence(s.kg)); pose = runPose(this.phase % 1, s.kg, spm); } else pose = movePose(m, pr.cam ? this.ph : repCurve(pr.u), s.sd); k = 1; } else { sub = 'ready'; if (s.act === 'work' && now < s.t0) pose = readyPose(m, s.sd); else if (em === null) { const i = Math.floor(now / 5200 + (s.sid || 0) * 0.37) % REST_N; sub = 'rest' + i; pose = restPose(m, i, now); } else pose = emotePose(['bench', 'flat', 'seat'].includes(m.station) ? sitBase() : P({ ...{ lf: [0.13, 0.08, 0], rf: [-0.13, 0.08, 0] } }), em, now); }
      if (m.load === 'time' && sub !== 'work') { pose = { ...pose, hip: [pose.hip[0], pose.hip[1] + DECK, pose.hip[2]] }; for (const h of ['lh', 'rh', 'lf', 'rf']) pose[h] = [pose[h][0], pose[h][1] + DECK, pose[h][2]]; }
    } else if (sit) { sub = 'sit'; pose = loungePose(now, dk ? s.hd[1] : null, s.sid); if (em !== null) pose = emotePose(pose, em, now); }
    else { sub = 'free'; pose = this.freePose(dt, moving, now); if (em !== null) pose = emotePose(pose, em, now); }
    if (em !== null && sub !== 'work' && !(s.act === 'work' && now < s.t0)) { sub += 'em' + em; if (s.hd && !dk && !(this.sp > 0.3 && !at)) pose.drop = 1; }
    const key = sub + (on ? s.sid : '');
    if (key !== this.sub) { this.from = this.last; this.fg = [this.g.position.x, this.g.position.z, this.g.rotation.y, this.k]; this.cut = this.sub ? now : -1e9; this.sub = key; this.bl = em === null ? 850 : 380; }
    const b = ease((now - this.cut) / (this.bl || 850)), tx = on ? st.x : this.x, tz = on ? st.z : this.z, tr = on ? st.ry : this.r;
    if (b < 1 && this.from) { pose = lerpPose(this.from, pose, b); this.g.position.set(this.fg[0] + (tx - this.fg[0]) * b, 0, this.fg[1] + (tz - this.fg[1]) * b); this.g.rotation.y = turn(this.fg[2], tr, b); this.k = this.fg[3] + (k - this.fg[3]) * b; }
    else { this.g.position.set(tx, 0, tz); this.g.rotation.y = tr; this.k = k; }
    this.last = pose;
    let it = null;
    if (at && (m.eq === 'bb' || m.eq === 'bw')) it = { eq: m.eq, kg: s.kg, side: 'B', load: m.load, full: m.series === 'dead' };
    else if (s.hd) it = { eq: s.hd[0], kg: s.hd[1], side: s.hd[2], load: s.hd[3] };
    av.setItem(it); av.apply(pose, at ? st.rack : null, this.k);
    return pr;
  }
  freePose(dt, v, now) {
    const { s } = this, dk = s.hd?.[0] === 'dk', one = !dk && s.hd?.[3] === 'one';
    this.sp = (this.sp || 0) + (v - (this.sp || 0)) * (1 - Math.exp(-dt * 9)); const a = Math.min(1, this.sp / 1.6); this.phase += dt * this.sp * 4.3;
    const q = Math.sin(this.phase), c = Math.cos(this.phase), br = Math.sin(now / 900) * 0.004, sw = s.hd && !dk ? 0.07 : 0.2;
    const o = P({ hip: [0, 0.925 - a * 0.02 + Math.abs(c) * 0.02 * a, 0], th: 0.02 + 0.05 * a, lf: [0.09, 0.08 + Math.max(0, c) * 0.1 * a, q * 0.3 * a], rf: [-0.09, 0.08 + Math.max(0, -c) * 0.1 * a, -q * 0.3 * a], lt: Math.max(0, -q) * 0.45 * a, rt: Math.max(0, q) * 0.45 * a,
      lh: [0.245, 0.82 + br + a * 0.03, 0.05 - q * sw * a], rh: [-0.245, 0.82 + br + a * 0.03, 0.05 + q * sw * a] });
    if (dk) { o.rh = [-0.2, 1.06 + br, 0.27]; o.rp = [-0.6, -0.8, -0.6]; }
    if (one) { o.lh = [0.05, 0.84 + br, 0.16]; o.rh = [-0.05, 0.84 + br, 0.16]; }
    if (s.act === 'pick') { o.th = 0.35; o.lh = [0.2, 0.95, 0.45]; o.rh = [-0.2, 0.95, 0.45]; }
    return o;
  }
}
