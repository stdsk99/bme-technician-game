// จุดเริ่มของเกม: โหลดข้อมูลบันทึก ฉาก 3 มิติ เสียง และหน้าจอ
import { loadSave, storeSave, clearSave } from './core/storage.js?v=6';
import { Screens } from './ui/screens.js?v=6';
import { DEPARTMENTS } from './data/departments.js?v=6';

const MUTE_KEY = 'bme-oncall-muted';
const LOW_KEY = 'bme-oncall-low';
let ctx = null;
const getFlag = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const setFlag = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* ไม่มีที่เก็บก็ข้ามไป */ } };

// เลือกคุณภาพภาพอัตโนมัติ: เครื่องที่หน่วยความจำหรือหน่วยประมวลผลน้อย ใช้แบบประหยัด
// ระหว่างเล่น ถ้าภาพกระตุก ฉากจะลดคุณภาพเอง และจำไว้ใช้ครั้งต่อไป
// ?q=high หรือ ?q=low ในที่อยู่เว็บ บังคับคุณภาพได้ (ใช้ทดสอบ)
const q = new URLSearchParams(window.location.search).get('q');
const weak = (navigator.deviceMemory && navigator.deviceMemory <= 3) || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4);
const lowPref = q === 'high' ? '0' : q === 'low' ? '1' : getFlag(LOW_KEY);

const app = {
  save: loadSave(),
  muted: getFlag(MUTE_KEY) === '1',
  lowQuality: lowPref == null ? !!weak : lowPref === '1',
  autoQuality: lowPref == null,
  persist() { storeSave(this.save); },
  reset() { this.save = clearSave(); },
  toggleMute() { this.muted = !this.muted; setFlag(MUTE_KEY, this.muted ? '1' : '0'); },
  setLowQuality(on) { this.lowQuality = on; this.autoQuality = false; setFlag(LOW_KEY, on ? '1' : '0'); },
  // เสียงสั้น ๆ สร้างด้วย Web Audio (ไม่มีไฟล์เสียง)
  sound(kind) {
    if (this.muted) return;
    try {
      ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
      if (kind === 'hiss') {
        // เสียงลมรั่ว: เสียงซ่ากรองให้เหลือย่านเสียงสูง
        const len = Math.floor(ctx.sampleRate * 0.9);
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.sin((i / len) * Math.PI);
        const src = ctx.createBufferSource(); src.buffer = buf;
        const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 4200; f.Q.value = 0.8;
        const g = ctx.createGain(); g.gain.value = 0.18;
        src.connect(f).connect(g).connect(ctx.destination);
        src.start();
        return;
      }
      const seq = { ok: [660, 880], bad: [220, 180], tap: [520], alarm: [880, 660, 880, 660], win: [523, 659, 784, 1047], beep: [1200, 0, 1200] }[kind] || [440];
      seq.forEach((f, i) => {
        if (!f) return;
        const o = ctx.createOscillator(); const g = ctx.createGain();
        o.type = kind === 'alarm' ? 'square' : 'sine';
        o.frequency.value = f;
        const t = ctx.currentTime + i * 0.11;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.12, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
        o.connect(g).connect(ctx.destination);
        o.start(t); o.stop(t + 0.12);
      });
    } catch (e) { /* เบราว์เซอร์ไม่รองรับเสียง */ }
  },
};

async function start() {
  let world = null;
  try {
    const { World } = await import('./render/world.js?v=6');
    world = World.create(document.getElementById('view'), {
      low: app.lowQuality, depts: DEPARTMENTS, labelLayer: document.getElementById('labels'), autoLow: q !== 'high',
    });
    // ฉากลดคุณภาพเองเพราะภาพกระตุก: จำไว้ใช้แบบประหยัดตั้งแต่เปิดเกมครั้งต่อไป (ถ้าผู้เล่นยังไม่ได้เลือกเอง)
    if (world) world.on('quality', () => { if (app.autoQuality) { app.lowQuality = true; setFlag(LOW_KEY, '1'); } });
  } catch (e) {
    console.warn('โหลดฉาก 3 มิติไม่ได้ ใช้ภาพแบนแทน', e);
  }
  const screens = new Screens(document.getElementById('app'), app, world);
  screens.home();
  window.__bme = { app, screens, world }; // สำหรับทดสอบ
}
start();
