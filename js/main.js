// จุดเริ่มของเกม: โหลดข้อมูลบันทึก เสียง และหน้าจอ
import { loadSave, storeSave, clearSave } from './core/storage.js';
import { Screens } from './ui/screens.js';

const MUTE_KEY = 'bme-oncall-muted';
let ctx = null;

const app = {
  save: loadSave(),
  muted: (() => { try { return localStorage.getItem(MUTE_KEY) === '1'; } catch (e) { return false; } })(),
  persist() { storeSave(this.save); },
  reset() { this.save = clearSave(); },
  toggleMute() {
    this.muted = !this.muted;
    try { localStorage.setItem(MUTE_KEY, this.muted ? '1' : '0'); } catch (e) { /* ข้าม */ }
  },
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

const screens = new Screens(document.getElementById('app'), app);
screens.home();
window.__bme = { app, screens }; // สำหรับทดสอบ
