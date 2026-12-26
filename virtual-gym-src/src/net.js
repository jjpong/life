// 傳來的資料檢查，以及備用的「同一台電腦、不同分頁」連線（正式的多人連線在 firenet.js）
import { MOVE } from './moves.js';
import { DRINKS } from './items.js';
import { cleanLook } from './avatar.js';
import { STATIONS, ROOM } from './gym.js';
export const EMOTES = ['加油！', '讚！', '拍手', '嗨', '乾杯！'];   // 前四個可以用鏡頭比，乾杯是坐在休息區才有
export const cleanName = (s) => String(s ?? '').normalize('NFKC').replace(/[\p{C}<>&"'`]/gu, '').trim().slice(0, 10) || '神秘人';
const num = (v, a, b, d = a) => (Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : d);
// 別人傳來的資料一律檢查過才用
export function cleanState(s) {
  if (!s || typeof s !== 'object') return null;
  const act = ['idle', 'pick', 'ready', 'work', 'sit'].includes(s.act) ? s.act : 'idle', sd = ['B', 'L', 'R'].includes(s.sd) ? s.sd : 'B';
  const mv = Object.hasOwn(MOVE, s.mv) ? s.mv : null, sid = Number.isInteger(s.sid) && STATIONS[s.sid] ? s.sid : null;
  const lounge = STATIONS[sid]?.type === 'lounge', hd = Array.isArray(s.hd) && s.hd[0] === 'dk' ? ['dk', Math.round(num(s.hd[1], 0, DRINKS.length - 1)), 'R', 'one'] : Array.isArray(s.hd) && ['db', 'kb'].includes(s.hd[0]) ? [s.hd[0], num(s.hd[1], 1, 500), ['B', 'L', 'R'].includes(s.hd[2]) ? s.hd[2] : 'B', s.hd[3] === 'one' ? 'one' : 'pair'] : null;
  return { n: cleanName(s.n), lk: cleanLook(s.lk), x: num(s.x, -ROOM.x, ROOM.x, 0), z: num(s.z, -ROOM.z, ROOM.z, 0), r: num(s.r, -99, 99, 0), act: act === 'sit' ? (lounge ? act : 'idle') : mv && sid !== null && !lounge ? act : act === 'pick' ? act : 'idle', mv, sid, sd, hd, kg: num(s.kg, 0, 500), tg: Math.round(num(s.tg, 1, 3600)), tp: num(s.tp, 1, 10, 3), t0: num(s.t0, 0, 1e15), ct: num(s.ct, 0, 1e15), au: !!s.au, cm: !!s.cm, cn: Math.round(num(s.cn, 0, 3600)), ph: num(s.ph, 0, 1),
    em: Array.isArray(s.em) && EMOTES[s.em[0]] ? [s.em[0], num(s.em[1], 0, 1e15), /^[a-z0-9]{6}$/.test(s.em[2]) ? s.em[2] : ''] : null };
}
export class LocalNet {
  constructor(room, onState, onLeave) {
    this.id = Math.random().toString(36).slice(2, 10); this.seen = new Map(); this.onLeave = onLeave;
    this.ch = new BroadcastChannel('gym:' + room);
    this.ch.onmessage = ({ data: m }) => {
      if (!m || typeof m.id !== 'string' || m.id === this.id) return;
      if (m.t === 'bye') { this.seen.delete(m.id); onLeave(m.id); return; }
      if (m.t === 'hi') this.resend = true;
      const s = cleanState(m.s); if (!s || (!this.seen.has(m.id) && this.seen.size >= 40)) return;
      this.seen.set(m.id, Date.now()); onState(m.id, s);
    };
    addEventListener('pagehide', this.bye = () => this.ch.postMessage({ t: 'bye', id: this.id }));
    this.first = true; this.at = 0; this.txt = '';
  }
  now() { return Date.now(); }
  tick(s) {                                             // 有變化才送，走路時每秒最多 5 次
    const t = Date.now(), txt = JSON.stringify(s);
    if (this.first || this.resend || (txt !== this.txt && t - this.at > 200) || t - this.at > 5000) { this.ch.postMessage({ t: this.first ? 'hi' : 's', id: this.id, s }); this.first = this.resend = false; this.at = t; this.txt = txt; }
    for (const [id, a] of this.seen) if (t - a > 90000) { this.seen.delete(id); this.onLeave(id); }   // 背景分頁計時會變慢，等久一點
  }
  close() { this.bye(); removeEventListener('pagehide', this.bye); this.ch.close(); }
}
