import { Counter } from './count.js';
import { Stepper } from './steps.js';
const LINES = [[11, 12], [11, 23], [12, 24], [23, 24], [11, 13], [13, 15], [12, 14], [14, 16], [23, 25], [25, 27], [24, 26], [26, 28]];
// 攝影機：開啟、把畫面交給背景執行緒、收回骨架
export class Cam {
  constructor(onState) { this.state = 'off'; this.text = ''; this.onState = onState; this.box = document.createElement('div'); this.box.className = 'cam'; this.box.innerHTML = '<video muted playsinline></video><canvas></canvas><p></p>'; [this.video, this.cv, this.msg] = this.box.children; this.counter = null; this.seen = 0; }
  set(s, t = '') { this.state = s; this.text = t; this.say(t); this.onState(s, t); }
  say(t) { if (this.msg.textContent !== t) this.msg.textContent = t; this.msg.hidden = !t; }
  async start() {
    if (this.state === 'on' || this.state === 'load') return; const run = this.run = (this.run || 0) + 1; this.set('load', '開啟攝影機');
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error(), { name: 'Unsupported' });
      const st = await navigator.mediaDevices.getUserMedia({ audio: false, video: { ...(matchMedia('(pointer:coarse)').matches ? { width: { ideal: 640 }, height: { ideal: 480 } } : { width: { ideal: 1280 }, height: { ideal: 720 } }), frameRate: { ideal: 30 }, facingMode: 'user' } });
      if (run !== this.run) return st.getTracks().forEach((t) => t.stop());
      this.st = st; const track = st.getVideoTracks()[0]; track.addEventListener('ended', () => run === this.run && this.fail('攝影機中斷了')); this.video.srcObject = st; this.video.play().catch(() => {});
      this.set('load', '載入辨識功能，第一次約 9 MB'); await this.worker(); if (run !== this.run) return; if (this.gap) this.w.postMessage({ t: 'gap', v: this.gap }); this.set('on');
      if (window.MediaStreamTrackProcessor) { this.clone = track.clone(); const r = new MediaStreamTrackProcessor({ track: this.clone, maxBufferSize: 1 }).readable; this.w.postMessage({ t: 'stream', s: r }, [r]); }
      else this.pump(run);
    } catch (e) { if (run === this.run) this.fail(e.name === 'NotAllowedError' ? '沒有攝影機權限。到網址列旁邊的設定允許攝影機，再試一次' : e.name === 'NotFoundError' ? '找不到攝影機' : e.name === 'NotReadableError' ? '攝影機被其他程式占用' : e.name === 'Unsupported' ? '這個瀏覽器不能在這裡開攝影機' : `啟動失敗：${e.message || e}`); }
  }
  worker() {
    return this.ready ??= new Promise((ok, no) => {
      const w = this.w = new Worker(URL.createObjectURL(new Blob([__WORKER__], { type: 'text/javascript' }))), bad = (m) => { w.terminate(); this.ready = this.w = null; no(new Error(m)); if (this.state === 'on') this.fail(m); };
      w.onerror = (e) => bad(e.message || '辨識功能沒有啟動'); w.onmessage = ({ data: m }) => { if (m.t === 'ready') ok(); else if (m.t === 'err') bad(/fetch|importScripts|network|NetworkError/i.test(m.m) ? '下載辨識功能失敗，請檢查網路' : m.m); else { this.busy = false; if (this.state === 'on') this.got(m); } }; w.postMessage({ t: 'init' });
    });
  }
  async pump(run) {                                      // Safari、Firefox 走這條
    while (run === this.run && this.state === 'on') { if (!this.busy && this.video.readyState >= 2) { this.busy = true; try { const f = await createImageBitmap(this.video); this.w.postMessage({ t: 'frame', f, at: performance.now() }, [f]); } catch { this.busy = false; } } await new Promise((r) => setTimeout(r, (this.gap || 70) + 5)); }
  }
  got({ p, at, asp, ms }) {
    this.ms = ms; this.at = Date.now(); if (p) this.seen = this.at; const c = this.counter; if (c) c.asp = asp; const hit = c?.push(p, at), g = this.cv.getContext('2d'), H = 240, W = Math.round(H * asp); if (this.cv.width !== W) { this.cv.width = W; this.cv.height = H; } g.clearRect(0, 0, W, H);
    this.box.style.aspectRatio = asp;
    if (p) { g.lineWidth = 5; g.lineCap = 'round'; g.strokeStyle = !c ? '#7be0a5' : c && !c.warn && (c.live || !/再靠近|會出鏡/.test(c.hint)) ? '#7be0a5' : '#ffd27a'; g.beginPath(); for (const [a, b] of LINES) if (p[a * 3 + 2] > 0.45 && p[b * 3 + 2] > 0.45) { g.moveTo(p[a * 3] * H, p[a * 3 + 1] * H); g.lineTo(p[b * 3] * H, p[b * 3 + 1] * H); } g.stroke(); }
    const tip = this.onPose?.(p, at); this.say(c ? c.warn || (c.live ? '' : c.hint) : tip ?? (p ? '' : '看不到人')); if (hit && c.live) this.onRep?.(c.n);
  }
  count(m, side, goal) { this.counter = !m ? null : m.load === 'time' ? new Stepper() : new Counter(m, side, goal); this.pace(m?.load === 'time' ? 58 : 70); }
  pace(v) { if (this.gap === v) return; this.gap = v; this.w?.postMessage({ t: 'gap', v }); }   // 幾毫秒看一張：抓步伐時密一點，抓穩後放鬆省電
  stop() { this.run = (this.run || 0) + 1; for (const s of [this.st, this.clone]) (s?.getTracks?.() || (s ? [s] : [])).forEach((t) => t.stop()); this.st = this.clone = null; this.video.srcObject = null; this.counter = null; if (this.state !== 'off') this.set('off'); }
  fail(t) { this.stop(); this.set('error', t); }
}
