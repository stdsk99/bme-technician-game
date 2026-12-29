// บันทึกความคืบหน้าในเบราว์เซอร์ (localStorage) — ไม่มีการส่งข้อมูลออกนอกเครื่อง
import { newSave, parseSave } from './engine.js?v=5';

const KEY = 'bme-oncall-save-v1';

export function loadSave() {
  try {
    const t = localStorage.getItem(KEY);
    return t ? parseSave(t) : newSave();
  } catch (e) {
    return newSave();
  }
}

export function storeSave(save) {
  try { localStorage.setItem(KEY, JSON.stringify(save)); return true; } catch (e) { return false; }
}

export function clearSave() {
  try { localStorage.removeItem(KEY); } catch (e) { /* ไม่มีที่เก็บก็ข้ามไป */ }
  return newSave();
}
