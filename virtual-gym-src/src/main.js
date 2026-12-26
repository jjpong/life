import * as T from 'three';
import { DRINKS } from './items.js';
import { Pad, canBle } from './pad.js';
import { paceOf } from './steps.js';
import { buildGym, STATIONS, SHELF, FRIDGE, TYPE, SPAWN, route, free, nearestFree, ROOM } from './gym.js';
import { wake, unlock, beep as tone, play, say, quiet } from './sound.js';
import { COACH, FAN, line } from './coach.js';
import { amount, clock, ROUTINES, MOVES, MOVE, SERIES, EQ, plates, parse, loadText, volume, LEAD } from './moves.js';
import { LOOK, cleanLook, randomLook } from './avatar.js';
import { Actor } from './actor.js';
import { LocalNet, EMOTES, cleanName } from './net.js';
import { FireNet } from './firenet.js';
import { FIREBASE } from './config.js';
import { Cam } from './cam.js';
import { Gesture, HOWTO } from './gesture.js';
import { placeText, placeHelp } from './place.js';

const $ = (s, r = document) => r.querySelector(s), esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('gym.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('gym.' + k, JSON.stringify(v)); } catch { /* 無痕模式存不了就算了 */ } } };
const me = store.get('me', null) || { name: '', look: { ...randomLook(), build: 1 } }; me.look = cleanLook(me.look);
const opt = { q: 'auto', guide: true, sound: true, npc: true, voice: true, coach: '', phones: false, cam: false, gest: false, by: 'move', place: true, trk: 'time', run: 'spot', wait: 5, tempo: 3, rest: 90, ...store.get('opt', {}) };
let log = store.get('log', []); if (!Array.isArray(log)) log = [];
const day = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const today = () => log.filter((r) => day(r.ts) === day(Date.now()) && MOVE[r.mv]);
const isT = (m) => m?.load === 'time';
const real = (id) => log.filter((r) => r.mv === id && r.type === 'real' && r.reps > 0);
const lastText = (id) => { const l = real(id), p = l.filter((r) => day(r.ts) !== day(Date.now())), t = p.length ? p.filter((r) => day(r.ts) === day(p.at(-1).ts)) : []; if (!t.length) return ''; if (isT(MOVE[id])) { const d = new Date(t[0].ts); return `上次 ${d.getMonth() + 1}/${d.getDate()}：${t.map((r) => amount(MOVE[id], r.reps)).join('、')}`; } const m = MOVE[id], kg = [...new Set(t.map((r) => r.kg))], d = new Date(t[0].ts); return `上次 ${d.getMonth() + 1}/${d.getDate()}：${m.load === 'body' ? '' : (kg.length > 1 ? `${Math.min(...kg)}～${Math.max(...kg)}` : kg[0]) + ' 公斤，'}${t.map((r) => r.reps).join('、')} 下`; };
function best(id, kg, reps) {                            // 比以前都重，或同重量做更多下
  const l = real(id), m = MOVE[id]; if (!l.length || !reps) return ''; if (isT(m)) return reps > Math.max(...l.map((r) => r.reps)) + 5 ? `${amount(m, reps)}，跑最久的一次！` : ''; if (m.load === 'assist') return kg < Math.min(...l.map((r) => r.kg)) ? `輔助降到 ${kg} 公斤，新紀錄！` : '';
  if (m.load !== 'body' && kg > Math.max(...l.map((r) => r.kg))) return `${kg} 公斤，重量新紀錄！`; const s = l.filter((r) => r.kg === kg); return s.length && reps > Math.max(...s.map((r) => r.reps)) ? `一組 ${reps} 下，次數新紀錄！` : '';
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const rnd = (a) => a[Math.floor(Math.random() * a.length)];

// ───── 場景 ─────
const canvas = $('#c');
let renderer;
const NODRAW = location.hash === '#nodraw';   // 測試用：沒有 3D 的瀏覽器也能檢查連線
try { renderer = NODRAW ? { shadowMap: {}, domElement: canvas, setPixelRatio() {}, getPixelRatio: () => 1, setSize() {}, getSize: (v) => v.set(innerWidth, innerHeight), render() {} } : new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); }
catch { $('#nogl').hidden = false; throw new Error('no webgl'); }
renderer.shadowMap.type = T.PCFShadowMap;
const scene = new T.Scene(); scene.background = new T.Color('#cfe0e3');
const cam = new T.PerspectiveCamera(48, 1, 0.1, 80);
scene.add(new T.HemisphereLight('#fbfdff', '#a9aaa2', 2.35));
const sun = new T.DirectionalLight('#fff1dc', 2.2); sun.position.set(5, 9, 6); sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 1, far: 26 }); sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.02; scene.add(sun, sun.target);
const idleBars = buildGym(scene);
const ring = new T.Mesh(new T.RingGeometry(0.2, 0.27, 28).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#c93427', transparent: true })); ring.visible = false; scene.add(ring);
let low = false;
function quality() {
  low = opt.q === 'low' || (opt.q === 'auto' && opt.slow); renderer.shadowMap.enabled = !low; sun.castShadow = !low; for (const a of actors.values()) a.av.parts.shadow.visible = low || !a.av.cast;   // 路人用簡單的圓影子，省一半繪圖
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, low ? 0.85 : 1.75)); scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; }); size();
}
const cv = { yaw: 0.45, pitch: 0.12, dist: 3.4, h: 1.0, ty: 1, tx: 0, tz: 0, ox: 0, oy: 0, touched: 0 };
let goal = { yaw: 0.45, pitch: 0.12, dist: 3.4, h: 0.95 };
function size() { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }

// ───── 人物 ─────
const actors = new Map();                               // id → Actor
const blank = (n, lk, x, z) => ({ n, lk, x, z, r: 0, act: 'idle', mv: null, sid: null, sd: 'B', hd: null, kg: 0, tg: 10, tp: 3, t0: 0, ct: 0, au: false, cm: false, cn: 0, ph: 0, em: null });
const add = (id, s, o = {}) => { const a = Object.assign(new Actor(s, Date.now(), !!(o.self || o.coach)), { id, ...o }); a.av.parts.shadow.visible = low || !a.av.cast; actors.set(id, a); scene.add(a.g); const l = document.createElement('div'); l.className = 'tag' + (o.coach ? ' coach' : o.npc ? ' npc' : '') + (o.self ? ' self' : ''); l.innerHTML = '<i></i><b></b><span></span>'; $('#tags').append(l); a.tag = l; return a; };
const drop = (id) => { const a = actors.get(id); if (!a) return; a.job = -1; scene.remove(a.g); a.av.dispose(); a.tag.remove(); actors.delete(id); head(); };
const self = add('me', blank(cleanName(me.name || '我'), me.look, SPAWN[0], SPAWN[1]), { self: true }); self.tag.hidden = true;
let room = '大廳', link = '', net = null, mode = 'enter', plan = null, setNo = 1, res = null, startAt = 0, restAt = 0;

const taken = (sid, a) => { for (const o of actors.values()) if (o !== a && o.s.sid === sid) return o; return null; };
function leave(a) {                                      // 離開器材，回到走道
  const s = a.s, st = STATIONS[s.sid]; if (st && s.act !== 'idle') { [a.x, a.z] = nearestFree(...st.ap); a.r = st.ry; }
  s.act = 'idle'; s.sid = null; s.mv = null; a.path = []; a.cb = null;
}
const walk = (a, to) => new Promise((ok) => a.walk(route([a.x, a.z], to), ok));
const same = (h, n) => h && n && h.every((v, i) => v === n[i]);
async function shelf(a, eq, hd, job) { const k = SHELF[eq]; await walk(a, [k.ap[0] + (Math.random() - 0.5) * 2, k.ap[1]]); if (a.job !== job) return; a.r = 0; a.s.act = 'pick'; await wait(550); if (a.job !== job) return; a.s.hd = hd; await wait(250); if (a.job === job) a.s.act = 'idle'; }
// 自己走去拿器材、走到位子、就位
// 去休息區：先把器材放回架上，拿飲料，再找位子坐。sid 是想坐的位子，drink 是 -1 就不拿
async function relax(a, drink, sid = null, sit = true) {
  const job = a.job = (a.job || 0) + 1, ok = () => a.job === job; leave(a);
  if (a.s.hd && a.s.hd[0] !== 'dk') { await shelf(a, a.s.hd[0], null, job); if (!ok()) return false; }
  if (drink < 0) a.s.hd = null;
  else if (a.s.hd?.[1] !== drink) { await walk(a, FRIDGE.ap); if (!ok()) return false; a.r = -Math.PI / 2; a.s.act = 'pick'; await wait(550); if (!ok()) return false; a.s.hd = ['dk', drink, 'R', 'one']; await wait(300); if (!ok()) return false; a.s.act = 'idle'; }
  if (!sit) return true;
  for (let i = 0; i < 6; i++) {
    const list = STATIONS.filter((s) => s.type === 'lounge' && !taken(s.i, a)), st = list.find((s) => s.i === sid) || rnd(list); if (!st) return null;
    a.s.sid = st.i; a.s.ct = Date.now(); await walk(a, st.ap); if (!ok()) return false;
    const o = taken(st.i, a); if (o && !(o.npc && a.self) && (o.s.ct < a.s.ct || (o.s.ct === a.s.ct && o.id < (net?.id || '')))) { a.s.sid = null; continue; }
    a.s.act = 'sit'; return true;
  }
  return null;
}
async function travel(a, p) {
  if (a.s.hd?.[0] === 'dk') a.s.hd = null;               // 要練了，飲料先收起來
  const job = a.job = (a.job || 0) + 1, m = MOVE[p.mv], need = m.load === 'pair' || m.load === 'one' ? [m.eq, p.kg, m.load === 'one' ? 'B' : p.sd, m.load] : null;
  if (a.s.hd && need && a.s.hd[0] === need[0] && a.s.hd[1] === need[1] && a.s.hd[3] === need[3]) a.s.hd = need;   // 同一顆換手拿就好
  const st0 = STATIONS[a.s.sid]; if (st0 && st0.type === m.station && a.s.act !== 'idle' && (!need || same(a.s.hd, need))) { Object.assign(a.s, { mv: p.mv, kg: p.kg, sd: p.sd, act: 'ready' }); return true; }
  leave(a);
  if (a.s.hd && !same(a.s.hd, need)) { const eq = a.s.hd[0]; await shelf(a, eq, need && need[0] === eq ? need : null, job); if (a.job !== job) return false; }
  if (need && !a.s.hd) { await shelf(a, m.eq, need, job); if (a.job !== job) return false; }
  for (;;) {
    const list = STATIONS.filter((s) => s.type === m.station && !taken(s.i, a)).sort((u, v) => Math.hypot(u.ap[0] - a.x, u.ap[1] - a.z) - Math.hypot(v.ap[0] - a.x, v.ap[1] - a.z));
    const st = list.find((s) => s.i === p.sid) || list[0];
    if (!st) { if (a.npc) return false; toast(`${TYPE[m.station]}都有人在用，等一下就位`); await wait(2500); if (a.job !== job) return false; continue; }
    a.s.sid = st.i; a.s.ct = Date.now(); await walk(a, st.ap); if (a.job !== job) return false;
    const o = taken(st.i, a); if (o && !(o.npc && a.self) && (o.s.ct < a.s.ct || (o.s.ct === a.s.ct && o.id < (net?.id || '')))) { a.s.sid = null; continue; }
    Object.assign(a.s, { mv: p.mv, kg: p.kg, sd: m.load === 'pair' ? p.sd : 'B', act: 'ready' }); return true;
  }
}
const begin = (a, p, delay = 0) => Object.assign(a.s, { act: 'work', tg: p.reps, tp: p.tempo || 3, t0: Date.now() + delay, au: !!p.auto, cm: !!p.cam, cn: 0, ph: 0 });
const randomPlan = () => { const m = rnd(MOVES); if (isT(m)) return { mv: m.id, kg: Math.round(8 + Math.random() * 10) / 2, sd: 'B', reps: 45 + Math.floor(Math.random() * 60), sets: 1, tempo: 1 }; const kg = m.load === 'body' ? 0 : Math.max(2, m.kg + Math.round((Math.random() - 0.4) * 3) * (m.eq === 'bb' ? 5 : 2)); return { mv: m.id, kg, sd: 'B', reps: 6 + Math.floor(Math.random() * 7), sets: 2, tempo: 2.6 + Math.random() }; };
async function autoTrain(a, make, onSet, once) {         // 自動運動：陪練和「讓角色自己練」共用
  const life = a.life = (a.life || 0) + 1, on = () => a.life === life && actors.get(a.id) === a;
  while (on()) {
    const p = make(); if (!await travel(a, p)) { if (!on()) return; await wait(1500); if (once) return; continue; }
    for (let i = 1; i <= p.sets && on(); i++) {
      await wait(1200); if (!on()) return; begin(a, p); a.s.au = true; await wait((p.reps * p.tempo + LEAD) * 1000 + 300); if (!on()) return;
      a.s.act = 'ready'; onSet?.(p, i); if (i < p.sets) await wait(a.npc ? 7000 : 6000);
    }
    if (!on()) return; if (once) { a.s.au = false; return 'done'; } leave(a); await wait(800);
    if (a.npc && on() && Math.random() < 0.35) { if (await relax(a, Math.floor(Math.random() * DRINKS.length))) await wait(18000 + Math.random() * 14000); if (!on()) return; leave(a); a.s.hd = null; }
  }
}
const NPC = ['阿岩', '小沐', '大方', '晴晴'];
function npcs() {
  const want = opt.npc && mode !== 'enter' && room !== '大廳' ? Math.max(0, 4 - [...actors.values()].filter((a) => !a.npc && !a.self).length - (actors.has('coach') ? 1 : 0)) : 0;
  NPC.forEach((n, i) => { const id = 'npc' + i, a = actors.get(id); if (i < want && !a) { const b = add(id, blank(n, randomLook(), SPAWN[0] + 1 + i * 1.3, SPAWN[1] - (i % 2)), { npc: true }); setTimeout(() => autoTrain(b, randomPlan), i * 1500); } if (i >= want && a) drop(id); });
}

