// 動作資料與姿勢。角色面向 +z，左手邊是 +x。t：0＝起始，1＝動作另一端
const L1 = 0.29, L2 = 0.31, REACH = 0.592, SH = 0.46, SW = 0.19;
const mix = (a, b, t) => a + (b - a) * t;
export const DIM = { L1, L2, SH, SW, THIGH: 0.44, SHIN: 0.42 };

export function P(o = {}) {
  return { hip: [0, 0.93, 0], th: 0.02, head: 0,
    lh: [0.245, 0.81, 0.04], rh: [-0.245, 0.81, 0.04], lp: [0.35, -0.2, -1], rp: [-0.35, -0.2, -1],
    lf: [0.11, 0.08, 0], rf: [-0.11, 0.08, 0], lt: 0, rt: 0, lk: [0.12, 0, 1], rk: [-0.12, 0, 1],
    dz: 0, bd: [0, -1, 0], drop: 0, thumb: 0, ...o };
}
export function lerpPose(a, b, t) {
  const o = {};
  for (const k in b) o[k] = Array.isArray(b[k]) ? b[k].map((v, i) => mix(a[k][i], v, t)) : mix(a[k], b[k], t);
  return o;
}
// 身體上的一點：離髖部往上 up、往胸前 fr
const at = (hip, th, up, fr, x = 0) => [x, hip[1] + up * Math.cos(th) - fr * Math.sin(th), hip[2] + up * Math.sin(th) + fr * Math.cos(th)];
const pair = (p, x) => ({ lh: [x, p[1], p[2]], rh: [-x, p[1], p[2]] });
const poles = (x, y, z) => ({ lp: [x, y, z], rp: [-x, y, z] });
const feet = (x, y = 0.08, z = 0) => ({ lf: [x, y, z], rf: [-x, y, z] });
const knees = (x, y, z) => ({ lk: [x, y, z], rk: [-x, y, z] });
const hang = (hip, th, x, z) => {                       // 手臂伸直往下垂，z 固定（槓貼近身體）
  const s = at(hip, th, SH, 0), dx = x - SW, dz = z - s[2];
  return [0, s[1] - Math.sqrt(Math.max(0.01, REACH * REACH - dx * dx - dz * dz)), z];
};

const squat = {
  back(t) { const th = mix(0.08, 0.66, t), hip = [0, mix(0.92, 0.47, t), 0.1 * Math.cos(th) - 0.5 * Math.sin(th)];
    return P({ hip, th, head: -0.1 * t, ...pair(at(hip, th, 0.49, -0.105), 0.37), ...poles(0.2, -1, -0.5), ...feet(0.18), ...knees(0.45, 0, 1) }); },
  front(t) { const th = mix(0.03, 0.34, t), hip = [0, mix(0.92, 0.45, t), 0.08 - 0.46 * Math.sin(th) - 0.13 * Math.cos(th)];
    return P({ hip, th, ...pair(at(hip, th, 0.47, 0.14), 0.23), ...poles(0.1, 0.25, 1), ...feet(0.18), ...knees(0.5, 0, 1) }); },
  goblet(t) { const th = mix(0.02, 0.32, t), hip = [0, mix(0.92, 0.45, t), 0.02 - 0.5 * Math.sin(th)];
    return P({ hip, th, ...pair(at(hip, th, 0.36, 0.22), 0.075), ...poles(0.35, -1, 0.1), ...feet(0.21), ...knees(0.6, 0, 1), bd: [0, -1, 0] }); },
  sides(t) { const th = mix(0.03, 0.55, t), hip = [0, mix(0.92, 0.5, t), 0.04 - 0.46 * Math.sin(th)], s = at(hip, th, SH, 0);
    return P({ hip, th, ...pair([0, s[1] - 0.57, s[2] + 0.02], 0.29), ...feet(0.16), ...knees(0.3, 0, 1) }); },
};
squat.air = (t) => {                                     // 徒手：蹲下時手往前伸，幫忙平衡
  const th = mix(0.02, 0.5, t), hip = [0, mix(0.955, 0.46, t), 0.01 - 0.5 * Math.sin(th)], s = at(hip, th, SH - 0.02, 0), a = mix(0.05, 1.5, Math.min(1, t * 1.25));
  return P({ hip, th, head: 0.1 * t, ...pair([0, s[1] - 0.57 * Math.cos(a), s[2] + 0.57 * Math.sin(a)], mix(0.25, 0.17, t)), ...poles(0.6, -0.6, -0.4), ...feet(0.17), ...knees(0.42, 0, 1) }); };
