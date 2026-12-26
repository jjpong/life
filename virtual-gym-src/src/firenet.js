// 多人連線：Firebase 即時資料庫。只存「現在誰在場、在做什麼」，離線就刪
import { initializeApp } from 'firebase/app';
import { initializeAuth, signInAnonymously, connectAuthEmulator, indexedDBLocalPersistence, browserLocalPersistence, inMemoryPersistence } from 'firebase/auth';
import { getDatabase, connectDatabaseEmulator, ref, onValue, onChildAdded, onChildChanged, onChildRemoved, onDisconnect, set, update, remove, serverTimestamp, query, limitToLast } from 'firebase/database';
import { cleanState } from './net.js';
const KEYS = ['x', 'z', 'r', 'act', 'mv', 'sid', 'sd', 'hd', 'kg', 'tg', 'tp', 't0', 'ct', 'au', 'cm', 'cn', 'ph', 'em'];
const SLOW = ['x', 'z', 'r', 'ph', 'cn'].map((k) => KEYS.indexOf(k));   // 一直在變的：人多時送慢一點，總流量才不會暴增
const GONE = 170000;                                     // 這麼久沒消息就當作離開（背景分頁一分鐘才跑一次）
export const roomKey = (r) => encodeURIComponent(r).replace(/[.!~*'()]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
let app, auth, db;
export class FireNet {
  constructor(cfg, room, onState, onLeave, onStatus) {
    this.id = ''; this.off = 0; this.seen = new Map(); this.onState = onState; this.onLeave = onLeave; this.onStatus = onStatus; this.ok = false; this.at = 0; this.txt = this.who = '';
    this.open(cfg, room).catch((e) => { console.warn('連線失敗', e.code || e.message); if (!this.closed) onStatus('fail'); });
    this.slow = setTimeout(() => { if (!this.ok && !this.closed) onStatus('slow'); }, 12000);
  }
  async open(cfg, room) {
    if (!app) { app = initializeApp(cfg); auth = initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence, inMemoryPersistence] }); db = getDatabase(app); if (cfg.emu) { connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true }); connectDatabaseEmulator(db, '127.0.0.1', 9000); } }
    await auth.authStateReady(); const uid = (auth.currentUser || (await signInAnonymously(auth)).user).uid; if (this.closed) return;
    this.id = `${uid}_${Math.random().toString(36).slice(2, 8).padEnd(6, '0')}`; const base = ref(db, 'rooms/' + roomKey(room)); this.me = ref(db, `rooms/${roomKey(room)}/${this.id}`);
    this.subs = [onValue(ref(db, '.info/serverTimeOffset'), (s) => { this.off = s.val() || 0; }),
      onValue(ref(db, '.info/connected'), async (s) => {
        const on = !!s.val(); if (!on) { if (this.ok) { this.ok = false; this.onStatus('off'); } return; }
        try { await onDisconnect(this.me).remove(); if (this.closed) return; this.txt = this.who = ''; this.ok = true; clearTimeout(this.slow); this.onStatus('on'); } catch (e) { console.warn(e.code || e.message); this.onStatus('fail'); }
      })];
    const got = (c) => {
      if (c.key === this.id) return; const v = c.val(), t = Date.now(); let p, a; try { p = JSON.parse(v.p); a = JSON.parse(v.s); } catch { return; }
      const age = t + this.off - v.t; if (!(age < GONE) || !Array.isArray(a)) return; const o = { n: p?.n, lk: p?.lk }; KEYS.forEach((k, i) => { o[k] = a[i]; });
      o.t0 -= this.off; o.ct -= this.off; if (Array.isArray(o.em)) o.em[1] -= this.off;                       // 換回自己電腦的時間
      const s = cleanState(o); if (!s || (!this.seen.has(c.key) && this.seen.size >= 40)) return; this.seen.set(c.key, t - Math.max(0, age)); this.onState(c.key, s);
    }, q = query(base, limitToLast(41)), bad = (e) => { console.warn(e.code || e.message); this.onStatus('fail'); };
    this.subs.push(onChildAdded(q, got, bad), onChildChanged(q, got), onChildRemoved(q, (c) => { if (this.seen.delete(c.key)) this.onLeave(c.key); }));
    addEventListener('pagehide', this.bye = () => { this.ok = false; remove(this.me).catch(() => {}); }); addEventListener('pageshow', this.back = (e) => { if (e.persisted) { this.txt = this.who = ''; this.ok = true; } });
  }
  tick(s) {
    const t = Date.now(); for (const [id, a] of this.seen) if (t - a > GONE) { this.seen.delete(id); this.onLeave(id); }
    if (!this.ok || t - this.at < 350) return;           // 每秒最多約 3 次，沒有變化就不送
    const o = { ...s, t0: s.t0 && Math.round(s.t0 + this.off), ct: s.ct && Math.round(s.ct + this.off), em: s.em && [s.em[0], Math.round(s.em[1] + this.off), s.em[2] || ''] }, txt = JSON.stringify(KEYS.map((k) => { const v = o[k]; return typeof v === 'boolean' ? +v : v ?? null; })), who = JSON.stringify({ n: s.n, lk: s.lk });
    if (txt === this.txt && who === this.who && t - this.at < 40000) return;
    const main = JSON.stringify(JSON.parse(txt).filter((_, i) => !SLOW.includes(i))); if (main === this.main && who === this.who && t - this.at < Math.min(1500, 350 * Math.max(1, this.seen.size / 8))) return; this.main = main; const d = { t: serverTimestamp() }; if (txt !== this.txt) d.s = txt; if (who !== this.who) d.p = who;
    this.at = t; const first = !this.who; this.txt = txt; this.who = who; (first ? set : update)(this.me, d).catch((e) => { console.warn(e.code || e.message); this.txt = this.who = ''; this.at = t + 5000; });
  }
  close() { this.closed = true; clearTimeout(this.slow); this.bye?.(); this.subs?.forEach((f) => f()); if (this.bye) { removeEventListener('pagehide', this.bye); removeEventListener('pageshow', this.back); } }
}