// ───── 自己的訓練流程 ─────
let restBeep = false, restSaid = false;
// ───── 教練與打氣 ─────
const bubble = (a, t) => { a.say = { t, u: Date.now() + Math.max(2400, t.length * 280) }; };
const voiceOf = (c) => ({ pitch: c.pitch, rate: c.rate });
function coachSay(kind, { pri = 2, pre = '', post = '' } = {}) {   // 回傳有沒有教練在
  const c = actors.get('coach'), k = COACH[opt.coach]; if (!c || !k) return false; const t = line(opt.coach, kind); bubble(c, t);
  if (c.s.act !== 'work' && !c.path.length) c.s.em = [['done', 'pr', 'end', 'rep'].includes(kind) ? 2 : ['last', 'half', 'go'].includes(kind) ? 0 : 3, Date.now()];
  const talk = () => opt.voice && say(pre + t + post, { ...voiceOf(k), pri }); if (opt.coach === 'strict' && ['go', 'back', 'hi'].includes(kind) && opt.sound) { play('whistle', 0.35); setTimeout(talk, 480); } else talk(); return true;
}
function hire(style) {
  const k = COACH[style]; if (!k) return; opt.coach = style; store.set('opt', opt); const c = actors.get('coach');
  if (c) { c.s.n = k.name; c.s.lk = k.look; c.av.setLook(k.look); } else { const [x, z] = nearestFree(self.x + 1.3, self.z - 0.4); add('coach', blank(k.name, k.look, x, z), { npc: true, coach: true }); }
  npcs(); setTimeout(() => coachSay('hi'), 500);
}
function fire() { if (actors.has('coach')) { coachSay('bye'); drop('coach'); } opt.coach = ''; store.set('opt', opt); npcs(); }
const BESIDE = { floor: [-1.1, -0.6], rack: [-0.6, 1.4], bench: [-1.25, 0.2], platform: [-1.25, -0.75], bar: [-1.1, 0.75], flat: [-1.1, 0.1], seat: [-1.05, -0.3], tread: [-0.85, 1.6] };
let thinkAt = 0;
function coachThink(now) {                               // 站在旁邊看；自由區的動作就跟著一起做
  const c = actors.get('coach'); if (!c) return; const s = self.s, st = STATIONS[s.sid], on = st && (s.act === 'ready' || s.act === 'work'), there = c.want && Math.hypot(c.want[0] - c.x, c.want[1] - c.z) < 0.3 && !c.path.length;
  if (on && st.type === 'floor' && s.act === 'work' && !s.au && there && !self.pr?.done) { c.spot = { x: c.x, z: c.z, ry: st.ry, type: 'floor', rack: null }; Object.assign(c.s, { act: 'work', mv: s.mv, kg: s.kg, sd: s.sd, tg: s.tg, tp: s.tp, t0: s.t0, cm: s.cm, cn: s.cn, hd: s.hd }); c.ph2 = self.ph2; return; }
  if (c.spot) { c.spot = null; Object.assign(c.s, { act: 'idle', mv: null, hd: null }); }
  if (now - thinkAt > 400) {
    thinkAt = now; let to = null;
    if (on) { const [dx, dz] = BESIDE[st.type], a = Math.cos(st.ry), b = Math.sin(st.ry); to = nearestFree(st.x + dx * a + dz * b, st.z - dx * b + dz * a); }
    else if ((mode === 'free' || mode === 'sit') && Math.hypot(self.x - c.x, self.z - c.z) > 2.6) { const b = self.r + 2.5; to = nearestFree(self.x + Math.sin(b) * 1.4, self.z + Math.cos(b) * 1.4); }
    if (to && (!c.want || Math.hypot(to[0] - c.want[0], to[1] - c.want[1]) > 0.4)) { c.want = to; c.walk(route([c.x, c.z], to), () => {}); }
  }
  if (!c.path.length) c.r = Math.atan2(self.g.position.x - c.x, self.g.position.z - c.z);
}
const coachRep = (n, all) => (n >= all ? '' : all > 4 && n === all - 2 ? 'last' : all >= 6 && n === Math.ceil(all / 2) ? 'half' : n > 1 && Math.random() < 0.38 ? 'rep' : '');
function countOut(n, all) { const k = coachRep(n, all), c = COACH[opt.coach]; if (k && coachSay(k, { pri: 3, pre: n + '，' })) return; if (opt.voice) say(n >= all ? `${n}，完成` : n, { pri: 3, ...(c ? voiceOf(c) : { rate: 1.25 }) }); }
function fans(kind) {                                    // 自己開的房間裡，路人會幫你打氣
  const l = [...actors.values()].filter((a) => a.npc && !a.coach).sort(() => Math.random() - 0.5); if (!l.length) return;
  setTimeout(() => {
    if (opt.sound && !opt.phones) play('clap', kind === 'done' ? 0.16 : 0.4); (kind === 'done' ? l.slice(0, 1) : l).forEach((a) => { a.s.em = [2, Date.now()]; });
    const a = l[0], t = rnd(FAN[kind]), i = +a.id.slice(3); bubble(a, t); const talk = () => say(t, { pri: 1, pitch: [0.85, 1.25, 0.75, 1.35][i] || 1, rate: 1.15, vol: 0.8, voice: i }); if (opt.voice && !opt.phones && !talk()) setTimeout(talk, 1800);
  }, actors.has('coach') ? 2600 : 900);
}
const DROP = { db: 'bells', kb: 'bell', bb: 'plate' };
function clatter(a, now) {                               // 器材落地的聲音：自己的大聲，別人的看距離
  const s = a.s, m = MOVE[s.mv], w = s.act === 'work' && now >= s.t0 && !a.pr.done, n = a.pr.n, was = a.wm; let k = '';
  if (w) { if (was === m && m.series === 'dead' && m.id !== 'bb_rdl' && n > a.wn) k = Math.random() < 0.1 && m.eq === 'bb' ? 'crash' : DROP[m.eq]; a.wm = m; a.wn = n; } else if (was) { k = was.eq === 'bb' && was.series === 'dead' && Math.random() < 0.5 ? 'crash' : DROP[was.eq] || ''; a.wm = null; }
  if (!k || a.coach || !opt.sound || (opt.phones && !a.self)) return; const v = w ? 0.45 : 1; if (a.self) play(k, 0.5 * v); else play(k, 0.36 * v * Math.max(0, 1 - Math.hypot(a.x - self.x, a.z - self.z) / 15) ** 2, true);
}
const setMode = (m) => { mode = m; camSync(); tryCam(); view(m === 'free' ? null : m); head(); };
function stopSelf() { self.job = (self.job || 0) + 1; self.life = (self.life || 0) + 1; self.s.au = false; leave(self); plan = null; setMode('free'); }
const queue = ([p, ...q], rn) => go({ ...p, q, rn });
async function go(p) {
  self.life = (self.life || 0) + 1; plan = p; setNo = 1; self.drive = 0; setMode('go'); camSync(true); follow();
  if (p.auto) { const r = await autoTrain(self, () => p, (q, i) => record(q, i, q.reps, q.kg, 'auto'), true); if (r === 'done' && plan === p) { toast('角色練完了'); stopSelf(); } return; }
  if (await travel(self, p) && plan === p) setMode('ready');
}
// 攝影機計次
const camera_ = new Cam((s, t) => { if (s === 'error') toast(t); if (s === 'on') { tryCam(); if (mode === 'free') toast('鏡頭開好了，比個動作試試看'); } mini(); if (mode === 'ready' && cur === 'ready') view('ready'); });
const useCam = (m) => (isT(m) ? opt.trk === 'cam' : opt.cam), setKg = () => opt.trk === 'time' || (opt.trk === 'cam' && opt.run === 'pad');   // 跑步機：時速是自己填的，還是量出來的
const pad = new Pad((s, t) => { if (s === 'error') toast(t); if (s === 'on') toast(`連上 ${pad.name} 了`); if (mode === 'ready' && cur === 'ready') view('ready'); });
const camOn = () => camera_.state === 'on';
function camSync(retry) {                                // 需要時才開鏡頭：訓練計次，或平常比動作
  const need = mode !== 'enter' && ((plan && !plan.auto && !plan.roam && useCam(MOVE[plan.mv]) && mode !== 'free') || (opt.gest && mode !== 'roam'));
  if (!need) camera_.stop(); else if (camera_.state === 'off' || (retry && camera_.state === 'error')) camera_.start(); mini();
}
const mini = () => { const e = $('#mini'), on = camOn() || camera_.state === 'load', s = $('#sheet .slot'); e.hidden = !on || !!s; if (on && !s && camera_.box.parentNode !== e) { e.append(camera_.box); if (camera_.st) camera_.video.play().catch(() => {}); } };
const gesture = new Gesture(), emoText = () => { $('#gest').checked = opt.gest; for (const b of document.querySelectorAll('#emo [data-a=emote]')) b.innerHTML = EMOTES[b.dataset.v] + (opt.gest ? `<small>${HOWTO[b.dataset.v]}</small>` : ''); };
camera_.onPose = (p, t) => {                             // 自由走動、就位還沒開始、組間休息時才認；回傳小畫面上的提示
  if (!opt.gest || !['free', 'ready', 'rest', 'sit'].includes(mode)) return void gesture.reset(); const g = gesture.push(p, t); if (g !== null) { emote(g); toast(`看到你比：${EMOTES[g]}`); beep(990, 0.12); gotG = { t: Date.now(), m: `收到：${EMOTES[g]}` }; }
  return Date.now() - gotG.t < 1800 ? gotG.m : gesture.msg || '可以比動作了';
};
let gotG = { t: 0, m: '' };
let zoomed = null, zoomT = 0;
function emote(i) { self.s.em = [i, Date.now()]; if (mode !== 'free' || self.path.length || self.drive || self.s.act !== 'idle') return; self.r = cv.yaw;   // 轉過來面對畫面，鏡頭靠近一點看
  const back = zoomed || goal; zoomed = back; const near = goal = { ...goal, pitch: 0.14, dist: innerWidth > innerHeight ? 3.6 : 4.8, h: 1.15 }; clearTimeout(zoomT); zoomT = setTimeout(() => { if (goal === near) goal = { ...back, yaw: goal.yaw }; zoomed = null; }, 3200); }