const push = (t) => {                                    // 伏地挺身：腳尖不動，身體一直線上下
  const a = mix(0.34, 0.085, t), th = Math.PI / 2 - a, z0 = -0.75, hip = [0, 0.17 + 0.886 * Math.sin(a), z0 + 0.886 * Math.cos(a)];
  return P({ hip, th, head: th - 0.3, ...pair([0, 0.055, 0.53], 0.27), ...poles(0.75, 0.35, -0.8), ...feet(0.08, 0.17, z0), lt: 1.4, rt: 1.4, ...knees(0.05, -1, 0) }); };
const dead = {
  bar(u) { const t = 1 - u, th = mix(0.0, 1.08, t), hip = [0, mix(0.925, 0.58, t ** 1.15), mix(0, -0.3, t)];
    return P({ hip, th, head: 0.35 * t, ...pair(hang(hip, th, 0.3, 0.12), 0.3), ...poles(0.2, 0, -1), ...feet(0.13), ...knees(0.18, 0, 1), dz: 1 }); },
  rdl(t) { const th = mix(0, 1.24, t), hip = [0, mix(0.92, 0.84, t), mix(0, -0.26, t)];
    return P({ hip, th, head: 0.5 * t, ...pair(hang(hip, th, 0.3, 0.13), 0.3), ...poles(0.2, 0, -1), ...feet(0.12), ...knees(0.1, 0, 1), dz: 1 }); },
  mid(u) { const t = 1 - u, th = mix(0, 1.0, t), hip = [0, mix(0.9, 0.59, t), mix(-0.02, -0.32, t)];
    return P({ hip, th, head: 0.35 * t, ...pair(hang(hip, th, 0.05, mix(0.13, 0.07, t)), 0.05), ...poles(0.4, 0, -1), ...feet(0.25), ...knees(0.5, 0, 1) }); },
  sides(u) { const t = 1 - u, th = mix(0, 1.05, t), hip = [0, mix(0.925, 0.56, t), mix(0, -0.3, t)];
    return P({ hip, th, head: 0.35 * t, ...pair(hang(hip, th, 0.29, 0.06), 0.29), ...poles(0.2, 0, -1), ...feet(0.13), ...knees(0.15, 0, 1) }); },
};
const LIE = { hip: [0, 0.545, 0], th: -Math.PI / 2, head: -Math.PI / 2 + 0.12, ...feet(0.27, 0.08, 0.36), ...knees(0.3, 1, 0.3) };
const bench = {
  bar(t) { return P({ ...LIE, ...pair([0, mix(1.115, 0.72, t), mix(-0.48, -0.36, t)], 0.37), ...poles(0.8, -1, 0.35), dz: 1 }); },
  db(t) { return P({ ...LIE, ...pair([0, mix(1.115, 0.76, t), mix(-0.46, -0.38, t)], mix(0.2, 0.4, t)), ...poles(0.8, -1, 0.35), dz: 1, bd: [0, -0.25, -1] }); },
};
const SIT = { hip: [0, 0.55, -0.02], th: -0.1, ...feet(0.2, 0.08, 0.42), ...knees(0.25, 0.6, 1) };
const press = {
  bar(t) { const s = 1.39; return P({ th: mix(-0.04, 0.02, t), ...pair([0, mix(s + 0.02, s + 0.55, t), mix(0.15, 0.02, Math.min(1, t * 1.4))], mix(0.25, 0.3, t)), ...poles(0.35, -1, 0.5), ...feet(0.15), dz: 1 }); },
  hands(sit) { return (t) => { const b = sit ? SIT : { ...feet(0.15) }, s = (sit ? 0.55 : 0.93) + 0.46;
    return P({ ...b, ...pair([0, mix(s + 0.13, s + 0.57, t), mix(0.05, 0, t) - (sit ? 0.05 : 0)], mix(0.33, 0.21, t)), ...poles(0.6, -1, 0.25), dz: 1, lbd: 0, bd: [0, -0.35, -1] }); }; },
};
export const BAR_Y = 2.3;
const pull = (w, px, pz, bk = 0) => (t) => {
  const th = mix(-0.04, -0.2, t), sy = BAR_Y - mix(0.58, 0.06, t), hip = [0, sy - 0.46 * Math.cos(th), mix(0.02 + bk, -0.1, t)];
  return P({ hip, th, head: -0.12, ...pair([0, BAR_Y, 0], w), ...poles(px, -1, pz), lf: [0.07, hip[1] - 0.72, hip[2] - 0.32], rf: [-0.07, hip[1] - 0.72, hip[2] - 0.32], lt: 0.9, rt: 0.9 });
};

