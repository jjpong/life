// 鏡頭怎麼擺：文字建議，加兩張小圖（從上面看的位置、畫面裡該看到的樣子）
import { DIM, movePose } from './moves.js';
import { kindOf } from './count.js';
const { L1, L2, SH, SW, THIGH, SHIN } = DIM;
const LEG = { yaw: 0.75, w: '斜前方', at: '放在斜前方，跟腰差不多高，離你 2 到 2.5 公尺', see: '全身入鏡最準。空間不夠就拍上半身，但蹲到最低時肩膀也要看得到', hold: '直放', y: 1 };
const G = {
  squat: LEG, dead: { ...LEG, see: '全身入鏡最準。空間不夠就拍上半身，但彎到最低時肩膀也要看得到' }, rdl: { ...LEG, see: '全身入鏡最準。空間不夠就拍上半身，但彎到最低時肩膀也要看得到' },
  push: { yaw: 1.57, w: '正側面', at: '放在正側面的矮凳或地上，離你 2 公尺左右', see: '頭、手和腳都要入鏡', hold: '橫放', y: 0.4 },
  bench: { yaw: 1.05, w: '側面偏腳那邊', at: '放在側面偏腳的那一邊，比椅面高一點，離你 2 公尺左右', see: '頭到膝蓋，還有手伸直的位置都要入鏡', hold: '橫放', y: 0.8 },
  press: { yaw: 0, w: '正前方', at: '放在正前方，跟胸口差不多高，離你 1.5 到 2 公尺', see: '手舉到最高也要入鏡，下面拍到腰就好', hold: '直放', y: 1.3 },
  cardio: { yaw: 0, w: '正前方', at: '放在正前方，跟胸口到臉差不多高，離你 1 到 2 公尺', see: '頭和兩邊肩膀入鏡就夠，拍得到手會更準', hold: '直放', y: 1.3 },
  pull: { yaw: 0, w: '正前方或正後方', at: '放在正前方或正後方，跟胸口差不多高，離你 2.5 公尺左右', see: '單槓到腰都要入鏡', hold: '直放', y: 1.5 },
};
export const placeText = (m) => { const g = G[kindOf(m)]; return `鏡頭${g.at}。${g.see}`; };
const add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k), dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0), unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
function bend(a, t, l1, l2, pole) { let d = add(t, a, -1); const l = Math.min(Math.hypot(...d), (l1 + l2) * 0.999); d = unit(d); const e = unit(add(pole, d, -dot(pole, d))), c = (l1 * l1 + l * l - l2 * l2) / (2 * l); return add(add(a, d, c), e, Math.sqrt(Math.max(0, l1 * l1 - c * c))); }
function figure(m, t, yaw) {                             // 火柴人：[頭, [線…]]，座標是鏡頭看到的左右與高度
  const p = movePose(m, t, 'B'), s = Math.sin(p.th), c = Math.cos(p.th), up = (k, x = 0) => [x, p.hip[1] + k * c, p.hip[2] + k * s], on = ([x, y, z]) => [x * Math.cos(yaw) - z * Math.sin(yaw), y], L = [];
  for (const [q, d] of [['l', 1], ['r', -1]]) { const S = up(SH, d * SW), H = up(0, d * 0.09), W = p[q + 'h'], F = p[q + 'f']; L.push([up(SH), S, bend(S, W, L1, L2, p[q + 'p']), W], [up(0), H, bend(H, F, THIGH, SHIN, p[q + 'k']), F]); }
  L.push([up(0), up(SH)]); return { head: on(up(0.68)), lines: L.map((l) => l.map(on)) };
}
export function placeHelp(m) {
  const k = kindOf(m), g = G[k], half = k === 'press' || k === 'pull' || k === 'cardio', a = figure(m, 0, g.yaw), b = figure(m, 1, g.yaw), all = [a, b].flatMap((f) => [...f.lines.flat(), [f.head[0], f.head[1] + 0.14], [f.head[0], f.head[1] - 0.12]]);
  const xs = all.map((v) => v[0]), ys = all.map((v) => v[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y1 = Math.max(...ys), y0 = half ? Math.min(a.lines[4][0][1], b.lines[4][0][1]) - 0.2 : Math.min(...ys), W = g.hold === '橫放' ? 132 : 84, H = g.hold === '橫放' ? 88 : 112, X = 60 + (120 - W) / 2 - 30, Y = 6 + (112 - H) / 2, z = Math.min((W - 18) / (x1 - x0), (H - 18) / (y1 - y0));
  const pt = ([x, y]) => `${(X + W / 2 + (x - (x0 + x1) / 2) * z).toFixed(1)},${(Y + H / 2 - (y - (y0 + y1) / 2) * z).toFixed(1)}`, draw = (f, o) => { const [hx, hy] = pt(f.head).split(','); return `<g opacity="${o}">${f.lines.map((l) => `<polyline points="${l.map(pt).join(' ')}"/>`).join('')}<circle cx="${hx}" cy="${hy}" r="${(0.115 * z).toFixed(1)}"/></g>`; };
  const see = `<svg viewBox="0 0 180 124" role="img" aria-label="畫面裡要看到：${g.see}"><clipPath id="pf"><rect x="${X}" y="${Y}" width="${W}" height="${H}" rx="7"/></clipPath><rect class="fr" x="${X}" y="${Y}" width="${W}" height="${H}" rx="7"/><g class="man" clip-path="url(#pf)">${draw(b, 0.32)}${draw(a, 1)}</g></svg>`;
  // 從上面看：人面向下方，鏡頭在 yaw 的方向
  const lie = k === 'push' ? 1 : k === 'bench' ? -1 : 0, cx = lie || g.yaw > 0.5 ? 62 : 90, cy = lie ? 62 : 34, R = lie ? 80 : 66, px = cx + Math.sin(g.yaw) * R, py = cy + Math.cos(g.yaw) * R, deg = -g.yaw * 180 / Math.PI;
  const one = (x, y, r) => `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${r.toFixed(0)})"><path class="ray" d="M0 -10 L-17 ${-R + 26} H17 Z"/><rect class="cm" x="-11" y="-7" width="22" height="14" rx="4"/><circle class="ln" cy="-7" r="4.5"/></g>`;
  const man = lie ? `<rect class="bd" x="${cx - 9}" y="${cy - 34}" width="18" height="68" rx="9"/><circle class="hd" cx="${cx}" cy="${cy + lie * 41}" r="9"/>` : `<rect class="bd" x="${cx - 20}" y="${cy - 8}" width="40" height="16" rx="8"/><circle class="hd" cx="${cx}" cy="${cy}" r="9"/><path class="ar" d="M${cx - 5} ${cy + 13} L${cx} ${cy + 20} L${cx + 5} ${cy + 13}"/>`;
  const top = `<svg viewBox="0 0 180 124" role="img" aria-label="鏡頭放在${g.w}">${one(px, py, deg)}${man}</svg>`;
  return `<div class="figs"><figure>${top}<figcaption>從上看：放${g.w}</figcaption></figure><figure>${see}<figcaption>畫面要像這樣</figcaption></figure></div>
    <ul><li>手機${g.hold}，架穩，不要拿在手上。</li><li>光從鏡頭那一側照過來，不要背對窗戶。</li><li>畫面裡只留你一個人，衣服顏色跟背景分得開。</li><li>用筆電就把螢幕往後仰或往前壓，調到${k === 'cardio' ? '肩膀不會跑出畫面' : '最低和最高的動作都入鏡'}。</li><li>骨架線變綠就是看得清楚。黃線就照畫面上的字調整。</li></ul>`;
}