const tryCam = () => { if (mode === 'ready' && useCam(MOVE[plan.mv]) && camOn()) camera_.count(MOVE[plan.mv], self.s.sd, plan.reps); };   // 還沒開始就先檢查看不看得清楚，方便調整鏡頭
const lead = () => (opt.cam && plan.mv === 'bw_push' ? Math.max(10, opt.wait) : opt.wait);                    // 伏地挺身要時間從鏡頭前走回去趴好
const speak = (n) => opt.voice && say(n, { pri: 3, rate: 1.2 });
camera_.onRep = (n) => { if (mode !== 'work' || !plan.cam) return; self.s.cn = n; beep(n === plan.reps ? 990 : 720, n === plan.reps ? 0.4 : 0.1); if (actors.has('coach')) countOut(n, plan.reps); else speak(plan.reps > 4 && n === plan.reps - 2 ? `${n}，再兩下` : n === plan.reps ? `${n}，完成` : n); };
// 跑步機：看鏡頭的步伐或跑步機的藍牙。人停就暫停計時，再跑就接著算
function runTick(now) {
  const dt = Math.min(1, (now - (plan.tl || now)) / 1000), s = self.s; plan.tl = now; if (now < s.t0) { if (plan.trk === 'ble') plan.p0 = [pad.sec, pad.km, pad.steps]; return; } let v = 0, spm = 0;
  if (plan.trk === 'cam') {
    const c = camera_.counter;
    if (!camOn() || !c) { plan.trk = ''; heard = Math.floor(plan.sec); self.cn2 = undefined; Object.assign(s, { cm: false, tp: 1, kg: plan.kg, t0: now - LEAD * 1000 - plan.sec * 1000 }); toast('鏡頭停了，改用時間計算'); view('work'); return; }
    c.live = true; if (c.cadence) { plan.lm = now; plan.spm = c.cadence; plan.lk = plan.lk || now; } else plan.lk = 0; camera_.pace(plan.lk && now - plan.lk > 8000 ? 90 : 58);
    if (now - (plan.lm || 0) < 1800) { spm = plan.spm; v = opt.run === 'pad' ? plan.kg : paceOf(spm); plan.sec += dt; plan.km += v * dt / 3600; plan.st += spm / 60 * dt; }
    plan.say = v ? '' : c.warn || (plan.sec > 1 ? '停下來了，計時先暫停' : '開始跑，我就開始計時');
  } else {
    v = pad.speed; spm = pad.spm; plan.sec = pad.sec - plan.p0[0]; plan.km = pad.km - plan.p0[1]; plan.st = pad.steps - plan.p0[2];
    plan.say = v ? '' : pad.state !== 'on' ? pad.text || '跑步機斷線了' : plan.sec > 1 ? '跑步機停了，計時先暫停' : '啟動跑步機，我就開始計時';
  }
  if (!!v !== !!plan.go) { plan.go = !!v; stallAt = now; beep(v ? 880 : 440, 0.12); }
  self.cn2 = Math.floor(plan.sec); s.cn = Math.floor(plan.sec / 5) * 5; plan.v = v;   // 別人看到的五秒更新一次就好，省流量
  if (!v !== !s.kg || (v && now - (plan.kt || 0) > 2000 && (Math.abs(v - s.kg) >= 0.3 || Math.abs(spm / 100 + 1 - s.tp) >= 0.1))) { plan.kt = now; s.kg = Math.round(v * 10) / 10; s.tp = 1 + Math.round(spm / 10) / 10; }
  if (plan.sec >= plan.reps) finish(); else if (!v && now - stallAt > 14000) { stallAt = now + 20000; coachSay('stall'); }
}
function camTick(now) {
  if (mode === 'work' && plan.trk) return runTick(now);
  if (mode !== 'work' || !plan.cam) return; const c = camera_.counter;
  if (!camOn()) { plan.cam = false; Object.assign(self.s, { cm: false, t0: now - LEAD * 1000 - self.s.cn * self.s.tp * 1000 }); toast('攝影機停了，改成角色自己數'); view('work'); return; }
  if (now < self.s.t0 || !c) return; if (!c.live) { c.live = true; c.n = 0; }   // 倒數時先量身高手長，不算次數
  self.ph2 = c.ph; self.s.ph = c.ph > 0.62 ? 1 : c.ph < 0.38 ? 0 : self.s.ph;   // 自己照鏡頭動；傳給別人的只有兩端，省流量
  if (c.n >= plan.reps && c.t - Math.max(c.move, c.at) > 3500) finish();                // 做滿又停下來，自動收尾
}
function cheer(id) {
  if (id === 'coach') { emote(0); base(); return void setTimeout(() => coachSay('hi'), 900); }                                     // 指定幫誰加油，對方會收到
  const a = actors.get(id); if (!a) return; emote(0); self.s.em[2] = a.npc ? '' : id.slice(-6); toast(`你幫${a.s.n}加油`); if (cur === 'people') base(); if (a.npc) setTimeout(() => { a.s.em = [1, Date.now()]; }, 1300);
}
let cheered = 0;
function gotCheer(s) { const e = s.em, n = Date.now(); if (!e || !e[2] || e[2] !== net?.id?.slice(-6) || n - e[1] > 8000 || Math.abs(e[1] - cheered) < 1500) return; cheered = e[1]; toast(`${s.n} 幫你加油！`); beep(1040, 0.25); speak(`${s.n}幫你加油`); }
// 走去休息區坐下。plan 標成 auto，鏡頭就不會為了計次打開
async function rest2(sit) {
  const d = form.dk, sid = form.seat; self.life = (self.life || 0) + 1; self.drive = 0; plan = { sit: true, auto: true }; const mine = plan; if (!sit) plan.only = true; setMode('go'); follow();
  const r = await relax(self, d, sid, sit); if (plan !== mine || r === false) return;
  if (!sit) { plan = null; setMode('free'); return toast(`拿了${DRINKS[d]}`); }
  if (r === null) { stopSelf(); return toast('休息區坐滿了，等一下再來'); }
  sitAt = Date.now(); setMode('sit'); follow(true);
}
let sitAt = 0;
function toastCup() {                                    // 乾杯：旁邊坐著的電腦夥伴會回你
  emote(4); if (opt.sound) { beep(1560, 0.18); setTimeout(() => beep(2080, 0.22), 70); }
  for (const a of actors.values()) if (a.npc && a.s.act === 'sit') setTimeout(() => { if (a.s.act === 'sit') a.s.em = [4, Date.now()]; }, 500 + Math.random() * 600);
}
function roam() { plan = { roam: true }; setMode('roam'); follow(); autoTrain(self, () => ({ ...randomPlan(), auto: true }), (q, i) => record(q, i, q.reps, q.kg, 'auto')); }
function start() { audio(); const T = isT(MOVE[plan.mv]); if (T && opt.trk === 'ble' && pad.state !== 'on') return toast('先連接跑步機，或改用鏡頭、計時'); if (T && opt.trk === 'cam' && !camOn()) toast('鏡頭還沒開，這次先用時間計算'); plan.trk = T && (opt.trk === 'ble' || (opt.trk === 'cam' && camOn())) ? opt.trk : ''; self.cn2 = undefined; Object.assign(plan, { km: 0, sec: 0, st: 0, v: 0, tl: 0, lm: 0, lk: 0, kt: 0, go: false, say: '', p0: [pad.sec, pad.km, pad.steps] }); heard = 0; stallAt = Date.now() + opt.wait * 1000; plan.cam = opt.cam && camOn() && !T; coachSay('go'); if (plan.cam || plan.trk === 'cam') camera_.count(MOVE[plan.mv], self.s.sd, plan.reps); begin(self, { ...plan, tempo: T ? 1 : opt.tempo }, lead() * 1000); self.s.kg = plan.kg; if (plan.trk) { self.s.cm = true; self.s.kg = 0; } startAt = self.s.t0; beat = ''; setMode('work'); follow(true); lock(true); }
let heard = 0, stallAt = 0;
function coachTick(now) {                                // 訓練中：數拍子、過半和最後兩下喊話、停太久關心一下
  if (mode !== 'work' || now < self.s.t0) return; const pr = self.pr || {}, n = pr.n || 0;
  if (isT(MOVE[plan.mv])) {
    if (n > heard) { if (!plan.trk) plan.km += plan.kg * (n - heard) / 3600; heard = n; if (n % 60 === 0 && n < plan.reps) { if (!coachSay('run', { pre: `${n / 60} 分鐘，` }) && n % 300 === 0) speak(`${n / 60} 分鐘`); } else if (n % 60 === 30) coachSay('run'); }
    if (pr.done) finish(); return;
  }
  if (n !== heard) { heard = n; stallAt = now; if (!plan.cam && n > 0 && actors.has('coach')) countOut(n, plan.reps); }
  if (plan.cam && n < plan.reps && now - stallAt > 14000) { stallAt = now + 12000; coachSay('stall'); }
}
function finish() {
  const pr = self.progress(Date.now()); lock(false); camera_.count(null); self.s.act = 'ready';
  res = { reps: plan.cam ? pr.n : pr.done || pr.n === 0 ? plan.reps : pr.n, cam: plan.cam, kg: plan.kg, sec: Math.max(0, Math.round((Date.now() - startAt) / 1000)), goal: plan.reps }; if (isT(MOVE[plan.mv])) res.reps = pr.n; if (plan.trk) { res.kg = Math.round((plan.sec > 5 ? plan.km / plan.sec * 3600 : plan.kg) * 10) / 10; res.st = Math.round(plan.st); res.est = plan.trk === 'cam' && opt.run === 'spot'; res.trk = plan.trk; self.s.kg = plan.kg; self.s.tp = 1; } res.n0 = res.reps; setMode('result');
}
function record(p, set, reps, kg, type, sec = 0, st = 0) { log.push({ ...(st ? { st } : {}), ts: Date.now(), mv: p.mv, kg, sd: MOVE[p.mv].load === 'pair' ? p.sd : 'B', reps, set, type, sec }); log = log.slice(-1500); store.set('log', log); head(); }
function saveSet(ok) {
  if (ok) { const pr = best(plan.mv, res.kg, res.reps); record(plan, setNo, res.reps, res.kg, 'real', res.sec, res.st); if (!res.trk && res.kg !== plan.kg) { plan.kg = res.kg; self.s.kg = res.kg; if (self.s.hd) self.s.hd = [self.s.hd[0], res.kg, self.s.hd[2], self.s.hd[3]]; } setNo++; restAt = Date.now(); restBeep = restSaid = false; setMode('rest'); const endAll = plan.q && !plan.q.length && setNo > plan.sets; coachSay(endAll ? 'end' : pr ? 'pr' : res.reps < res.goal ? 'less' : 'done'); if (res.reps >= res.goal * 0.6) fans(endAll ? 'end' : pr ? 'pr' : 'done'); if (pr) { toast(pr); beep(990, 0.4); setTimeout(() => { if (mode === 'rest') emote(0); }, 900); } } else setMode('ready');
}
let wl = null; const lock = async (on) => { try { if (on) wl = await navigator.wakeLock?.request('screen'); else { await wl?.release(); wl = null; } } catch { /* 不支援就算了 */ } };
let beat = ''; const audio = () => { wake(); unlock(); }, beep = (f, d) => opt.sound && tone(f, d);

// ───── 介面 ─────
let form = { series: 'squat', mv: 'bw_squat', kg: 5, rt: 0, rk: {}, min: 10, co: 'warm', after: '', dk: 0, seat: null, reps: 10, sets: 3, sd: 'B', auto: false, sid: null, only: null }, cur = null, toastT = 0;
const toast = (t) => { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('on'), 2600); };
const col = (id) => SERIES.find((s) => s.id === id).color;
const step = (k, v, s, unit, label) => `<div class="step"><span>${label}</span><button data-a="dec" data-k="${k}" data-s="${s}" aria-label="${label}減少">−</button><input id="f-${k}" data-k="${k}" inputmode="decimal" value="${v}" aria-label="${label}"><em>${unit}</em><button data-a="inc" data-k="${k}" data-s="${s}" aria-label="${label}增加">+</button></div>`;
const seg = (k, list, v) => `<div class="seg" role="group">${list.map(([a, t]) => `<button data-a="set" data-k="${k}" data-v="${a}" aria-pressed="${a === v}">${t}</button>`).join('')}</div>`;
const kgUnit = (m) => (isT(m) ? '公里／時' : '公斤');
const kgStep = (m) => (isT(m) ? 0.5 : m.eq === 'bb' ? 2.5 : m.eq === 'kb' ? 2 : m.load === 'pair' ? 1 : 2.5);
const kgLabel = (m) => (isT(m) ? '速度' : m.eq === 'bb' ? '總重（含槓）' : m.load === 'add' ? '另外加重' : m.load === 'assist' ? '輔助重量' : m.load === 'one' ? '重量' : '單手重量');
const swatch = (k) => `<div class="sw">${LOOK[k].map((c, i) => `<button data-a="look" data-k="${k}" data-v="${i}" aria-pressed="${me.look[k] === i}" aria-label="第 ${i + 1} 色" style="--c:${c}"></button>`).join('')}</div>`;
const chips = (k) => `<div class="chips">${LOOK[k].map((c, i) => `<button data-a="look" data-k="${k}" data-v="${i}" aria-pressed="${me.look[k] === i}">${c}</button>`).join('')}</div>`;
const lookForm = () => `
  <div class="row"><h3>性別</h3>${chips('body')}</div><div class="row"><h3>體格</h3>${chips('build')}</div>
  <div class="row"><h3>膚色</h3>${swatch('skin')}</div>
  <div class="row"><h3>髮型</h3>${chips('hair')}</div><div class="row"><h3>髮色</h3>${swatch('hairColor')}</div>
  <div class="row"><h3>上衣</h3>${chips('top')}${swatch('topColor')}</div>
  <div class="row"><h3>褲子</h3>${chips('bottom')}${swatch('bottomColor')}</div><div class="row"><h3>鞋子</h3>${swatch('shoeColor')}</div>`;