export const DECK = 0.19;
export function runPose(t, v, spm = 0) {                          // 跑步機：t 是步伐進度，v 是時速。腳步大小配合速度，看起來才不會打滑
  const a = t * Math.PI * 2, q = Math.sin(a), c = Math.cos(a), run = Math.min(1, Math.max(0, (v - 6) / 2, (spm - 135) / 35)), A = Math.min(0.44, 0.13 + v * 0.036), lift = mix(0.1, 0.24, run), y = DECK + 0.08, h = DECK + mix(0.92, 0.89, run) + Math.abs(c) * mix(0.015, 0.045, run), w = mix(0.2, 0.17, run), hy = h + mix(-0.1, 0.17, run), z = mix(0.05, 0.16, run);
  return P({ hip: [0, h, 0], th: mix(0.03, 0.11, run), lf: [0.085, y + Math.max(0, c) * lift, q * A - run * Math.max(0, -q) * 0.05], rf: [-0.085, y + Math.max(0, -c) * lift, -q * A - run * Math.max(0, q) * 0.05], lt: Math.max(0, -q) * mix(0.4, 0.9, run), rt: Math.max(0, q) * mix(0.4, 0.9, run),
    lh: [0.25 - run * 0.04, hy, z - q * w], rh: [-0.25 + run * 0.04, hy, z + q * w], lp: [0.4, -0.4, -1], rp: [-0.4, -0.4, -1] });
}
export const cadence = (v) => (1.3 + 0.13 * v) / 2;      // 每秒幾個步伐循環

export const SERIES = [
  { id: 'squat', name: '深蹲', color: '#c93427' }, { id: 'bench', name: '臥推', color: '#2560b4' },
  { id: 'dead', name: '硬舉', color: '#d99a0b' }, { id: 'press', name: '肩推', color: '#28804c' },
  { id: 'pull', name: '引體向上', color: '#66737d' }, { id: 'cardio', name: '有氧', color: '#87539b' }];
export const EQ = { db: '啞鈴', kb: '壺鈴', bb: '槓鈴', bw: '單槓', no: '徒手', tm: '跑步機' };

