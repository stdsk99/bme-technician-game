// จุดเริ่มของเกม: โหลดข้อมูลบันทึก ฉาก 3 มิติ เสียง และหน้าจอ
import { loadSave, storeSave, clearSave } from './core/storage.js?v=4';
import { Screens } from './ui/screens.js?v=4';
import { DEPARTMENTS } from './data/departments.js?v=4';

const MUTE_KEY = 'bme-oncall-muted';
const LOW_KEY = 'bme-oncall-low';
let ctx = null;
const getFlag = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const setFlag = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* ไม่มีที่เก็บก็ข้ามไป */ } };

const small = Math.min(window.innerWidth, window.innerHeight) < 600;
const lowPref = getFlag(LOW_KEY);

const app = {
  save: loadSave(),
  muted: getFlag(MUTE_KEY) === '1',
  lowQuality: lowPref == null ? small : lowPref === '1',
  persist() { storeSave(this.save); },
  reset() { this.save = clearSave(); },
  toggleMute() { this.muted = !this.muted; setFlag(MUTE_KEY, this.muted ? '1' : '0'); },
  setLowQuality(on) { this.lowQuality = on; setFlag(LOW_KEY, on ? '1' : '0'); },
  // เสียงสั้น ๆ สร้างด้วย Web Audio (ไม่มีไฟล์เสียง)
  sound(kind) {
    if (this.muted) return;
    try {
      ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
      const seq = { ok: [660, 880], bad: [220, 180], tap: [520], alarm: [880, 660, 880, 660], win: [523, 659, 784, 1047] }[kind] || [440];
      seq.forEach((f, i) => {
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
    const { World } = await import('./render/world.js?v=4');
    world = World.create(document.getElementById('view'), {
      low: app.lowQuality, depts: DEPARTMENTS, labelLayer: document.getElementById('labels'),
    });
  } catch (e) {
    console.warn('โหลดฉาก 3 มิติไม่ได้ ใช้ภาพแบนแทน', e);
  }
  const screens = new Screens(document.getElementById('app'), app, world);
  screens.home();
  window.__bme = { app, screens, world }; // สำหรับทดสอบ
}
start();