const padText = () => (pad.at ? `時速 ${pad.speed.toFixed(1)} 公里${pad.up === null ? '' : `・坡度 ${pad.up}`}` : '等跑步機送資料，先讓它動起來');
const padInfo = () => (pad.report ? `<details class="rep"><summary>檢查資料</summary><pre>${esc(pad.report)}</pre><button data-a="padcopy">複製檢查資料</button></details>` : '');
const runReady = (m) => {
  const s = camera_.state, b = pad.state; return `<div class="camrow run">${seg('trk', [['time', '計時'], ['cam', '鏡頭'], ['ble', '跑步機藍牙']], opt.trk)}${opt.trk === 'time' ? '<p class="note">照設定的時速和時間跑，不管你有沒有在動。</p>' : opt.trk === 'cam' ? `${seg('run', [['spot', '原地跑、超慢跑'], ['pad', '在跑步機上']], opt.run)}${s === 'on' || s === 'load' ? '<div class="slot"></div>' : ''}${s === 'error' ? `<p class="note">${esc(camera_.text)} <button class="link" data-a="camretry">再試一次</button></p>` : ''}<p class="note">你跑，角色才跑；停下來就暫停計時。${opt.run === 'spot' ? '時速和距離用步頻估算。' : '時速用你設定的。'}影像只在這台裝置處理，不錄影也不上傳。</p><details class="place" data-t="place" ${opt.place ? 'open' : ''}><summary>鏡頭怎麼擺</summary>${placeHelp(m)}</details>`
    : !canBle() ? '<p class="note">這個瀏覽器不能連藍牙。請用電腦、Chromebook 或 Android 的 Chrome；iPad 和 iPhone 請改用鏡頭。</p>' : b === 'on' ? `<p class="pad"><b>${esc(pad.name)}</b><span id="padtx">${padText()}</span></p><p class="note">只讀取數據，不會控制跑步機。請從跑步機或遙控器啟動和停止。</p>${padInfo()}<button data-a="padoff">中斷連線</button>`
    : `<button class="main" data-a="pad" ${b === 'load' ? 'disabled' : ''}>${b === 'load' ? esc(pad.text) : '連接跑步機'}</button>${b === 'error' ? `<p class="note warn">${esc(pad.text)}</p><ol class="fix"><li>關掉其他正在連它的網頁和 App，例如 peh.run、Zwift、FitShow。</li><li>到電腦的藍牙設定，如果清單裡有這台跑步機，把它移除。這裡不需要先配對。</li><li>跑步機拔掉電源 10 秒再插上。</li><li>電腦靠近跑步機，再按「連接跑步機」。</li></ol>${padInfo()}` : ''}<p class="note">先打開跑步機電源，關掉正在連它的 App（FitShow、Zwift、peh.run）。有內建喇叭的跑步機可能會出現兩個裝置，不要選喇叭那個。<button class="link" data-a="padall">清單裡找不到？顯示全部裝置</button></p>`}</div>`;
};
const camReady = (m) => { if (isT(m)) return runReady(m); const s = camera_.state; return `<div class="camrow"><label class="check"><input type="checkbox" data-c="cam" ${opt.cam ? 'checked' : ''}><span>用鏡頭幫我數</span></label>${opt.cam ? `${s === 'on' || s === 'load' ? '<div class="slot"></div>' : ''}${s === 'error' ? `<p class="note">${esc(camera_.text)} <button class="link" data-a="camretry">再試一次</button></p>` : ''}<p class="note">${placeText(m) + '。影像只在這台裝置處理，不錄影也不上傳。計次可能會數錯，做完可以改。'}</p><details class="place" data-t="place" ${opt.place ? 'open' : ''}><summary>鏡頭怎麼擺</summary>${placeHelp(m)}</details>` : ''}</div>`; };
const away = (m) => `<button class="away" data-a="put">${isT(m) ? '下來走走' : m.eq === 'no' || m.load === 'body' ? '去走走' : '放下，去走走'}</button>`;
const svg = (d) => `<svg viewBox="0 0 40 40" aria-hidden="true">${d}</svg>`;
const ICON = {
  no: svg('<circle cx="20" cy="8" r="5"/><path d="M20 15v11M20 18l-11-5M20 18l11-5M20 26l-6 11M20 26l6 11" class="s"/>'),
  db: svg('<path d="M12 20h16" class="s"/><rect x="5" y="11" width="8" height="18" rx="2.5"/><rect x="27" y="11" width="8" height="18" rx="2.5"/>'),
  kb: svg('<path d="M13 19c-3-8 0-13 7-13s10 5 7 13" class="s"/><circle cx="20" cy="25" r="11"/>'),
  bb: svg('<path d="M1 20h38" class="s"/><rect x="6" y="8" width="5" height="24" rx="2"/><rect x="12" y="12" width="4" height="16" rx="1.5"/><rect x="29" y="8" width="5" height="24" rx="2"/><rect x="24" y="12" width="4" height="16" rx="1.5"/>'),
  tm: svg('<path d="M3 33h27l6-25h-8" class="s"/><circle cx="17" cy="6" r="4"/><path d="M17 12l-2 9M16 14l7 4M15 21l6 3-2 6M15 21l-5 7" class="s"/>'),
  bw: svg('<path d="M3 6h34M7 6v31M33 6v31M15 6l2 9M25 6l-2 9" class="s"/><circle cx="20" cy="16" r="4"/><path d="M20 20v9" class="s"/>'),
};
const nxName = (p) => MOVE[p.mv].name + (MOVE[p.mv].load === 'pair' && p.sd !== 'B' ? (p.sd === 'R' ? '（右手）' : '（左手）') : '');
const rkg = (id) => form.rk[id] ?? real(id).at(-1)?.kg ?? MOVE[id].kg;
const V = {
  enter: () => `<header><h1>虛擬健身房</h1><button class="ghost" data-a="dice">隨機造型</button></header><div class="scroll">
    <label class="field">暱稱<input id="name" maxlength="10" placeholder="不要用真實姓名" value="${esc(me.name)}" autocomplete="off"><span class="note">同房間的人會看到你的暱稱、造型和正在做的動作。</span></label>
    ${lookForm()}
    <details><summary>選擇房間</summary><label class="field">房間代號<input id="room" maxlength="16" placeholder="不填就進大廳" value="${esc(new URLSearchParams(location.search).get('room') || '')}" autocomplete="off"></label><p class="note">大廳誰都能進。想跟朋友或班上的人一起練，就約好同一個代號。</p></details>
    <label class="check"><input type="checkbox" id="ok" ${store.get('ok', false) ? 'checked' : ''}><span>我了解：動作示範、提示和鏡頭計次僅供參考，不能取代教練或醫療建議。我會依自己的身體狀況選重量，做大重量時找人在旁保護，不舒服就停下來。</span></label></div>
    <footer><button class="main" data-a="enter">進入健身房</button></footer>`,
  look: () => `<header><h2>換造型</h2><button class="x" data-a="close" aria-label="關閉">✕</button></header><div class="scroll">${lookForm()}</div><footer><button class="main" data-a="close">換好了</button></footer>`,
  pick: () => {
    if (opt.by === 'plan' && !form.only) {
      const t = ROUTINES[form.rt], ids = [...new Set(t.list.map((x) => x[0]))].filter((id) => MOVE[id].load !== 'body');
      return `<header><h2>跟著課表練</h2><button class="x" data-a="close" aria-label="關閉">✕</button></header><div class="scroll">${seg('by', [['move', '依動作'], ['eq', '依器材'], ['plan', '課表']], opt.by)}
        <div class="rts" role="group">${ROUTINES.map((q, i) => `<button data-a="rt" data-v="${i}" aria-pressed="${i === form.rt}"><b>${q.name}</b><span>${q.need}</span></button>`).join('')}</div>
        <ol class="rlist">${t.list.map(([id, n, k, h]) => `<li style="--c:${col(MOVE[id].series)}"><i></i><b>${MOVE[id].name}${h ? (h === 'R' ? '，右手' : '，左手') : ''}</b><span>${isT(MOVE[id]) ? `${n} 分鐘` : `${n} 下 × ${k} 組`}</span></li>`).join('')}</ol>
        ${ids.map((id) => step('p-' + id, rkg(id), kgStep(MOVE[id]), kgUnit(MOVE[id]), MOVE[id].name)).join('')}
        <p class="note">${ids.length ? '重量和速度先帶入你上次用的，沒做過就是預設值，請改成自己做得來的。' : ''}組間休息時還可以調整次數${ids.length ? '和重量' : ''}。</p></div><footer><button class="main" data-a="gort">開始練${t.name}</button></footer>`;
    }
    const m = MOVE[form.mv], o = form.only, byEq = !o && opt.by === 'eq', ok = (x) => !o || (o.type ? x.station === o.type : x.eq === o.eq), list = MOVES.filter((x) => ok(x) && (o || (byEq ? x.eq === m.eq : x.series === form.series))), p = m.eq === 'bb' ? plates(form.kg) : null;
    return `<header><h2>${o ? (o.type ? TYPE[o.type] : EQ[o.eq]) + '可以做' : '下一個動作'}</h2><button class="x" data-a="close" aria-label="關閉">✕</button></header><div class="scroll">
      <form class="say" data-f="say"><input id="say" placeholder="直接打：十個啞鈴臥推 10 公斤" aria-label="用一句話輸入動作" autocomplete="off"><button>帶入</button></form>
      ${o ? '<button class="link" data-a="all">看全部動作</button>' : seg('by', [['move', '依動作'], ['eq', '依器材'], ['plan', '課表']], opt.by) + (byEq ? `<div class="series eqs" role="group">${Object.keys(ICON).map((k) => `<button data-a="eq" data-v="${k}" aria-pressed="${k === m.eq}">${ICON[k]}${EQ[k]}</button>`).join('')}</div>` : `<div class="series" role="group">${SERIES.map((s) => `<button data-a="series" data-v="${s.id}" aria-pressed="${s.id === form.series}" style="--c:${s.color}"><i></i>${s.name}</button>`).join('')}</div>`)}
      <div class="moves">${list.map((x) => `<button data-a="move" data-v="${x.id}" aria-pressed="${x.id === form.mv}" style="--c:${col(x.series)};--t:${x.series === 'dead' ? '#1b252c' : '#fff'}">${byEq || o ? '<i></i>' : ''}${x.name}</button>`).join('')}</div>
      ${lastText(m.id) ? `<p class="note">${lastText(m.id)}</p>` : ''}
      ${m.load === 'pair' ? seg('sd', [['B', '雙手各一'], ['R', '只用右手'], ['L', '只用左手']], form.sd) : ''}
      ${m.load === 'body' || (isT(m) && !form.auto && !setKg()) ? '' : step('kg', form.kg, kgStep(m), kgUnit(m), kgLabel(m))}
      ${p ? `<p class="note">${form.kg < 20 ? `用 ${p.bar} 公斤的輕槓` : '槓 20 公斤'}${p.side.length ? `，每邊掛 ${p.side.join('＋')}` : '，不掛槓片'}${p.left ? `（剩 ${p.left * 2} 公斤湊不出槓片）` : ''}</p>` : ''}
      <div class="two">${isT(m) ? step('min', form.min, 1, '分鐘', '時間') : step('reps', form.reps, 1, '下', '每組') + step('sets', form.sets, 1, '組', '共')}</div>
      ${m.series === 'bench' && m.load !== 'body' ? '<p class="note warn">臥推請找人在旁保護，或使用有護桿的架子。</p>' : ''}
      <label class="check"><input type="checkbox" data-k="auto" ${form.auto ? 'checked' : ''}><span>只讓角色練，我不做（紀錄會標成「自動」）</span></label></div>
      <footer><button class="main" data-a="go" style="--c:${col(m.series)};--t:${m.series === 'dead' ? '#1b252c' : '#fff'}">${form.auto ? '讓角色去練' : '走過去就位'}</button></footer>`;
  },
  take: () => `<header><h2>拿${EQ[form.eq]}</h2><button class="x" data-a="close" aria-label="關閉">✕</button></header><div class="scroll">${seg('sd', [['B', '兩顆'], ['R', '一顆，右手'], ['L', '一顆，左手']], form.sd)}${step('kg', form.kg, form.eq === 'kb' ? 2 : 1, '公斤', '單顆重量')}</div><footer><button data-a="eqmoves">看能做的動作</button><button class="main" data-a="grab">拿起來</button></footer>`,
  lounge: () => `<header><h2>去休息區</h2><button class="x" data-a="close" aria-label="關閉">✕</button></header><div class="scroll"><div class="row"><h3>喝什麼？</h3><div class="chips" role="group">${[...DRINKS, '不喝'].map((n, i) => { const v = i < DRINKS.length ? i : -1; return `<button data-a="drink" data-v="${v}" aria-pressed="${form.dk === v}">${n}</button>`; }).join('')}</div></div></div><footer>${form.dk < 0 ? '' : '<button data-a="cup">只拿飲料</button>'}<button class="main" data-a="sit">${form.dk < 0 ? '去坐一下' : '拿了去坐'}</button></footer>`,
  sit: () => `<div class="sitting"><b>休息中</b><strong id="sat">0:00</strong></div><div class="chips sips" role="group" aria-label="換飲料">${DRINKS.map((n, i) => `<button data-a="sip" data-v="${i}" aria-pressed="${self.s.hd?.[1] === i}">${n}</button>`).join('')}</div><footer><button data-a="stop">起身</button>${self.s.hd ? '<button data-a="clink">乾杯</button>' : ''}<button class="main" data-a="open" data-v="pick">選動作</button></footer>`,
  go: () => plan.sit ? `<div class="line"><div><b>${plan.only ? '去拿飲料' : '去休息區'}</b><span>正在走過去</span></div><button data-a="stop">取消</button></div>` : `<div class="line"><div><b>${plan.roam ? '' : MOVE[plan.mv].name}</b><span>${plan.auto ? '角色自己練，不用你動手' : MOVE[plan.mv].eq === 'no' ? '正在走去空位' : '正在走過去準備器材'}</span></div><button data-a="stop">取消</button></div>`,
  roam: () => `<div class="line"><div><b>角色自己練</b><span id="roam">到處找器材，不計入你的成果</span></div><button data-a="stop">停下來</button></div>`,
  ready: () => { const m = MOVE[plan.mv]; return `<div class="plan">${away(m)}<b>${m.name}</b><span>${isT(m) && !setKg() ? '' : `${loadText(m, plan.kg, plan.sd)}・`}${amount(m, plan.reps)}${isT(m) ? '' : `・第 ${setNo}／${Math.max(plan.sets, setNo)} 組`}${plan.rn ? `・${plan.rn}` : ''}</span></div>${opt.guide ? `<p class="tip">${m.tip}</p>` : ''}${lastText(m.id) ? `<p class="last">${lastText(m.id)}</p>` : ''}${camReady(m)}<footer><button data-a="other">換動作</button><button class="main" data-a="start" ${isT(m) && opt.trk === 'ble' && pad.state !== 'on' ? 'disabled' : ''} style="--c:${col(m.series)};--t:${m.series === 'dead' ? '#1b252c' : '#fff'}">開始（倒數 ${lead()} 秒）</button></footer>`; },
  work: () => { const m = MOVE[plan.mv]; return `<div class="work"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="50" class="t"/><circle cx="60" cy="60" r="50" class="p" id="arc" style="stroke:${col(m.series)}"/></svg><div class="n${isT(m) ? ' clk' : ''}"><b id="cnt">0</b><small id="of">${isT(m) ? '' : `／${plan.reps}`}</small></div></div><div class="plan"><b>${m.name}</b><span id="spd">${plan.trk ? '' : loadText(m, plan.kg, plan.sd)}</span></div><p class="cue" id="cue" aria-live="off"></p>${isT(m) && (!plan.trk || (plan.trk === 'cam' && opt.run === 'pad')) ? `<div class="next">${step('w-kg', plan.kg, 0.5, '公里／時', '速度')}</div>` : ''}${plan.cam || plan.trk === 'cam' ? '<div class="slot"></div>' : ''}<footer><button class="main" data-a="finish" style="--c:${col(m.series)};--t:${m.series === 'dead' ? '#1b252c' : '#fff'}">我做完了</button></footer>`; },
  result: () => { const m = MOVE[plan.mv]; return `<header><h2>你實際做了多少？</h2></header><div class="scroll"><p class="note">${m.name}${isT(m) ? `，${plan.trk ? '你跑了' : '角色跑了'}${res.est ? '大約' : ''} ${plan.km.toFixed(2)} 公里${res.st > 9 ? `、約 ${res.st} 步` : ''}${res.est ? '。時速和距離是用步頻估的' : ''}` : `，第 ${setNo} 組`}${res.cam ? `。鏡頭數到 ${res.n0} 下，數錯可以改` : ''}</p>${isT(m) ? step('r-reps', getNum('r-reps'), 1, '分鐘', '時間') : step('r-reps', res.reps, 1, '下', '次數')}${m.load === 'body' ? '' : step('r-kg', res.kg, kgStep(m), kgUnit(m), kgLabel(m))}</div><footer><button data-a="skip">這組不算</button><button class="main" data-a="save" style="--c:${col(m.series)};--t:${m.series === 'dead' ? '#1b252c' : '#fff'}">記下來</button></footer>`; },
  rest: () => { const more = setNo <= plan.sets, m = MOVE[plan.mv], q = !more && plan.q, nx = q && q[0], end = q && !nx, c = `style="--c:${col(m.series)};--t:${m.series === 'dead' ? '#1b252c' : '#fff'}"`; return `<div class="plan">${away(m)}<b>${more ? '休息一下' : m.name + '完成'}</b><span>${more ? `接著第 ${setNo}／${plan.sets} 組` : nx ? `${plan.rn}，還有 ${q.length} 個動作` : end ? `${plan.rn}全部做完了，辛苦了！` : isT(m) ? '走一走，讓呼吸緩下來' : `做了 ${setNo - 1} 組`}</span></div>
    <div class="rest" ${end ? "hidden" : ""}><strong id="rest">0:00</strong><div class="bar"><i id="restbar" style="background:${col(m.series)}"></i></div><span id="restmsg"></span></div>
    ${more ? `<div class="next">${m.load === 'body' ? '' : step('n-kg', plan.kg, kgStep(m), '公斤', '下一組重量')}${step('n-reps', plan.reps, 1, '下', '下一組次數')}</div>` : ''}
    <footer><button data-a="${more ? 'other' : 'start'}">${more ? '換動作' : isT(m) ? '再跑一次' : '再加一組'}</button><button class="main" data-a="${more ? 'start' : nx ? 'nextq' : end ? 'open' : 'other'}" data-v="log" ${c}>${more ? '下一組' : nx ? `接著：${nxName(nx)}` : end ? '看今天的成果' : '選下一個動作'}</button></footer>`; },
  people: () => `<header><h2>誰在場</h2><button class="x" data-a="close" aria-label="關閉">✕</button></header><div class="scroll"><ul class="log who">${[...actors.values()].map((a) => `<li style="--c:${a.s.mv && MOVE[a.s.mv] ? col(MOVE[a.s.mv].series) : 'var(--fill)'}"><i></i><div><b>${esc(a.s.n)}${a.self ? '（你）' : a.coach ? '' : a.npc ? '（電腦）' : ''}</b><span>${statusOf(a, a.pr || {}) || (a.coach ? '在旁邊幫你打氣' : '自由活動')}</span></div>${a.self ? '' : `<button data-a="cheer" data-v="${a.id}">幫忙加油</button>`}</li>`).join('')}</ul>
      <p class="note">${room === '大廳' ? '大廳誰都能進。想自己練，或只跟認識的人練，就重新整理網頁，在「選擇房間」填一個代號。' : `把房間代號「${esc(room)}」告訴朋友，就能一起練。`}</p>
      <label class="check"><input type="checkbox" data-o="phones" ${opt.phones ? 'checked' : ''}><span>戴上抗噪耳機，不聽別人的聲音</span></label></div><footer><button class="main" data-a="coach">${opt.coach ? '換教練' : '請一位教練'}</button></footer>`,
  coach: () => { const rt = form.after === 'rt'; return `<header><h2>${rt ? '要不要教練陪你？' : '請一位教練'}</h2><button class="x" data-a="close" aria-label="關閉">✕</button></header><div class="scroll"><div class="cos" role="group">${Object.entries(COACH).map(([id, c]) => `<button data-a="cosel" data-v="${id}" aria-pressed="${id === form.co}"><b>${c.name}</b><span>${c.note}</span></button>`).join('')}</div>
      <p class="note">點一下可以試聽。教練會在旁邊打氣、數拍子，在自由區的動作會陪你一起做。教練只負責打氣，不是動作指導，不舒服就停下來。</p></div><footer><button data-a="nocoach">${rt ? '我自己練' : opt.coach ? '讓教練下班' : '不用了'}</button><button class="main" data-a="okcoach">就找${COACH[form.co].name}</button></footer>`; },
  log: () => {
    const t = today(), real = t.filter((r) => r.type === 'real'), auto = t.filter((r) => r.type !== 'real'), row = (r) => { const m = MOVE[r.mv]; return `<li style="--c:${col(m.series)}"><i></i><div><b>${m.name}</b><span>${loadText(m, r.kg, r.sd)}・${amount(m, r.reps)}${r.st > 9 ? `・${r.st} 步` : ''}${isT(m) ? '' : `・第 ${r.set} 組`}</span></div><time>${new Date(r.ts).toTimeString().slice(0, 5)}</time><button data-a="del" data-v="${log.indexOf(r)}" aria-label="刪除這筆">✕</button></li>`; };
    return `<header><h2>今天的成果</h2><button class="x" data-a="close" aria-label="關閉">✕</button></header><div class="scroll">${sum(real)}
      ${real.length ? `<ul class="log">${real.map(row).reverse().join('')}</ul>` : '<p class="note">還沒有紀錄。做完一組按「記下來」，就會出現在這裡。</p>'}
      ${auto.length ? `<details><summary>角色自動練的 ${auto.length} 組（不計入成果）</summary><ul class="log">${auto.map(row).reverse().join('')}</ul></details>` : ''}
      <p class="note">紀錄只存在這台裝置的瀏覽器，清除瀏覽資料就會不見，記得下載。</p></div>
      <footer><button data-a="csv" ${t.length ? '' : 'disabled'}>下載表格</button><button class="main" data-a="png" ${real.length ? '' : 'disabled'}>下載成果圖</button></footer>`;
  },
  set: () => `<header><h2>設定</h2><button class="x" data-a="close" aria-label="關閉">✕</button></header><div class="scroll">
      <div class="row"><h3>畫質</h3>${seg('q', [['auto', '自動'], ['high', '高'], ['low', '省效能']], opt.q)}</div>
      <div class="row"><h3>角色動作速度（每下）</h3>${seg('tempo', [[4, '慢 4 秒'], [3, '中 3 秒'], [2.2, '快 2 秒']], opt.tempo)}</div>
      <div class="row"><h3>組間休息提醒</h3>${seg('rest', [[60, '1 分'], [90, '1 分半'], [120, '2 分'], [180, '3 分'], [0, '不提醒']], opt.rest)}</div>
      <div class="row"><h3>按開始後倒數</h3>${seg('wait', [[3, '3 秒'], [5, '5 秒'], [10, '10 秒']], opt.wait)}</div>
      <label class="check"><input type="checkbox" data-c="gest" ${opt.gest ? 'checked' : ''}><span>沒在訓練時，用鏡頭比動作打招呼</span></label>${opt.gest ? `<p class="note">${EMOTES.slice(0, 4).map((e, i) => `${e.replace('！', '')}：${HOWTO[i]}`).join('。')}。影像只在這台裝置處理，不錄影也不上傳。</p>` : ''}
      ${[['guide', '顯示動作指引'], ['sound', '提示音和器材音效'], ['voice', '語音：報數、教練、路人打氣'], ['phones', '戴抗噪耳機，不聽別人的聲音'], ['npc', '自己開的房間人少時，加入電腦陪練']].map(([k, t]) => `<label class="check"><input type="checkbox" data-o="${k}" ${opt[k] ? 'checked' : ''}><span>${t}</span></label>`).join('')}
      <button data-a="coach">${opt.coach ? `教練：${COACH[opt.coach].name}，點這裡更換` : '請一位教練'}</button>
      <p class="note">走路：點地板，或用方向鍵、WASD。拖曳轉視角，滾輪或雙指縮放。點器材可以直接選動作。</p></div>`,
};
const tally = (r) => {
  const T = r.filter((x) => isT(MOVE[x.mv])), n = r.reduce((a, x) => a + (isT(MOVE[x.mv]) ? 0 : x.reps), 0), kg = Math.round(r.reduce((a, x) => a + volume(MOVE[x.mv], x.kg, x.sd, x.reps), 0)), l = [[r.length, '組'], [n, '下'], [kg.toLocaleString(), '公斤總重量']];
  if (T.length) { l.push([Math.round(T.reduce((a, x) => a + x.reps, 0) / 6) / 10, '分鐘有氧']); if (!kg || r.length === T.length) l.splice(2, 1); if (!n) l.splice(1, 1); } return l;
};
const sum = (r) => `<div class="sum">${tally(r).map(([v, t]) => `<div><b>${v}</b><span>${t}</span></div>`).join('')}</div>`;
document.addEventListener('toggle', (e) => { if (e.target.dataset?.t === 'place' && e.target.isConnected && e.target.open !== opt.place) { opt.place = e.target.open; store.set('opt', opt); } }, true);
function view(k) {
  const same = cur === k, e = $('#sheet'), y = same ? $('.scroll', e)?.scrollTop : 0; cur = k; e.hidden = !k; e.dataset.v = k || ''; if (k) { e.innerHTML = V[k](); const s = $('.scroll', e); if (s && y) s.scrollTop = y; $('.slot', e)?.append(camera_.box); if (camera_.st) camera_.video.play().catch(() => {}); } mini();
  document.body.dataset.view = k || 'free'; measure();
}
const base = () => view(['enter', 'go', 'ready', 'work', 'result', 'rest', 'roam', 'sit'].includes(mode) ? mode : null);
let inset = [0, 0];
function measure() { const e = $('#sheet'); if (e.hidden) { inset = [0, 0]; return; } const r = e.getBoundingClientRect(); inset = r.width > innerWidth * 0.7 ? [0, Math.min(r.height, innerHeight * 0.62) / 2] : [r.width / 2, 0]; }
function head() {
  const r = today().filter((x) => x.type === 'real'); $('#today').textContent = r.length ? `今天 ${r.length} 組` : '今天的成果';
  const n = [...actors.values()].filter((a) => !a.npc).length; $('#people').textContent = link || `${n} 人在場`;
  $('#top').hidden = $('#dock').hidden = mode === 'enter'; $('#put').hidden = !(mode === 'free' && self.s.hd);
}
const kgClamp = (v, m) => isT(m) ? Math.min(16, Math.max(1, Math.round(v * 2) / 2)) : Math.min(m && m.eq === 'bb' ? 400 : 150, Math.max(m?.load === 'assist' ? 5 : 1, Math.round(v * 4) / 4));
function setNum(k, v, redraw = true) {
  if (!Number.isFinite(v)) return base2();
  if (k === 'kg') form.kg = kgClamp(v, cur === 'take' ? null : MOVE[form.mv]); else if (k === 'reps' || k === 'sets') form[k] = Math.min(k === 'reps' ? 100 : 20, Math.max(1, Math.round(v)));
  else if (k === 'min') form.min = Math.min(60, Math.max(1, Math.round(v))); else if (k === 'w-kg') { plan.kg = kgClamp(v, MOVE[plan.mv]); if (!plan.trk) self.s.kg = plan.kg; } else if (k === 'r-reps' && isT(MOVE[plan.mv])) res.reps = Math.min(7200, Math.max(0, Math.round(v * 60)));
  else if (k.startsWith('p-')) form.rk[k.slice(2)] = kgClamp(v, MOVE[k.slice(2)]);
  else if (k === 'n-reps') plan.reps = Math.min(100, Math.max(1, Math.round(v))); else if (k === 'n-kg') { plan.kg = self.s.kg = kgClamp(v, MOVE[plan.mv]); if (self.s.hd) self.s.hd = [self.s.hd[0], plan.kg, self.s.hd[2], self.s.hd[3]]; }
  else if (k === 'r-reps') res.reps = Math.min(200, Math.max(0, Math.round(v))); else if (k === 'r-kg') res.kg = kgClamp(v, MOVE[plan.mv]);
  if (redraw) base2();
}
const base2 = () => view(cur);
const getNum = (k) => (k.startsWith('p-') ? rkg(k.slice(2)) : k === 'r-reps' ? (isT(MOVE[plan.mv]) ? Math.round(res.reps / 6) / 10 : res.reps) : k === 'w-kg' ? plan.kg : k === 'r-kg' ? res.kg : k === 'n-kg' ? plan.kg : k === 'n-reps' ? plan.reps : form[k]);
const chooseMove = (id) => { const m = MOVE[id], h = self.s.hd; form.mv = id; form.series = m.series; const last = log.findLast((r) => r.mv === id && r.type === 'real'); form.kg = h && h[0] === m.eq ? h[1] : last?.kg || m.kg; if (h && h[0] === m.eq && m.load === 'pair') form.sd = h[2]; };
function openPick(only = null, sid = null) { form.only = only; form.sid = sid; const list = MOVES.filter((x) => !only || (only.type ? x.station === only.type : x.eq === only.eq)), h = self.s.hd; if (!list.some((x) => x.id === form.mv) || only) chooseMove((h && list.find((x) => x.eq === h[0]) || list[0]).id); view('pick'); }
const act = {
  camretry() { camSync(true); },
  dice() { me.look = randomLook(); self.s.lk = me.look; self.av.setLook(me.look); keepName(); base2(); },
  look(d) { keepName(); me.look = { ...me.look, [d.k]: +d.v }; self.s.lk = me.look; self.av.setLook(me.look); store.set('me', me); base2(); },
  enter() {
    keepName(); if (!me.name.trim()) { toast('先取一個暱稱'); $('#name').focus(); return; } if (!$('#ok').checked) { toast('請先閱讀並勾選說明'); $('#ok').scrollIntoView({ block: 'center' }); return; }
    room = ($('#room').value.normalize('NFKC').trim().slice(0, 16)) || '大廳'; me.name = cleanName(me.name); self.s.n = me.name; store.set('me', me); store.set('ok', true); audio();
    const cfg = window.GYM_FIREBASE ?? FIREBASE, came = (id, s) => { const a = actors.get('p' + id); if (a) { if (JSON.stringify(a.s.lk) !== JSON.stringify(s.lk)) a.av.setLook(s.lk); if (s.em && Math.abs(s.em[1] - (a.em || 0)) > 1500) {   // 別人打招呼也有聲音，戴耳機就聽不到
        a.em = s.em[1]; if (Date.now() - a.em < 4000 && !s.em[2] && !opt.phones) { if (s.em[0] === 2) { if (opt.sound) play('clap', 0.2, true); } else if (opt.voice) say(EMOTES[s.em[0]], { pri: 0, vol: 0.7, pitch: 1.05 }); }
      } a.s = s; gotCheer(s); } else { add('p' + id, s); toast(`${s.n} 進來了`); npcs(); } head(); }, gone = (id) => { drop('p' + id); npcs(); };
    const local = () => { net?.close(); for (const id of [...actors.keys()]) if (id[0] === 'p') gone(id.slice(1)); net = new LocalNet(room, came, gone); link = ''; head(); };
    if (cfg) { link = '連線中'; net = new FireNet(cfg, room, came, gone, (t) => { link = t === 'on' ? '' : t === 'off' ? '重新連線' : '連線中'; if (t === 'slow') toast('連線比較慢，可以先開始練'); if (t === 'fail') { toast('連不上多人伺服器，先自己練'); local(); link = '單人'; } head(); }); } else local();
    self.x = SPAWN[0] + (Math.random() - 0.5) * 2; self.z = SPAWN[1] - Math.random() * 0.8; self.tag.hidden = false; $('#room-name').textContent = room; setMode('free'); goal = { yaw: 0.35, pitch: 0.42, dist: 7.5, h: 1.1 }; npcs(); if (opt.coach) hire(opt.coach);
  },
  close() { base(); }, open(d) { if (d.v === 'pick') openPick(); else { if (d.v === 'lounge') form.seat = null; view(d.v); } },
  rt(d) { form.rt = +d.v; base2(); }, gort() { form.after = 'rt'; form.co = opt.coach || form.co; view('coach'); }, coach() { form.after = ''; form.co = opt.coach || form.co; view('coach'); },
  cosel(d) { form.co = d.v; base2(); if (opt.voice) say(line(d.v, rnd(['rep', 'done', 'go'])), { ...voiceOf(COACH[d.v]), pri: 4 }); },
  okcoach() { if (opt.coach !== form.co || !actors.has('coach')) hire(form.co); if (form.after === 'rt') act.runrt(); else base(); }, nocoach() { if (opt.coach) fire(); if (form.after === 'rt') act.runrt(); else base(); },
  runrt() { const t = ROUTINES[form.rt]; queue(t.list.map(([mv, reps, sets, sd]) => ({ mv, reps: isT(MOVE[mv]) ? reps * 60 : reps, sets, kg: MOVE[mv].load === 'body' ? 0 : rkg(mv), sd: sd || 'B', auto: false, sid: null, tempo: opt.tempo })), t.name); }, nextq() { queue(plan.q, plan.rn); },
  cheer(d) { cheer(d.v); }, eq(d) { chooseMove(MOVES.find((m) => m.eq === d.v).id); base2(); }, series(d) { form.series = d.v; chooseMove(MOVES.find((m) => m.series === d.v).id); base2(); }, move(d) { chooseMove(d.v); base2(); }, all() { form.only = null; form.sid = null; base2(); },
  set(d) { const v = d.k === 'tempo' || d.k === 'wait' || d.k === 'rest' ? +d.v : d.v; if (d.k in opt) { opt[d.k] = v; if (d.k === 'q') { opt.slow = false; quality(); } store.set('opt', opt); if (d.k === 'trk') { camera_.count(null); camSync(true); tryCam(); } } else form[d.k] = v; base2(); },
  pad() { pad.pick(); }, padall() { pad.pick(true); }, padoff() { pad.close(); }, async padcopy() { try { await navigator.clipboard.writeText(pad.report); toast('複製好了'); } catch { toast('不能自動複製，請長按文字選取'); } },
  inc(d) { setNum(d.k, getNum(d.k) + +d.s); }, dec(d) { setNum(d.k, getNum(d.k) - +d.s); },
  go() { const m = MOVE[form.mv]; go({ mv: m.id, kg: m.load === 'body' ? 0 : form.kg, reps: isT(m) ? form.min * 60 : form.reps, sets: isT(m) ? 1 : form.sets, sd: m.load === 'pair' ? form.sd : 'B', auto: form.auto, sid: form.sid, tempo: isT(m) ? 1 : opt.tempo }); },
  stop: stopSelf, start, finish, save() { saveSet(true); }, skip() { saveSet(false); }, other() { openPick(); }, roam,
  async grab() { const eq = form.eq, hd = [eq, form.kg, form.sd, 'pair']; setMode('free'); const job = self.job = (self.job || 0) + 1; await shelf(self, eq, hd, job); if (self.job === job) { toast('拿好了，走到平椅、靠背椅或自由區就能開始'); head(); } },
  eqmoves() { openPick({ eq: form.eq }); }, async put() { stopSelf(); if (self.s.hd) { const job = self.job; self.s.act = 'pick'; await wait(450); if (self.job !== job) return; self.s.hd = null; await wait(250); if (self.job !== job) return; self.s.act = 'idle'; } head(); toast('放好了，可以自由走動。點地板或用方向鍵'); },
  near() { if (near?.lounge) { form.seat = near.i ?? null; view('lounge'); } else if (near?.eq) { form.eq = near.eq; form.kg = near.eq === 'kb' ? 8 : 5; form.sd = 'B'; view('take'); } else if (near) openPick({ type: near.type }, near.i); },
  drink(d) { form.dk = +d.v; base2(); }, sit() { rest2(true); }, cup() { rest2(false); }, sip(d) { self.s.hd = ['dk', +d.v, 'R', 'one']; form.dk = +d.v; base2(); }, clink: toastCup,
  emote(d) { emote(+d.v); $('#emo').open = false; }, del(d) { log.splice(+d.v, 1); store.set('log', log); head(); base2(); }, csv, png,
};
const keepName = () => { const n = $('#name'); if (n) me.name = n.value; };
document.addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) { act[b.dataset.a](b.dataset); if (e.detail) document.activeElement?.closest?.('button')?.blur(); } });
document.addEventListener('change', (e) => { const d = e.target.dataset; if (d.c) { opt[d.c] = e.target.checked; store.set('opt', opt); emoText(); if (mode === 'ready' && !opt.cam) camera_.count(null); camSync(true); if (cur) base2(); } else if (d.o) { opt[d.o] = e.target.checked; store.set('opt', opt); if (d.o === 'voice' && !opt.voice) quiet(); npcs(); } else if (d.k === 'auto') { form.auto = e.target.checked; base2(); } else if (d.k) setNum(d.k, parseFloat(e.target.value.normalize('NFKC'))); });
document.addEventListener('submit', (e) => {
  e.preventDefault(); const r = parse($('#say').value); if (!r) return toast('看不懂，試試「槓鈴深蹲 40 公斤 8 下 3 組」');
  form.only = null; form.sid = null; chooseMove(r.move); if (r.kg) form.kg = kgClamp(r.kg, MOVE[r.move]); if (r.min) form.min = Math.min(60, Math.max(1, r.min)); if (r.reps) form.reps = Math.min(100, Math.max(1, r.reps)); if (r.sets) form.sets = Math.min(20, Math.max(1, r.sets)); form.sd = r.side || 'B'; base2();
  const m = MOVE[form.mv]; toast(`${m.name}，${loadText(m, form.kg, form.sd)}，${isT(m) ? `${form.min} 分鐘` : `${form.reps} 下`}`);
});