const SQ = ['吸氣，屁股往後坐下去', '吐氣，腳掌踩穩站起來'], BP = ['吸氣，慢慢放到胸前', '吐氣，往上推'];
const DL = ['吐氣，腳推地站直', '吸氣，屁股往後放回去'], OP = ['吐氣，往頭頂推', '吸氣，慢慢放回肩膀'], PU = ['吐氣，把胸口拉向單槓', '吸氣，慢慢放下來'];
// load：pair＝一手一顆（可改單手）；one＝一顆雙手握；bar＝槓鈴；body＝徒手；add／assist＝引體向上加重、輔助
export const MOVES = [
  ['bw_squat', '徒手深蹲', 'squat', 'no', 'body', 'floor', squat.air, SQ, '腳跟踩穩，膝蓋朝腳尖方向，手往前伸幫忙平衡。', 0],
  ['bb_back', '槓鈴背蹲舉', 'squat', 'bb', 'bar', 'rack', squat.back, SQ, '槓放在上背，不要壓在脖子上。膝蓋朝腳尖方向。', 40],
  ['bb_front', '槓鈴前蹲舉', 'squat', 'bb', 'bar', 'rack', squat.front, SQ, '手肘抬高，槓靠在肩膀前側，上身盡量挺直。', 30],
  ['db_squat', '啞鈴深蹲', 'squat', 'db', 'pair', 'floor', squat.sides, SQ, '啞鈴垂在身體兩側，背打直。', 10],
  ['kb_goblet', '壺鈴高腳杯深蹲', 'squat', 'kb', 'one', 'floor', squat.goblet, SQ, '壺鈴貼近胸口，手肘往下。', 12],
  ['bb_bench', '槓鈴臥推', 'bench', 'bb', 'bar', 'bench', bench.bar, BP, '肩胛往後夾，雙腳踩地，手腕打直。', 30],
  ['db_bench', '啞鈴臥推', 'bench', 'db', 'pair', 'flat', bench.db, BP, '手肘不要張到跟肩膀一樣高。', 10],
  ['kb_bench', '壺鈴臥推', 'bench', 'kb', 'pair', 'flat', bench.db, BP, '壺鈴靠在前臂外側，手腕打直。', 8],
  ['bw_push', '伏地挺身', 'bench', 'no', 'body', 'floor', push, ['吸氣，胸口慢慢靠近地面', '吐氣，把地板推開'], '頭到腳跟一直線，屁股不要翹起或塌下去。太難就改成膝蓋著地。', 0],
  ['bb_dead', '槓鈴傳統硬舉', 'dead', 'bb', 'bar', 'platform', dead.bar, DL, '槓貼近小腿，背打直，先踩地再站起來。', 50],
  ['bb_rdl', '槓鈴羅馬尼亞硬舉', 'dead', 'bb', 'bar', 'platform', dead.rdl, ['吸氣，屁股往後推', '吐氣，髖部往前站直'], '膝蓋微彎就好，槓沿著大腿往下滑。', 40],
  ['db_dead', '啞鈴硬舉', 'dead', 'db', 'pair', 'floor', dead.sides, DL, '啞鈴貼近腿側，背打直。', 12],
  ['kb_dead', '壺鈴硬舉', 'dead', 'kb', 'one', 'floor', dead.mid, DL, '壺鈴放在兩腳中間，站寬一點。', 16],
  ['bb_press', '槓鈴肩推', 'press', 'bb', 'bar', 'rack', press.bar, OP, '夾緊屁股和肚子，不要往後仰。', 20],
  ['db_press', '啞鈴肩推（站姿）', 'press', 'db', 'pair', 'floor', press.hands(false), OP, '夾緊屁股和肚子，不要往後仰。', 8],
  ['db_press_sit', '啞鈴肩推（坐姿）', 'press', 'db', 'pair', 'seat', press.hands(true), OP, '背靠好椅背，雙腳踩地。', 8],
  ['kb_press', '壺鈴肩推', 'press', 'kb', 'pair', 'floor', press.hands(false), OP, '壺鈴靠在前臂外側，手腕打直。', 8],
  ['pu_over', '引體向上（正握）', 'pull', 'bw', 'body', 'bar', pull(0.31, 0.5, 0.05), PU, '手掌朝前，握得比肩膀寬一點。', 0],
  ['pu_under', '引體向上（反握）', 'pull', 'bw', 'body', 'bar', pull(0.18, 0.1, 0.6), PU, '手掌朝自己，握得跟肩膀差不多寬。', 0],
  ['pu_neutral', '引體向上（對握）', 'pull', 'bw', 'body', 'bar', pull(0.24, 0.15, 0.5), PU, '兩手掌心相對，握平行把手。', 0],
  ['pu_weight', '引體向上（負重）', 'pull', 'bw', 'add', 'bar', pull(0.31, 0.5, 0.05), PU, '先能穩穩做完徒手，再加重量。', 5],
  ['pu_assist', '引體向上（彈力帶輔助）', 'pull', 'bw', 'assist', 'bar', pull(0.31, 0.5, 0.05, -0.17), PU, '踩進彈力帶前先確認綁牢。', 20],
  ['tm', '跑步機', 'cardio', 'tm', 'time', 'tread', (t) => runPose(t, 5), ['', ''], '先慢慢走，再加速。家裡沒有跑步機，就原地踏步或超慢跑。', 5],
].map(([id, name, series, eq, load, station, pose, cue, tip, kg]) => ({ id, name, series, eq, load, station, pose, cue, tip, kg }));
export const MOVE = Object.fromEntries(MOVES.map((m) => [m.id, m]));

