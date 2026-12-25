// 音效和語音。音效在第一次點擊時算好存起來，播放時只是放一小段聲音，不佔畫面效能；語音用裝置內建的朗讀
let ac = null, bank = null;
const RATE = 22050;
function bake() {                                        // 用幾個不成比例的頻率疊出金屬聲，低頻下滑做出落地聲
  const make = (sec, f) => { const b = ac.createBuffer(1, Math.round(sec * RATE), RATE), d = b.getChannelData(0); let lp = 0; for (let i = 0; i < d.length; i++) { const t = i / RATE; lp += (Math.random() * 2 - 1 - lp) * 0.18; d[i] = f(t, Math.random() * 2 - 1, lp); } return b; };
  const ring = (t, fs, k) => fs.reduce((s, f, i) => s + Math.sin(6.2832 * f * t) * Math.exp(-t * k * (1 + i * 0.5)), 0) / fs.length, thud = (t, a, b, k) => Math.sin(6.2832 * (b * t + (a - b) * (1 - Math.exp(-t * 18)) / 18)) * Math.exp(-t * k);
  const late = (t, d, f) => (t > d ? f(t - d) : 0);
  return {
    plate: make(0.9, (t, n, l) => 0.75 * ring(t, [523, 1187, 1861, 2903, 4127], 6) + 0.5 * thud(t, 150, 55, 14) + 0.25 * n * Math.exp(-t * 60) + late(t, 0.13, (u) => 0.35 * ring(u, [611, 1301, 2210], 10))),
    crash: make(1.3, (t, n, l) => 0.8 * ring(t, [431, 977, 1523, 2417, 3767], 4) + 0.9 * thud(t, 130, 42, 9) + 0.4 * l * Math.exp(-t * 16) + late(t, 0.16, (u) => 0.55 * ring(u, [487, 1103, 1999], 7)) + late(t, 0.31, (u) => 0.3 * ring(u, [541, 1213, 2311], 10))),
    bell: make(0.6, (t, n, l) => 0.95 * thud(t, 140, 48, 11) + 0.6 * l * Math.exp(-t * 26) + 0.14 * ring(t, [690, 1490], 14)),
    bells: make(0.6, (t, n, l) => 0.7 * thud(t, 170, 62, 16) + 0.3 * ring(t, [820, 1740, 2630], 15) + late(t, 0.09, (u) => 0.55 * thud(u, 170, 62, 16) + 0.25 * ring(u, [870, 1810], 15))),
    clap: make(1.1, (t, n) => { let s = 0; for (let i = 0; i < 6; i++) s += late(t, i * 0.17, (u) => n * Math.exp(-u * 75)); return s * 0.55; }),
    whistle: make(0.45, (t) => 0.35 * Math.sin(6.2832 * 2350 * t + 5 * Math.sin(6.2832 * 32 * t)) * Math.min(1, t * 60) * Math.min(1, (0.45 - t) * 25)),
  };
}
export function wake() { try { ac ??= new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); bank ??= bake(); } catch { /* 沒有聲音也能用 */ } }
export function beep(f, d = 0.09) { if (!ac) return; const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime; o.frequency.value = f; g.gain.setValueAtTime(0.12, t); g.gain.exponentialRampToValueAtTime(0.001, t + d); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + d); }
let busy = 0, last = 0;
export function play(name, vol = 0.5, other = false) {   // 同時最多 4 個聲音；別人的聲音再隔開一點
  if (!ac || !bank || ac.state !== 'running' || busy >= 4 || vol < 0.02 || (other && ac.currentTime - last < 0.35)) return; last = ac.currentTime;
  const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = bank[name]; s.playbackRate.value = 0.94 + Math.random() * 0.12; g.gain.value = vol; s.connect(g).connect(ac.destination); busy++; s.onended = () => { busy--; }; s.start();
}
// 一次只有一個人說話：重要的（報數、教練）可以打斷不重要的，不排隊，才不會越講越慢
let now = null, ready = false; const syn = window.speechSynthesis;
const voices = () => (syn?.getVoices() || []).filter((v) => /^(zh|cmn)[-_](TW|Hant)/i.test(v.lang));
export function unlock() { if (ready || !syn) return; ready = true; try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; u.lang = 'zh-TW'; syn.speak(u); } catch { /* 沒有朗讀功能 */ } }
export function say(text, { pri = 1, pitch = 1, rate = 1.1, vol = 1, voice = 0 } = {}) {
  if (!syn || !text) return false; const t = Date.now(); if (now && t < now.end && now.pri > pri) return false; if (now && t < now.end && now.pri === pri && pri < 3) return false;
  const u = new SpeechSynthesisUtterance(String(text)), v = voices(); u.lang = 'zh-TW'; if (v.length) u.voice = v[voice % v.length]; Object.assign(u, { pitch, rate, volume: vol });
  if (syn.speaking || syn.pending) syn.cancel(); const me = now = { pri, end: t + 900 + String(text).length * 330 / rate }; u.onend = u.onerror = () => { if (now === me) now = null; }; syn.speak(u); return true;
}
export const quiet = () => { now = null; syn?.cancel(); };