// ───── 下載 ─────
const save = (blob, name) => { const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
function csv() {
  const kind = { bar: '總重', pair: '單手', one: '總重', body: '徒手', add: '加重', assist: '輔助', time: '' }, hand = { B: '雙手', L: '左手', R: '右手' };
  const rows = [['日期', '時間', '類型', '系列', '動作', '器材', '第幾組', '次數', '重量(公斤)', '重量算法', '用手', '這組總重量(公斤)', '花費秒數', '有氧分鐘', '有氧時速(公里)']];
  for (const r of today()) { const m = MOVE[r.mv]; rows.push([day(r.ts), new Date(r.ts).toTimeString().slice(0, 5), r.type === 'real' ? '實做' : '自動', SERIES.find((s) => s.id === m.series).name, m.name, EQ[m.eq], r.set, isT(m) ? '' : r.reps, m.load === 'body' || isT(m) ? '' : r.kg, kind[m.load], hand[r.sd], volume(m, r.kg, r.sd, r.reps) || '', r.sec || '', ...(isT(m) ? [Math.round(r.reps / 6) / 10, r.kg] : ['', ''])]); }
  save(new Blob(['\ufeff' + rows.map((r) => r.join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }), `健身紀錄_${day(Date.now())}.csv`);
}
function png() {
  const r = today().filter((x) => x.type === 'real'), by = new Map(); for (const x of r) { const k = x.mv + x.kg + x.sd; const o = by.get(k) || { ...x, list: [] }; o.list.push(x.reps); by.set(k, o); }
  const rows = [...by.values()], W = 1080, top = 620, H = top + 260 + rows.length * 104 + 110, c = Object.assign(document.createElement('canvas'), { width: W, height: H }), g = c.getContext('2d'), F = (w, s) => `${w} ${s}px "PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif`;
  g.fillStyle = '#f4f7f8'; g.fillRect(0, 0, W, H);
  const p = self.g.position, a = self.g.rotation.y + 0.5, lie = self.last && self.last.th < -1; cam.clearViewOffset(); const asp = cam.aspect; cam.aspect = W / top; cam.updateProjectionMatrix(); cam.position.set(p.x + Math.sin(a) * (lie ? 3 : 3.9), 1.45, p.z + Math.cos(a) * (lie ? 3 : 3.9)); cam.lookAt(p.x, lie ? 0.7 : 1.0, p.z);
  const sz = renderer.getSize(new T.Vector2()), pr = renderer.getPixelRatio(); renderer.setPixelRatio(1); renderer.setSize(W, top, false); renderer.render(scene, cam); g.drawImage(renderer.domElement, 0, 0, W, top); renderer.setPixelRatio(pr); renderer.setSize(sz.x, sz.y, false); cam.aspect = asp; cam.updateProjectionMatrix();
  g.fillStyle = '#1b252c'; g.font = F(900, 60); g.fillText(`${self.s.n} 今天的成果`, 64, top + 92); g.font = F(500, 32); g.fillStyle = '#55646d'; g.fillText(day(Date.now()), 64, top + 142);
  const n = tally(r); let X = 64;
  for (const [v, t] of n) { g.fillStyle = '#1b252c'; g.font = `700 76px Num,sans-serif`; g.fillText(v, X, top + 228); X += g.measureText(v).width + 10; g.font = F(600, 30); g.fillStyle = '#55646d'; g.fillText(t, X, top + 226); X += g.measureText(t).width + 48; }
  rows.forEach((x, i) => { const m = MOVE[x.mv], y = top + 272 + i * 104; g.strokeStyle = col(m.series); g.lineWidth = 13; g.beginPath(); g.arc(92, y + 46, 20, 0, 7); g.stroke(); g.fillStyle = '#1b252c'; g.font = F(700, 36); g.fillText(m.name, 142, y + 42); g.font = F(500, 28); g.fillStyle = '#55646d'; g.fillText(loadText(m, x.kg, x.sd), 142, y + 82); g.textAlign = 'right'; g.font = `700 44px Num,sans-serif`; g.fillStyle = '#1b252c'; const t = isT(m) ? amount(m, x.list.reduce((q, w) => q + w, 0)) : x.list.length > 6 ? `${x.list.length} 組 ${x.list.reduce((q, w) => q + w, 0)} 下` : x.list.join(' / ') + ' 下'; g.fillText(t, W - 64, y + 60); g.textAlign = 'left'; });
  c.toBlob((b) => save(b, `健身成果_${day(Date.now())}.png`), 'image/png');
}

// ───── 操作 ─────
const keys = new Set(), ptr = new Map(); let moved = 0, pinch = 0;
const typing = () => /INPUT|TEXTAREA/.test(document.activeElement?.tagName) && document.activeElement.type !== 'checkbox';
addEventListener('keydown', (e) => { if (typing() || e.metaKey || e.ctrlKey || e.altKey) return; const k = e.code; if (/^(Arrow|Key[WASD])/.test(k)) { keys.add(k); if (mode === 'free') e.preventDefault(); } if (k === 'Space' && !document.activeElement?.closest?.('button') && ['ready', 'work', 'rest'].includes(mode) && cur === mode) { e.preventDefault(); $('#sheet .main').click(); } if (k === 'Escape' && cur && cur !== mode) base(); });
addEventListener('keyup', (e) => keys.delete(e.code)); addEventListener('blur', () => keys.clear());
canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture(e.pointerId); ptr.set(e.pointerId, [e.clientX, e.clientY]); if (ptr.size === 1) moved = 0; document.activeElement?.blur?.(); $('#emo').open = false; });
canvas.addEventListener('pointermove', (e) => {
  const p = ptr.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; ptr.set(e.pointerId, [e.clientX, e.clientY]); moved += Math.abs(dx) + Math.abs(dy);
  if (ptr.size === 2) { const [a, b] = [...ptr.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) goal.dist = Math.min(12, Math.max(1.8, goal.dist * pinch / d)); pinch = d; moved = 99; return; }
  if (moved > 6) { goal.yaw -= dx * 0.006; goal.pitch = Math.min(1.35, Math.max(-0.1, goal.pitch + dy * 0.005)); cv.touched = Date.now(); }
});
const up = (e) => { if (!ptr.delete(e.pointerId)) return; pinch = 0; if (e.type === 'pointerup' && moved <= 6 && ptr.size === 0) tap(e); }; canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
canvas.addEventListener('wheel', (e) => { e.preventDefault(); goal.dist = Math.min(12, Math.max(1.8, goal.dist * Math.exp(e.deltaY * 0.001))); }, { passive: false });
const ray = new T.Raycaster(), ground = new T.Plane(new T.Vector3(0, 1, 0), 0), hit = new T.Vector3();
function tap(e) {
  if (mode !== 'free') return; if (cur) { base(); return; }
  ray.setFromCamera(new T.Vector2((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2), cam); if (!ray.ray.intersectPlane(ground, hit)) return;
  const st = STATIONS.filter((s) => s.type !== 'floor').map((s) => [Math.hypot(s.x - hit.x, s.z - (s.type === 'rack' ? 0.3 : 0) - hit.z), s]).sort((a, b) => a[0] - b[0])[0];
  if (st[0] < 0.85 && st[1].type === 'lounge') { form.seat = taken(st[1].i, self) ? null : st[1].i; return view('lounge'); }
  if (Math.hypot(FRIDGE.x - hit.x, FRIDGE.z - hit.z) < 0.7) { form.seat = null; return view('lounge'); }
  if (st[0] < 0.85) return taken(st[1].i, self) ? toast(`${taken(st[1].i, self).s.n} 正在用`) : openPick({ type: st[1].type }, st[1].i);
  for (const eq of ['db', 'kb']) if (Math.abs(hit.x - SHELF[eq].x) < 2 && hit.z > 7) { form.eq = eq; form.kg = eq === 'kb' ? 8 : 5; form.sd = 'B'; return view('take'); }
  if (Math.abs(hit.x) > ROOM.x || Math.abs(hit.z) > ROOM.z) return; self.job = (self.job || 0) + 1; self.s.act = 'idle'; self.s.sid = null; const to = nearestFree(hit.x, hit.z); ring.position.set(to[0], 0.03, to[1]); ring.visible = true; self.walk(route([self.x, self.z], to), () => { ring.visible = false; });
}
function follow(now) { const st = STATIONS[self.s.sid]; if (now && st) { const lie = MOVE[self.s.mv]?.series === 'bench', flat = self.s.mv === 'bw_push', wide = innerWidth > innerHeight; goal = st.type === 'lounge' ? { yaw: st.ry + 0.5, pitch: 0.2, dist: wide ? 3.6 : 4.4, h: 0.8 } : st.type === 'tread' ? { yaw: st.ry + 2.55, pitch: 0.2, dist: wide ? 4 : 4.6, h: 1.25 } : { yaw: st.ry + (st.type === 'bar' ? -0.45 : lie ? 0.95 : st.type === 'rack' ? 0.3 : 0.6), pitch: lie ? 0.3 : 0.1, dist: (st.type === 'bar' ? 4.7 : 3.9) * (wide ? 1 : 1.15) * (actors.has('coach') ? 1.1 : 1), h: st.type === 'bar' ? 1.5 : flat ? 0.5 : lie ? 0.72 : 1.02 }; } else goal = { ...goal, pitch: 0.36, dist: 6.2, h: 1.1 }; }
let near = null;
function drive(dt) {
  self.drive = 0; if (mode !== 'free') return;
  const k = (a, b) => (keys.has(a) || keys.has(b) ? 1 : 0), f = k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown'), r = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft');
  if ((f || r) && !typing()) {
    if (cur) base(); self.path = []; ring.visible = false; if (self.s.act === 'pick') return; self.job = (self.job || 0) + 1; const l = Math.hypot(f, r), a = cv.yaw, vx = (-Math.sin(a) * f + Math.cos(a) * r) / l, vz = (-Math.cos(a) * f - Math.sin(a) * r) / l, v = 2.4 * dt;
    if (free(self.x + vx * v, self.z)) self.x += vx * v; if (free(self.x, self.z + vz * v)) self.z += vz * v; if (!free(self.x, self.z)) [self.x, self.z] = nearestFree(self.x, self.z);
    self.drive = 2.4; const t = Math.atan2(vx, vz); let d = ((t - self.r + Math.PI) % 6.2832 + 6.2832) % 6.2832 - Math.PI; self.r += d * (1 - Math.exp(-dt * 12));
  }
}
function prompt() {
  near = null; if (mode === 'free' && !cur && !self.path.length) {
    let b = 1.25; for (const s of STATIONS) { const d = Math.hypot(s.ap[0] - self.x, s.ap[1] - self.z) + (s.type === 'floor' ? 0.35 : 0); if (d < b && !taken(s.i, self)) { b = d; near = s.type === 'lounge' ? { lounge: true, i: s.i } : s; } }
    if (Math.hypot(FRIDGE.ap[0] - self.x, FRIDGE.ap[1] - self.z) < Math.min(b, 0.9)) near = { lounge: true, fridge: true };
    for (const eq of ['db', 'kb']) if ((!self.s.hd || self.s.hd[0] === 'dk') && Math.abs(self.x - SHELF[eq].x) < 2.1 && self.z > 6) near = { eq };
  }
  const e = $('#near'), t = near ? (near.fridge ? '拿飲料' : near.lounge ? '坐下休息' : near.eq ? `拿${EQ[near.eq]}` : near.type === 'floor' ? '在這裡訓練' : `用這個${TYPE[near.type]}`) : ''; if (e.textContent !== t) e.textContent = t; e.hidden = !t;
}