// 完整姿勢：處理單手時空著的那隻手
export function movePose(m, t, side) {
  const p = m.pose(t);
  if (m.load === 'pair' && side !== 'B') {
    const k = side === 'R' ? 'l' : 'r', s = side === 'R' ? 1 : -1;
    const sh = [s * SW, p.hip[1] + SH * Math.cos(p.th), p.hip[2] + SH * Math.sin(p.th)];
    p[k + 'h'] = m.station === 'flat' ? [s * 0.1, 0.7, -0.14] : m.station === 'seat' ? [s * 0.2, 0.66, 0.24] : [s * 0.3, sh[1] - 0.52, sh[2] + 0.05];
    p[k + 'p'] = [s, -0.1, -0.6];
  }
  return p;
}
// 就位等待時的姿勢
export function readyPose(m, side) {
  if (m.station === 'bench') return P({ ...LIE, ...pair([0, 0.7, -0.16], 0.12), ...poles(1, 0, 0.2) });
  if (m.station === 'flat') return movePose(m, 1, side);
  if (m.station === 'seat') { const p = movePose(m, 0, side); return { ...p, ...pair([0, 0.74, 0.22], 0.2), dz: 0, bd: [0, -1, 0], ...poles(0.5, -0.2, -1) }; }
  if (m.load === 'one') return P({ ...pair([0, 0.8, 0.15], 0.05), ...poles(0.6, 0, -1) });
  return P({ ...feet(0.13) });
}
// 打招呼：0 加油、1 讚、2 拍手、3 嗨。o 是下半身的姿勢，手的高度跟著肩膀走
export const EM_MS = 3000;
export const sitBase = () => P({ ...SIT, th: 0 });
export function emotePose(o, i, now) {
  const y = o.hip[1] + SH * Math.cos(o.th), z = o.hip[2] + SH * Math.sin(o.th), w = Math.sin(now / 120), v = Math.sin(now / 130); o = { ...o, lp: [1, -0.6, -0.2], rp: [-1, -0.6, -0.2] };
  if (i === 0) { o.lh = [0.27, y + 0.42 + w * 0.12, z + 0.06]; o.rh = [-0.27, y + 0.42 - w * 0.12, z + 0.06]; }
  else if (i === 1) { o.rh = [-0.24, y - 0.04, z + 0.43 + Math.max(0, w) * 0.05]; o.rp = [-0.5, -1, -0.2]; o.thumb = 1; }
  else if (i === 2) { const d = 0.035 + Math.abs(v) * 0.15; o.lh = [d, y - 0.08, z + 0.36]; o.rh = [-d, y - 0.08, z + 0.36]; }
  else if (i === 4) { const u = Math.max(0, Math.sin(now / 300)); o.rh = [-0.12, y + 0.05 + u * 0.05, z + 0.44 + u * 0.08]; o.rp = [-0.6, -1, -0.2]; }   // 乾杯
  else o.rh = [-0.36 + w * 0.15, y + 0.43, z + 0.1];
  return o;
}
// 坐在休息區：靠著椅背，每隔幾秒喝一口。每個人的時間錯開
export function loungePose(now, drink, seed) {
  const b = Math.sin(now / 900) * 0.008, o = P({ ...SIT, hip: [0, 0.54, -0.04], th: -0.13 + b }), y = o.hip[1] + SH, T = 7600, t = ((now + seed * 2300) % T) / T;
  o.lh = [0.2, 0.67, 0.27]; o.lp = [1, -0.3, -0.6]; o.rh = [-0.2, 0.67, 0.27]; o.rp = [-1, -0.3, -0.6];
  if (drink === null) return o;
  const e = (v) => { v = Math.min(1, Math.max(0, v)); return v * v * (3 - 2 * v); }, u = e(t / 0.13) * (1 - e((t - 0.34) / 0.13)), hi = drink === 3 ? [-0.03, y + 0.0, 0.105] : drink < 2 ? [-0.02, y + 0.2, 0.08] : [-0.02, y + 0.13, 0.055];
  o.rh = [-0.19, 0.76, 0.3].map((v, i) => mix(v, hi[i], u)); o.rp = [-1, -0.7, 0]; o.head = (drink === 3 ? 0.08 : -0.16) * u; return o;
}
// 還沒開始和組間休息：器材放地上，站著喘口氣，臥推椅上就坐起來。每幾秒換一個小動作
export const REST_N = 3;
export function restPose(m, i, now) {
  const sit = ['bench', 'flat', 'seat'].includes(m.station), b = Math.sin(now / 620) * 0.008, o = sit ? sitBase() : P({ ...feet(0.13) }); o.drop = 1; o.th += 0.04 + b; o.hip = [0, o.hip[1] + b * 0.5, o.hip[2]];
  const y = o.hip[1] + SH, z = o.hip[2], w = Math.sin(now / 260);
  if (sit) { o.lh = [0.2, 0.66, 0.3]; o.rh = [-0.2, 0.66, 0.3]; o.lp = [1, -0.3, -0.6]; o.rp = [-1, -0.3, -0.6]; }
  if (i === 1) { o.rh = [-0.09, y + 0.24, z + 0.17 + w * 0.012]; o.rp = [-1, -0.7, 0.3]; o.head = -0.12; }                         // 擦汗
  if (i === 2) { o.lh = [-0.2, y - 0.1, z + 0.3]; o.rh = [0.03, y - 0.13, z + 0.36]; o.lp = [0.6, -0.2, 1]; o.rp = [-1, -0.8, 0]; }   // 手臂橫過胸前伸展
  if (i === 0 && !sit) { o.lh = [0.2, o.hip[1] + 0.06, z + 0.02]; o.rh = [-0.2, o.hip[1] + 0.06, z + 0.02]; o.lp = [1, 0.1, -0.5]; o.rp = [-1, 0.1, -0.5]; }   // 手叉腰
  return o;
}
export function repCurve(u) {                           // 一下的節奏：去程、停一下、回程
  const s = (x) => x * x * (3 - 2 * x);
  return u < 0.44 ? s(u / 0.44) : u < 0.52 ? 1 : u < 0.94 ? 1 - s((u - 0.52) / 0.42) : 0;
}
export const LEAD = 1.1;

