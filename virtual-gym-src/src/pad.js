// 藍牙跑步機：只讀時速、坡度、步數，不送任何控制跑帶的指令。
// 先試標準格式（FTMS），再試 FitShow 自己的格式，最後試跑步感測器（RSC）
const FTMS = 0x1826, RSC = 0x1814, FS = 0xfff0, OPT = [FTMS, RSC, FS], wait = (ms) => new Promise((r) => setTimeout(r, ms));
export const canBle = () => !!navigator.bluetooth?.requestDevice;
export function readFtms(d) {                            // Treadmill Data 0x2ACD
  if (d.byteLength < 4) return null; const f = d.getUint16(0, true); let i = 2; const o = {}; if (!(f & 1)) { o.v = d.getUint16(i, true) / 100; i += 2; }
  if (f & 2) i += 2; if (f & 4) i += 3; if (f & 8 && d.byteLength >= i + 2) o.up = d.getInt16(i, true) / 10; return o;
}
export function readFit(d) {                             // 02 51 狀態 時速×10 坡度 秒 距離 熱量 步數 心率 段落 檢查碼 03
  const n = d.byteLength; if (n < 5 || d.getUint8(0) !== 2 || d.getUint8(n - 1) !== 3) return null; let x = 0; for (let i = 1; i < n - 2; i++) x ^= d.getUint8(i); if (x !== d.getUint8(n - 2) || d.getUint8(1) !== 0x51) return null;
  const s = d.getUint8(2); if (n < 16) return s === 3 ? null : { v: 0 }; return { v: s === 3 ? d.getUint8(3) / 10 : 0, up: d.getInt8(4), st: d.getUint16(11, true) };
}
export function readRsc(d) { if (d.byteLength < 4) return null; const c = d.getUint8(3); return { v: d.getUint16(1, true) / 256 * 3.6, spm: c && c < 120 ? c * 2 : c }; }   // 步頻有的裝置送單腳，有的送雙腳
export class Pad {
  constructor(on) { this.on = on; this.state = 'off'; this.text = ''; this.v = 0; this.up = null; this.spm = 0; this.at = 0; this.sec = this.km = this.steps = 0; this.st = null; }
  set(s, t = '') { this.state = s; this.text = t; this.on(s, t); }
  get speed() { return this.state === 'on' && Date.now() - this.at < 6000 ? this.v : 0; }
  async pick(all) {                                      // 一定要由使用者按按鈕才能叫出瀏覽器的裝置清單
    if (!canBle()) return this.set('error', '這個瀏覽器不能連藍牙'); let d;
    try { d = await navigator.bluetooth.requestDevice(all ? { acceptAllDevices: true, optionalServices: OPT } : { filters: [...OPT.map((s) => ({ services: [s] })), ...['FS-', 'BGYM', 'DD0', 'FitShow'].map((namePrefix) => ({ namePrefix }))], optionalServices: OPT }); }
    catch (e) { return e.name === 'NotFoundError' ? this.set(this.state === 'on' ? 'on' : 'off') : this.set('error', e.name === 'SecurityError' || e.name === 'NotAllowedError' ? '瀏覽器沒有藍牙權限，請到系統設定開啟' : '藍牙沒有開啟，或這台裝置不支援'); }
    this.close(); const run = this.run; this.dev = d; d.addEventListener('gattserverdisconnected', () => run === this.run && this.state === 'on' && this.again(run)); await this.link(run);
  }
  async link(run, quiet) {
    if (!quiet) this.set('load', '連線中');
    try {
      const g = await this.dev.gatt.connect(), s = {}; if (run !== this.run) return; clearInterval(this.poll); this.ftms = 0;
      for (const id of OPT) s[id] = await g.getPrimaryService(id).catch(() => null);
      const hear = async (sv, ch, read, k) => { const c = await sv.getCharacteristic(ch); c.addEventListener('characteristicvaluechanged', (e) => run === this.run && this.got(read(e.target.value), k)); await c.startNotifications(); return true; };
      let ok = false; if (s[FTMS]) ok = await hear(s[FTMS], 0x2acd, readFtms, 'ftms').catch(() => false);
      if (s[FS]) { const w = await s[FS].getCharacteristic(0xfff2).catch(() => null); if (w && await hear(s[FS], 0xfff1, readFit, 'fit').catch(() => false)) { ok = true; const ask = new Uint8Array([2, 0x51, 0x51, 3]); this.poll = setInterval(() => { if (run !== this.run || Date.now() - this.ftms < 3000 || this.asking) return; this.asking = true; (w.properties.writeWithoutResponse ? w.writeValueWithoutResponse(ask) : w.writeValueWithResponse(ask)).catch(() => {}).finally(() => { this.asking = false; }); }, 700); } }   // 只問「現在狀態」
      if (!ok && s[RSC]) ok = await hear(s[RSC], 0x2a53, readRsc, 'rsc').catch(() => false);
      if (run !== this.run) return; if (!ok) { this.close(); return this.set('error', '連上了，但這台沒有提供時速資料'); } this.name = this.dev.name || '跑步機'; this.set('on');
    } catch (e) { if (run !== this.run) return; if (quiet) throw e; this.close(); this.set('error', '連不上。先關掉 FitShow、Zwift 這類 App，跑步機重新開機，再試一次'); }
  }
  async again(run) { this.v = 0; this.set('load', '斷線了，重新連線中'); for (let i = 0; i < 6; i++) { await wait(1000 + i * 1000); if (run !== this.run) return; try { await this.link(run, true); if (this.state !== 'load') return; } catch { /* 再試 */ } } if (run === this.run) { this.close(); this.set('error', '跑步機斷線了'); } }
  got(o, k) {                                            // 在這裡累計，切到別的分頁也不會漏
    if (!o || o.v === undefined) return; const n = Date.now(); if (k === 'ftms') this.ftms = n; else if (k === 'fit' && n - this.ftms < 3000) return; const dt = Math.min(5, (n - this.at) / 1000);
    if (this.at && this.v > 0 && o.v > 0) { this.sec += dt; this.km += (this.v + o.v) / 2 * dt / 3600; if (this.spm && !o.st) this.steps += this.spm / 60 * dt; }
    if (o.st !== undefined) { if (this.st !== null && o.st >= this.st && o.st - this.st < 100) this.steps += o.st - this.st; this.st = o.st; }
    this.v = Math.min(30, o.v); if (o.up !== undefined) this.up = Math.abs(o.up) < 50 ? o.up : null; this.spm = o.spm || 0; this.at = n;
  }
  close() { this.run = (this.run || 0) + 1; clearInterval(this.poll); this.asking = false; this.v = 0; this.at = 0; this.st = null; this.up = null; try { this.dev?.gatt.disconnect(); } catch { /* 已經斷了 */ } if (this.state !== 'off') this.set('off'); }
}