// ───── 每一格 ─────
const v3 = new T.Vector3(), statusOf = (a, pr) => { if (a.s.act === 'work' && a.s.cm && a.s.kg < 0.3 && isT(MOVE[a.s.mv])) return `跑步機・停下來了・${clock(pr.n || 0)}`; if (a.s.act === 'sit') return a.s.hd?.[0] === 'dk' ? `休息中・喝${DRINKS[a.s.hd[1]]}` : '休息中'; const m = MOVE[a.s.mv]; if (!m || a.s.act === 'idle' || a.s.act === 'pick') return ''; return a.s.act === 'work' && !pr.done ? `${m.name} ${loadText(m, a.s.kg, a.s.sd)}・${isT(m) ? clock(pr.n) : `第 ${pr.cam ? pr.n : pr.n + 1} 下`}` : `${m.name}・準備中`; };
function simulate(dt) {
  const now = Date.now(); drive(dt); const busy = new Set();
  coachThink(now);
  for (const a of actors.values()) { a.pr = a.update(dt, now, a.id[0] === 'p'); clatter(a, now); if (a.s.act === 'ready' || a.s.act === 'work') busy.add(a.s.sid); if (a.npc && a.s.sid !== null) for (const o of actors.values()) if (!o.npc && o.s.sid === a.s.sid) { leave(a); autoTrain(a, randomPlan); break; } }
  for (const k in idleBars) idleBars[k].visible = !busy.has(+k);
  net?.tick(self.s); return now;
}
let peopleAt = 0, peopleH = '';
function hud(now) {
  camTick(now); coachTick(now);
  if (cur === 'work') {
    const pr = self.pr, m = MOVE[plan.mv], left = self.s.t0 - now, arc = 314.16, cnt = $('#cnt'), cue = $('#cue'); let n = pr.done ? plan.reps : pr.n, text = '', b = '';
    if (plan.trk && left <= 0) { n = clock(Math.max(0, plan.reps - pr.n)); text = plan.say || `${plan.km.toFixed(2)} 公里${plan.st > 9 ? `・${Math.round(plan.st)} 步` : ''}`; const t = plan.v ? `${plan.trk === 'cam' && opt.run === 'spot' ? '估計' : ''}時速 ${plan.v.toFixed(1)} 公里${plan.trk === 'ble' && pad.up ? `・坡度 ${pad.up}` : plan.trk === 'cam' ? `・每分鐘 ${Math.round(plan.spm / 5) * 5} 步` : ''}` : '暫停中', e = $('#spd'); if (e.textContent !== t) e.textContent = t; }
    else if (isT(m) && left <= 0) { n = clock(Math.max(0, plan.reps - pr.n)); text = pr.lead ? '開始，先慢慢走' : `${plan.km.toFixed(2)} 公里`; b = pr.lead ? 'go' : ''; } else if (left > 0) { n = Math.ceil(left / 1000); text = '準備好，就位'; b = 'c' + n; } else if (pr.done) { text = '角色做完了。你做完再按下面的按鈕'; b = 'done'; } else if (pr.cam) { n = pr.n; const c = camera_.counter, up = c?.low; text = c?.warn || (pr.n >= plan.reps ? '達成！停下來就會自動結束' : opt.guide ? m.cue[['squat', 'bench'].includes(m.series) || m.id === 'bb_rdl' ? (up ? 1 : 0) : (up || !pr.n ? 0 : 1)] : ''); b = pr.n ? '' : 'go'; } else if (pr.lead) { n = 0; text = '開始'; b = 'go'; } else { const h = pr.u < 0.5 ? 0 : 1; text = opt.guide ? m.cue[h] : ''; b = pr.n + '-' + h; n = pr.n + 1; }
    cnt.textContent = n; $('#of').textContent = left > 0 ? '秒' : isT(m) ? '' : `／${plan.reps}`; cue.textContent = text; $('#arc').style.strokeDashoffset = left > 0 ? arc : arc * (1 - (pr.cam ? Math.min(1, pr.n / plan.reps) : pr.done ? 1 : (pr.n + pr.u) / plan.reps));
    if (b && b !== beat) { beat = b; beep(b === 'done' ? 990 : b === 'go' ? 880 : b[0] === 'c' ? 520 : b.endsWith('0') ? 660 : 440, b === 'done' ? 0.4 : 0.09); }
  }
  if (cur === 'ready' && $('#padtx')) { const t = padText(), e = $('#padtx'); if (e.textContent !== t) e.textContent = t; }
  if (mode === 'rest') {
    const n = Math.floor((now - restAt) / 1000), goal = opt.rest, f = (x) => `${Math.floor(x / 60)}:${String(x % 60).padStart(2, '0')}`, over = goal && n >= goal, e = $('#rest');
    if (over && !restBeep) { restBeep = true; if ((setNo <= plan.sets || plan.q?.length) && n < goal + 3) { beep(880, 0.35); if (!coachSay('back', { post: setNo > plan.sets ? `接著${nxName(plan.q[0])}` : '' })) speak(setNo <= plan.sets ? '休息好了，下一組' : `休息好了，接著${nxName(plan.q[0])}`); } }
    if (!restSaid && n >= 14 && goal > 40) { restSaid = true; if (setNo <= plan.sets || plan.q?.length) coachSay('rest'); }
    if (cur === 'rest') { const t = goal && !over ? f(goal - n) : f(n), g = !goal ? '已休息' : over ? '休息夠了，準備好就開始' : '還可以休息'; if (e.textContent !== t) e.textContent = t; if ($('#restmsg').textContent !== g) $('#restmsg').textContent = g; $('#restbar').style.width = `${goal ? Math.min(100, (now - restAt) / goal / 10) : 0}%`; }
  }
  if (cur === 'sit') { const t = clock((now - sitAt) / 1000), e = $('#sat'); if (e.textContent !== t) e.textContent = t; }
  if (cur === 'roam') { const t = statusOf(self, self.pr) || '正在走去下一個器材'; if ($('#roam').textContent !== t) $('#roam').textContent = t; }
  if (cur === 'people' && now - peopleAt > 1000) { peopleAt = now; const ids = [...actors.keys()].join(), li = document.querySelectorAll('.who li'); if (ids !== peopleH || li.length !== actors.size) { peopleH = ids; view('people'); } else [...actors.values()].forEach((x, i) => { const t = statusOf(x, x.pr || {}) || (x.coach ? '在旁邊幫你打氣' : '自由活動'), e = $('span', li[i]); if (e.textContent !== t) { e.textContent = t; li[i].style.setProperty('--c', x.s.mv && MOVE[x.s.mv] ? col(MOVE[x.s.mv].series) : 'var(--fill)'); } }); }
  prompt();
}
let lastMode = '';
function camera(dt) {
  const p = self.g.position, k = 1 - Math.exp(-dt * 5), K = 1 - Math.exp(-dt * 9);
  if ((mode === 'ready' && lastMode !== 'ready') || (mode === 'sit' && lastMode !== 'sit')) follow(true); if (mode === 'free' && lastMode !== 'free' && lastMode !== 'enter') follow(); lastMode = mode;
  if (mode === 'enter' || cur === 'look') { const w = innerWidth > innerHeight; if (mode === 'enter') { goal.dist = w ? 3.1 : 5.7; goal.h = w ? 0.95 : 0.88; } else if (!w) { goal.dist = 5.7; goal.h = 0.88; goal.pitch = 0.1; } }
  let dy = goal.yaw - cv.yaw; dy = ((dy + Math.PI) % 6.2832 + 6.2832) % 6.2832 - Math.PI; cv.yaw += dy * K; cv.pitch += (goal.pitch - cv.pitch) * K; cv.dist += (goal.dist - cv.dist) * k; cv.h += (goal.h - cv.h) * k; cv.tx += (p.x - cv.tx) * K; cv.tz += (p.z - cv.tz) * K; cv.ox += (inset[0] - cv.ox) * k; cv.oy += (inset[1] - cv.oy) * k;
  const lz = STATIONS[self.s.sid] && MOVE[self.s.mv]?.series === 'bench' && self.s.mv !== 'bw_push' && self.s.act !== 'idle' ? -0.35 : 0, far = cv.dist * (mode === 'enter' || cur === 'look' ? 1 : 1 + cv.oy / innerHeight * 1.3), c = Math.cos(cv.pitch) * far;
  cam.position.set(cv.tx + Math.sin(cv.yaw) * c, Math.min(4.6, Math.max(0.25, cv.h + Math.sin(cv.pitch) * far)), cv.tz + lz + Math.cos(cv.yaw) * c); cam.position.z = Math.max(-ROOM.z + 0.3, cam.position.z); cam.lookAt(cv.tx, cv.h, cv.tz + lz);
  cam.setViewOffset(innerWidth, innerHeight, cv.ox, cv.oy, innerWidth, innerHeight); sun.position.set(cv.tx + 4, 9, cv.tz + 5); sun.target.position.set(cv.tx, 0, cv.tz);
}
function tags(now) {
  for (const a of actors.values()) {
    if (a.tag.hidden) continue; const at = a.last?.th < -1 && a.s.act !== 'idle', prone = a.last?.th > 1 && a.s.mv === 'bw_push' && a.s.act !== 'idle', hang = a.last?.hip[1] > 1.1; v3.set(a.g.position.x, prone ? 1.05 : at ? 1.45 : hang ? 2.75 : a.s.act === 'sit' ? 1.6 : 2.0, a.g.position.z); const d = v3.distanceTo(cam.position); v3.project(cam);
    const talk = a.coach && a.say && now < a.say.u; if (talk && v3.z < 1) { const m = Math.min(0.9, 280 / innerWidth); v3.x = Math.min(1 - m, Math.max(m - 1, v3.x)); v3.y = Math.min(0.62, v3.y); }   // 教練站到畫面外時，話還是看得到
    const on = v3.z < 1 && Math.abs(v3.x) < 1.1 && Math.abs(v3.y) < 1.1 && d < 16; a.tag.style.display = on ? '' : 'none'; if (!on) continue;
    a.tag.style.transform = `translate(-50%,-100%) translate(${((v3.x + 1) / 2 * innerWidth).toFixed(1)}px,${((1 - v3.y) / 2 * innerHeight).toFixed(1)}px)`; a.tag.style.zIndex = 1000 - Math.round(d * 10);
    const [i, b, s] = a.tag.children, e = a.say && now < a.say.u ? a.say.t : a.s.em && now - a.s.em[1] < 3500 && now >= a.s.em[1] - 5000 ? EMOTES[a.s.em[0]] : '', t = a.self || d > 9 ? '' : statusOf(a, a.pr);
    if (i.textContent !== e) i.textContent = e; if (b.textContent !== a.s.n) b.textContent = a.s.n; if (s.textContent !== t) s.textContent = t;
  }
}
let last = performance.now(), acc = 0, fN = 0, fT = 0;
function frame(t) {
  requestAnimationFrame(frame); if (low && t - last < 31) return;
  const raw = (t - last) / 1000, dt = Math.min(0.1, raw); last = t; const now = simulate(dt); hud(now); camera(dt); renderer.render(scene, cam); tags(now);
  if (opt.q === 'auto' && !opt.slow && mode !== 'enter' && !document.hidden && raw < 0.5) { fT += raw; if (++fN >= 150) { if (fN / fT < 38) { opt.slow = true; store.set('opt', opt); quality(); toast('畫面有點慢，已切換成省效能畫質'); } fN = fT = 0; } }
}
setInterval(() => { if (document.hidden) { const n = performance.now(); let d = Math.min(5, (n - last) / 1000); last = n; while (d > 0) { simulate(Math.min(0.1, d)); d -= 0.1; } } }, 1000);   // 切到別的分頁時，角色照樣走
document.addEventListener('visibilitychange', () => { last = performance.now(); if (!document.hidden && mode === 'work') lock(true); });
addEventListener('resize', () => { size(); measure(); });
new ResizeObserver(measure).observe($('#sheet'));
emoText(); quality(); view('enter'); head(); measure(); cv.ox = inset[0]; cv.oy = inset[1]; cv.tx = self.x; cv.tz = self.z; self.r = 0.45; requestAnimationFrame(frame);
if (NODRAW) setInterval(() => { document.title = '測試 ' + JSON.stringify([...actors].filter(([, a]) => a !== self).map(([k, a]) => [k.slice(-6), a.s.n, a.s.act, a.s.mv, a.s.kg, a.s.cn, +a.s.x?.toFixed?.(1), +a.s.z?.toFixed?.(1)])); }, 1000);
if (location.hash === '#test') Object.assign(window, { gym: { self, actors, act, go, form, opt, goal: (g) => Object.assign(goal, g), cv, camera_, get net() { return net; }, STATIONS, MOVES, parse, get mode() { return mode; }, get plan() { return plan; }, get log() { return log; }, renderer, travel, begin, route } });