// 顯示與計算
export const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
export const amount = (m, n) => (m.load === 'time' ? `${Math.round(n / 6) / 10} 分鐘` : `${n} 下`);
export const loadText = (m, kg, side) => m.load === 'time' ? `時速 ${kg} 公里` : m.load === 'body' ? '徒手' : m.load === 'add' ? `加 ${kg} 公斤` : m.load === 'assist' ? `輔助 ${kg} 公斤`
  : m.load === 'pair' ? (side === 'B' ? `單手 ${kg} 公斤 ×2` : `${side === 'R' ? '右' : '左'}手 ${kg} 公斤`) : `${kg} 公斤`;
export const volume = (m, kg, side, reps) => ['body', 'add', 'assist', 'time'].includes(m.load) ? (m.load === 'add' ? kg * reps : 0) : kg * reps * (m.load === 'pair' && side === 'B' ? 2 : 1);
export function plates(kg) {
  const bar = kg >= 20 ? 20 : kg >= 15 ? 15 : kg >= 10 ? 10 : kg, side = []; let r = (kg - bar) / 2;
  for (const p of [25, 20, 15, 10, 5, 2.5, 1.25]) while (r >= p - 1e-6) { side.push(p); r -= p; }
  return { bar, side, left: Math.round(r * 200) / 100 };
}

