// 藍牙跑步機：只讀時速、坡度、步數，不送任何控制跑帶的指令。
// 先試標準格式（FTMS），再試 FitShow 自己的格式，最後試跑步感測器（RSC）
export const VER = '1226-5';                             // 檢查資料裡會寫，才知道對方用的是不是新版
const FTMS = 0x1826, RSC = 0x1814, FS = 0xfff0, ASK = [FTMS, RSC, FS],
  // 瀏覽器只讓網頁看事先列出的服務，所以常見的都列上，查問題時才看得到
  OPT = [...ASK, 0x1800, 0x180a, 0x180d, 0x180f, 0x1816, 0x1818, 0xffe0, 0xffe5, 0xfe00, 0xae00, 0xae30, 0xaf00, 0xfee7, 0xfd00, 0xfba0, '6e400001-b5a3-f393-e0a9-e50e24dcca9e', '49535343-fe7d-4ae5-8fa9-9fafd205e455'],
  short = (u) => (/^0000....-0000-1000-8000-00805f9b34fb$/.test(u) ? u.slice(4, 8) : u), wait = (ms) => new Promise((r) => setTimeout(r, ms));
export const canBle = () => !!navigator.bluetooth?.requestDevice;
export function readFtms(d) {                            // Treadmill Data 0x2ACD
  if (d.byteLength < 4) return null; const f = d.getUint16(0, true); let i = 2; const o = {}; if (!(f & 1)) { o.v = d.getUint16(i, true) / 100; i += 2; }
  if (f & 2) i += 2; if (f & 4) i += 3; if (f & 8 && d.byteLength >= i + 2) o.up = d.getInt16(i, true) / 10; return o;
}
const readBike = (d) => (d.byteLength >= 4 && !(d.getUint16(0, true) & 1) ? { v: d.getUint16(2, true) / 100 } : null), readCross = (d) => (d.byteLength >= 5 && !(d.getUint8(0) & 1) ? { v: d.getUint16(3, true) / 100 } : null);   // 有些機器誤報成飛輪或滑步機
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
    try { d = await navigator.bluetooth.requestDevice(all ? { acceptAllDevices: true, optionalServices: OPT } : { filters: [...ASK.map((s) => ({ services: [s] })), ...['FS-', 'BGYM-'].map((namePrefix) => ({ namePrefix }))], optionalServices: OPT }); }
    catch (e) { return e.name === 'NotFoundError' ? this.set(this.state === 'on' ? 'on' : 'off') : this.set('error', e.name === 'SecurityError' || e.name === 'NotAllowedError' ? '瀏覽器沒有藍牙權限，請到系統設定開啟' : '藍牙沒有開啟，或這台裝置不支援'); }
    this.close(); this.report = ''; const run = this.run; this.dev = d; d.addEventListener('gattserverdisconnected', () => { if (run !== this.run) return; this.lost = Date.now(); if (this.state === 'on') this.again(run); }); await this.link(run);
  }
  async link(run, quiet) {
    if (!quiet) this.set('load', '連線中'); let why = '';
    try {
      const log = []; this.report = '';
      for (let n = 0; n < 5; n++) {                      // Windows 常常第一次連不上，或剛連上就斷：完全斷開、等久一點再連
        if (n) { try { this.dev.gatt.disconnect(); } catch { /* 沒連著 */ } if (!quiet) this.set('load', `連線中，第 ${n + 1} 次`); await wait(700 + n * 800); } if (run !== this.run) return; let g; const t = Date.now(); this.lost = 0; const sec = (x = Date.now()) => ((x - t) / 1000).toFixed(1);   // 有的一連上就要馬上讀，不然會被切斷；有的要等一下。輪流試
        try { g = await this.dev.gatt.connect(); if (n % 2) await wait(500); } catch (e) { why = `${e.name}：${e.message}`; log.push(`第 ${n + 1} 次 ${sec()} 秒，連線失敗，${why}`); continue; } if (run !== this.run) return;
        const ok = await this.listen(run, g).catch((e) => { why = `${e.name}：${e.message}`; return false; }); if (run !== this.run) return; log.push(`第 ${n + 1} 次 ${sec()} 秒，連上了，${ok ? '有時速資料' : `沒有時速資料，${why || '沒有錯誤訊息'}`}${this.lost ? `（${sec(this.lost)} 秒時被斷線）` : ''}`); if (ok) { this.name = this.dev.name || '跑步機'; this.report = `版本 ${VER}\n裝置：${this.name}\n${log.join('\n')}`; this.set('on'); return; }
      }
      if (quiet) throw new Error(why); if (!this.dev.gatt.connected) { this.report = `版本 ${VER}\n裝置：${this.dev.name || '沒有名稱'}\n${log.join('\n')}\n${navigator.userAgent}`; throw new Error(why); }
      this.set('load', '沒收到時速，檢查這台提供哪些資料'); const k = await this.scan(this.dev.gatt, 5000, log.join('\n')); if (run !== this.run) return; const m = k ? '連上了，但沒有找到時速資料。請把下面的檢查資料貼給開發者' : '這個裝置沒有運動資料，可能是跑步機的藍牙喇叭。請改選另一個'; this.close(); this.set('error', m);
    } catch (e) { if (run !== this.run) return; if (quiet) throw e; this.close(); this.set('error', '一直連不上。照下面的步驟檢查後再試一次'); }
  }
  async listen(run, g) {
    const s = {}; clearInterval(this.poll); this.asking = false; this.ftms = 0;
    const hear = async (sv, ch, read, k) => { const c = await sv.getCharacteristic(ch); c.addEventListener('characteristicvaluechanged', (e) => run === this.run && this.got(read(e.target.value), k)); await c.startNotifications(); return true; };
    let ok = false; s[FTMS] = await g.getPrimaryService(FTMS).catch((e) => { if (e.name === 'NetworkError' || !g.connected) throw e; return null; }); if (s[FTMS] && await hear(s[FTMS], 0x2acd, readFtms, 'ftms').catch((e) => { if (!g.connected) throw e; return false; })) return true;   // 標準格式讀到就直接用，不再多問，越快越不會斷
    for (const id of [RSC, FS, 0xffe0, 0xae00]) s[id] = await g.getPrimaryService(id).catch((e) => { if (e.name === 'NetworkError' || !g.connected) throw e; return null; });   // 斷線不能當成「沒有這個服務」
    if (s[FTMS]) for (const [ch, f] of [[0x2ad2, readBike], [0x2ace, readCross]]) if (!ok) ok = await hear(s[FTMS], ch, f, 'ftms').catch(() => false);
    for (const [sv, out, inn] of [[FS, 0xfff2, 0xfff1], [0xffe0, 0xffe1, 0xffe4], [0xae00, 0xae01, 0xae02]]) {   // FitShow 格式。後兩種別的廠商也在用，名稱對才問
      if (!s[sv] || this.poll && s[FS] && sv !== FS || (sv !== FS && !/^(FS-|SW|BGYM)/i.test(this.dev.name || ''))) continue; const w = await s[sv].getCharacteristic(out).catch(() => null);
      if (!w || !await hear(s[sv], inn, readFit, 'fit').catch(() => false)) continue; ok = true; const ask = new Uint8Array([2, 0x51, 0x51, 3]);   // 只問「現在狀態」
      clearInterval(this.poll); this.poll = setInterval(() => { if (run !== this.run || Date.now() - this.ftms < 3000 || this.asking) return; this.asking = true; (w.properties.writeWithoutResponse ? w.writeValueWithoutResponse(ask) : w.writeValueWithResponse(ask)).catch(() => {}).finally(() => { this.asking = false; }); }, 700);
    }
    if (!ok && s[RSC]) ok = await hear(s[RSC], 0x2a53, readRsc, 'rsc').catch(() => false); return ok;
  }
  async scan(g, ms, why = '') {                          // 列出服務和收到的原始資料，給人貼出來查問題。只聽不寫
    const L = [`版本 ${VER}`, `裝置：${this.dev.name || '沒有名稱'}`], raw = {}, sv = await g.getPrimaryServices().catch((e) => { why = why || e.message; return []; }); let real = 0;
    for (const s of sv) { const u = short(s.uuid); if (!['1800', '1801', '180a', '180f'].includes(u)) real++; const cs = await s.getCharacteristics().catch(() => []); L.push(`${u}：${cs.map((c) => { const p = c.properties; return short(c.uuid) + (p.notify || p.indicate ? '聽' : '') + (p.write || p.writeWithoutResponse ? '寫' : '') + (p.read ? '讀' : ''); }).join('、')}`);
      if (ms) for (const c of cs) if (c.properties.notify) { const k = `${u}/${short(c.uuid)}`; c.addEventListener('characteristicvaluechanged', (e) => { const l = raw[k] ??= []; if (l.length < 3) l.push([...new Uint8Array(e.target.value.buffer)].map((x) => x.toString(16).padStart(2, '0')).join(' ')); }); await c.startNotifications().catch(() => {}); } }
    if (ms) await wait(ms); for (const k in raw) L.push(`${k} 收到 ${raw[k].join(' | ')}`); if (!sv.length) L.push('沒有看得到的服務'); if (why) L.push(`訊息：${why}`); this.report = L.join('\n'); return real;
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