// 一句話輸入：「十個啞鈴臥推 10 公斤」
export function parse(text) {
  let s = text.normalize('NFKC').toLowerCase().replace(/\s+/g, '');
  const D = { 零: 0, 一: 1, 二: 2, 兩: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
  s = s.replace(/[零一二兩三四五六七八九十百]+/g, (w) => {
    let n = 0, c = 0; for (const ch of w) { if (ch === '百') { n += (c || 1) * 100; c = 0; } else if (ch === '十') { n += (c || 1) * 10; c = 0; } else c = D[ch]; } return n + c; });
  const num = (re) => { const m = s.match(re); return m ? +m[1] : null; };
  let kg = num(/(\d+(?:\.\d+)?)(?:公斤|kg|k(?!g)|斤)/), lb = num(/(\d+(?:\.\d+)?)(?:磅|lb)/);
  if (/公斤半|kg半/.test(s) && kg !== null) kg += 0.5;
  if (kg === null && lb !== null) kg = Math.round(lb * 0.4536 * 2) / 2;
  const reps = num(/(\d+)(?:下|次|個|reps?)/), sets = num(/(\d+)(?:組|sets?)/);
  const has = (r) => r.test(s);
  if (has(/跑步|慢跑|快走|有氧|跑步機/)) { const v = num(/(\d+(?:\.\d+)?)(?:公里|km)/); return { move: 'tm', kg: v, reps: null, min: num(/(\d+)分/), sets: null, side: null }; }
  const ser = has(/臥推|伏地挺身|俯臥撐/) ? 'bench' : has(/硬舉|rdl/) ? 'dead' : has(/引體|單槓|拉單/) ? 'pull' : has(/肩推|推舉|肩上推/) ? 'press' : has(/深蹲|蹲舉|前蹲|背蹲|高腳杯|蹲/) ? 'squat' : null;
  if (!ser) return null;
  const eq = has(/啞鈴/) ? 'db' : has(/壺鈴/) ? 'kb' : has(/槓鈴/) ? 'bb' : has(/徒手|自重|伏地挺身|俯臥撐/) || (ser === 'squat' && kg === null) ? 'no' : null;
  const hint = [[/前蹲/, 'bb_front'], [/背蹲/, 'bb_back'], [/高腳杯/, 'kb_goblet'], [/羅馬尼亞|rdl/, 'bb_rdl'], [/坐/, 'db_press_sit'], [/反握/, 'pu_under'], [/對握/, 'pu_neutral'], [/負重|加重/, 'pu_weight'], [/輔助|彈力帶/, 'pu_assist']];
  let best = null, top = -1;
  for (const m of MOVES) {
    if (m.series !== ser) continue;
    let v = 0; if (eq && m.eq === eq) v += 5; if (eq ? m.eq !== eq && m.eq !== 'bw' : m.eq === 'no') v -= 5;
    for (const [r, id] of hint) if (has(r) && id === m.id) v += 11;
    if (v > top) { top = v; best = m; }
  }
  if (ser === 'pull' && kg && best.load === 'body') best = MOVE.pu_weight;
  return { move: best.id, kg, reps, sets, side: has(/左手/) ? 'L' : has(/右手|單手/) ? 'R' : null };
}

// 課表：[動作, 每組幾下, 幾組, 哪隻手]
export const ROUTINES = [
  { name: '徒手入門', need: '不用器材', list: [['bw_squat', 10, 2], ['bw_push', 6, 2], ['bw_squat', 12, 1], ['bw_push', 6, 1]] },
  { name: '啞鈴全身', need: '啞鈴', list: [['db_squat', 10, 3], ['db_press', 8, 3], ['db_dead', 10, 3], ['bw_push', 8, 2]] },
  { name: '壺鈴全身', need: '壺鈴', list: [['kb_goblet', 10, 3], ['kb_dead', 10, 3], ['kb_press', 6, 2, 'R'], ['kb_press', 6, 2, 'L']] },
  { name: '有氧加徒手', need: '跑步機，或原地慢跑', list: [['tm', 8, 1], ['bw_squat', 10, 2], ['bw_push', 6, 2], ['tm', 5, 1]] },
  { name: '槓鈴三項', need: '槓鈴、深蹲架、臥推椅', list: [['bb_back', 5, 3], ['bb_bench', 5, 3], ['bb_dead', 5, 2]] },
];
