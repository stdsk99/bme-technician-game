// เครื่องคำนวณของเกม: ไม่แตะหน้าจอ จึงทดสอบแยกได้ด้วย node --test
import { JOBS, LEVELS } from '../data/jobs.js?v=3';
import { EVENTS } from '../data/events.js?v=3';
import { DEVICES } from '../data/devices.js?v=3';
import { DEPARTMENTS } from '../data/departments.js?v=3';
import { STAGES } from '../data/stages.js?v=3';

export const SAVE_VERSION = 1;
export const WRONG_INSPECT_PENALTY = 5; // วินาที ต่อการกดชิ้นส่วนที่ปกติ (นับครั้งเดียวต่อชิ้น)

export const DIFFICULTY = {
  easy:   { id: 'easy',   name: 'ง่าย',  timeMul: null, eventChance: 0.25, note: 'ไม่จับเวลา มีปุ่มคำใบ้' },
  normal: { id: 'normal', name: 'ปกติ', timeMul: 1,    eventChance: 0.4,  note: 'จับเวลาตามงาน' },
  hard:   { id: 'hard',   name: 'ยาก',  timeMul: 0.7,  eventChance: 0.7,  note: 'เวลาน้อยลง เหตุการณ์สุ่มบ่อยขึ้น' },
};

export const RANKS = [
  { min: 0,  name: 'ช่างฝึกหัด ขั้นต้น' },
  { min: 15, name: 'ช่างฝึกหัด ขั้นกลาง' },
  { min: 35, name: 'ช่างฝึกหัด ขั้นสูง' },
  { min: 60, name: 'พร้อมสอบเป็นช่างประจำ' },
];

export function jobById(id) { return JOBS.find((j) => j.id === id) || null; }

// ---------------- ข้อมูลบันทึก ----------------
export function newSave() {
  return {
    version: SAVE_VERSION,
    money: 0,
    rep: 0,
    best: {},        // jobId -> ดาวสูงสุด (0-3)
    log: [],         // ประวัติการทำงานแต่ละครั้ง
    settings: { difficulty: 'normal', teacher: false },
  };
}

export function parseSave(text) {
  try {
    const d = JSON.parse(text);
    if (!d || d.version !== SAVE_VERSION) return newSave();
    const s = newSave();
    s.money = Number.isFinite(d.money) ? d.money : 0;
    s.rep = Number.isFinite(d.rep) ? Math.max(0, d.rep) : 0;
    if (d.best && typeof d.best === 'object') {
      for (const [k, v] of Object.entries(d.best)) if (jobById(k) && Number.isInteger(v)) s.best[k] = Math.max(0, Math.min(3, v));
    }
    if (Array.isArray(d.log)) s.log = d.log.slice(-200);
    if (d.settings) {
      if (DIFFICULTY[d.settings.difficulty]) s.settings.difficulty = d.settings.difficulty;
      s.settings.teacher = !!d.settings.teacher;
    }
    return s;
  } catch (e) {
    return newSave();
  }
}

export function totalStars(save) { return Object.values(save.best).reduce((a, b) => a + b, 0); }

export function isLevelUnlocked(save, level) {
  const L = LEVELS.find((l) => l.level === level);
  return !!L && totalStars(save) >= L.unlockStars;
}

export function rankFor(rep) {
  let r = RANKS[0];
  for (const x of RANKS) if (rep >= x.min) r = x;
  const next = RANKS.find((x) => x.min > rep) || null;
  return { name: r.name, next };
}

// ---------------- การเล่นหนึ่งงาน ----------------
export function timeLimitFor(job, difficulty) {
  const d = DIFFICULTY[difficulty] || DIFFICULTY.normal;
  return d.timeMul == null ? null : Math.round(job.time * d.timeMul);
}

export function pickEvent(job, difficulty, rng = Math.random, events = EVENTS) {
  const d = DIFFICULTY[difficulty] || DIFFICULTY.normal;
  const pool = events.filter((e) => e.depts.includes(job.dept));
  if (!pool.length || job.steps.length < 2) return null;
  if (rng() >= d.eventChance) return null;
  const ev = pool[Math.floor(rng() * pool.length) % pool.length];
  // เกิดหลังจบขั้นตอนที่ at-1 (ไม่เกิดก่อนขั้นแรกและหลังขั้นสุดท้าย)
  const at = 1 + (Math.floor(rng() * (job.steps.length - 1)) % (job.steps.length - 1));
  return { id: ev.id, at };
}

export function createRun(job, difficulty = 'normal', rng = Math.random) {
  const ev = pickEvent(job, difficulty, rng);
  return {
    jobId: job.id,
    difficulty,
    step: 0,
    mistakes: 0,
    safety: 0,
    hints: 0,
    hinted: {},      // stepIndex -> true
    penalty: 0,      // วินาทีที่เสียเพิ่ม
    partsCost: 0,
    tried: {},       // `${step}:${idx}` -> true (ตัวเลือกที่ลองแล้ว)
    found: {},       // ชิ้นส่วนที่ตรวจแล้วในขั้นปัจจุบัน
    orderPos: 0,
    stepDone: false,
    event: ev ? { ...ev, done: false, ok: null } : null,
    mistakeLog: [],  // ข้อความสั้นของสิ่งที่ผิด เพื่อสรุปท้ายงาน
    finished: false,
  };
}

export function currentStep(run, job) { return job.steps[run.step] || null; }

// เครื่องอยู่ที่ไหนในขั้นนี้: 'ward' (ในแผนก) หรือ 'shop' (ห้องช่าง)
export function placeAt(job, step) { return job.shopFrom != null && step >= job.shopFrom ? 'shop' : 'ward'; }
export function babyAt(job, step) { return !!job.baby && (job.babyUntil == null || step < job.babyUntil); }

function addMistake(run, safety, text) {
  run.mistakes += 1;
  if (safety) run.safety += 1;
  if (text) run.mistakeLog.push({ safety: !!safety, text });
}

export function useHint(run) {
  if (!run.hinted[run.step]) { run.hinted[run.step] = true; run.hints += 1; }
}

// เลือกตอบคำถาม (choice) หรือเลือกอะไหล่ (parts)
export function answerOption(run, job, idx) {
  const st = currentStep(run, job);
  if (!st || run.stepDone || (st.type !== 'choice' && st.type !== 'parts')) return null;
  const opt = st.options[idx];
  if (!opt) return null;
  const key = `${run.step}:${idx}`;
  if (run.tried[key]) return { ok: false, repeat: true, fb: opt.fb };
  run.tried[key] = true;
  if (opt.ok) {
    if (st.type === 'parts') run.partsCost += opt.cost || 0;
    run.stepDone = true;
    return { ok: true, fb: opt.fb };
  }
  addMistake(run, opt.safety, opt.fb);
  return { ok: false, safety: !!opt.safety, fb: opt.fb };
}

// กดตรวจชิ้นส่วน
export function inspectPart(run, job, part) {
  const st = currentStep(run, job);
  if (!st || st.type !== 'inspect' || run.stepDone) return null;
  const note = st.notes[part] || 'ปกติ';
  const fault = st.need.includes(part);
  const first = !run.found[part];
  run.found[part] = true;
  if (!fault && first) run.penalty += WRONG_INSPECT_PENALTY;
  const left = st.need.filter((p) => !run.found[p]).length;
  if (left === 0) run.stepDone = true;
  return { fault, note, left, complete: left === 0 };
}

// เรียงขั้นตอน: กดรายการถัดไป
export function orderTap(run, job, item) {
  const st = currentStep(run, job);
  if (!st || st.type !== 'order' || run.stepDone) return null;
  const expected = st.items[run.orderPos];
  if (item === expected) {
    run.orderPos += 1;
    if (run.orderPos >= st.items.length) run.stepDone = true;
    return { ok: true, complete: run.stepDone };
  }
  addMistake(run, !!st.safety, `ลำดับผิด: ควรทำ "${expected}" ก่อน`);
  return { ok: false, expected };
}

// อ่านค่าแล้วตัดสินผ่าน (true) หรือไม่ผ่าน (false)
export function answerMeasure(run, job, guessPass) {
  const st = currentStep(run, job);
  if (!st || st.type !== 'measure' || run.stepDone) return null;
  run.stepDone = true; // ตอบครั้งเดียว แล้วแสดงคำอธิบาย
  const ok = guessPass === st.pass;
  if (!ok) {
    // ตัดสินว่าผ่านทั้งที่ไม่ผ่าน = ปล่อยเครื่องไม่ปลอดภัยถึงผู้ป่วย
    addMistake(run, !st.pass, st.explain);
  }
  return { ok, explain: st.explain };
}

export function canAdvance(run) { return run.stepDone; }

// ไปขั้นต่อไป คืนค่า 'event' ถ้าต้องแสดงเหตุการณ์ก่อน, 'step' หรือ 'done'
export function advance(run, job) {
  if (!run.stepDone) return 'wait';
  run.step += 1;
  run.stepDone = false;
  run.found = {};
  run.orderPos = 0;
  if (run.step >= job.steps.length) { run.finished = true; return 'done'; }
  if (run.event && !run.event.done && run.event.at === run.step) return 'event';
  return 'step';
}

export function eventById(id) { return EVENTS.find((e) => e.id === id) || null; }

export function answerEvent(run, idx) {
  if (!run.event || run.event.done) return null;
  const ev = eventById(run.event.id);
  const opt = ev.options[idx];
  if (!opt) return null;
  run.event.done = true;
  run.event.ok = !!opt.ok;
  if (!opt.ok) addMistake(run, true, `${ev.title}: ${opt.fb}`);
  const right = ev.options.find((o) => o.ok);
  return { ok: !!opt.ok, fb: opt.fb, right: right ? right.t : '' };
}

// ---------------- สรุปผล ----------------
export function computeStars(run, job, elapsedSec) {
  const limit = timeLimitFor(job, run.difficulty);
  const used = elapsedSec + run.penalty;
  const done = run.finished;
  const safe = done && run.safety === 0;
  const onTime = done && run.hints === 0 && (limit == null || used <= limit);
  return { done, safe, onTime, count: (done ? 1 : 0) + (safe ? 1 : 0) + (onTime ? 1 : 0), used, limit };
}

export function computeReward(run, job, stars) {
  const mul = [0, 0.6, 0.8, 1][stars.count];
  const pay = Math.max(0, Math.round(job.pay * mul - 50 * run.mistakes));
  let rep = stars.count * 2 - run.safety * 2;
  if (run.event && run.event.ok) rep += 2;
  return { pay, rep, partsCost: run.partsCost };
}

export function finishRun(save, run, job, elapsedSec, now = new Date()) {
  const stars = computeStars(run, job, elapsedSec);
  const reward = computeReward(run, job, stars);
  save.money += reward.pay;
  save.rep = Math.max(0, save.rep + reward.rep);
  save.best[job.id] = Math.max(save.best[job.id] || 0, stars.count);
  save.log.push({
    jobId: job.id, title: job.title, at: now.toISOString(), difficulty: run.difficulty,
    stars: stars.count, mistakes: run.mistakes, safety: run.safety, hints: run.hints,
    seconds: Math.round(stars.used), event: run.event ? run.event.id : null, eventOk: run.event ? run.event.ok : null,
  });
  if (save.log.length > 200) save.log = save.log.slice(-200);
  return { stars, reward };
}

// ---------------- ตรวจความถูกต้องของข้อมูล (ใช้ในชุดทดสอบ) ----------------
export function validateData() {
  const errs = [];
  const ids = new Set();
  for (const j of JOBS) {
    if (ids.has(j.id)) errs.push(`${j.id}: รหัสซ้ำ`);
    ids.add(j.id);
    if (!DEPARTMENTS[j.dept]) errs.push(`${j.id}: ไม่มีแผนก ${j.dept}`);
    const dev = DEVICES[j.device];
    if (!dev) errs.push(`${j.id}: ไม่มีเครื่อง ${j.device}`);
    if (!STAGES[j.stage]) errs.push(`${j.id}: ไม่มีช่วงวงจรชีวิต ${j.stage}`);
    if (!LEVELS.find((l) => l.level === j.level)) errs.push(`${j.id}: ไม่มีด่าน ${j.level}`);
    if (!(j.time > 0) || !(j.pay > 0)) errs.push(`${j.id}: เวลาหรือค่าตอบแทนไม่ถูก`);
    if (!j.steps || !j.steps.length) errs.push(`${j.id}: ไม่มีขั้นตอน`);
    if (j.shopFrom != null && !(Number.isInteger(j.shopFrom) && j.shopFrom >= 0 && j.shopFrom < j.steps.length)) errs.push(`${j.id}: shopFrom ไม่ถูก`);
    if (j.babyUntil != null && !j.baby) errs.push(`${j.id}: มี babyUntil แต่ไม่มีทารก`);
    (j.steps || []).forEach((st, i) => {
      const at = `${j.id} ขั้น ${i + 1}`;
      if (st.type === 'choice' || st.type === 'parts') {
        const ok = (st.options || []).filter((o) => o.ok).length;
        if (ok !== 1) errs.push(`${at}: ต้องมีคำตอบถูก 1 ข้อ (มี ${ok})`);
        if ((st.options || []).length < 2) errs.push(`${at}: ตัวเลือกน้อยกว่า 2`);
        for (const o of st.options || []) if (!o.t || !o.fb) errs.push(`${at}: ตัวเลือกไม่มีข้อความหรือคำอธิบาย`);
        if (st.type === 'parts') {
          for (const o of st.options) if (!(o.cost >= 0)) errs.push(`${at}: ไม่มีราคา`);
          if (st.part && !(dev && dev.parts[st.part])) errs.push(`${at}: ไม่มีชิ้นส่วน ${st.part}`);
        }
      } else if (st.type === 'inspect') {
        const d = DEVICES[st.device];
        if (!d) { errs.push(`${at}: ไม่มีเครื่อง ${st.device}`); return; }
        if (!st.need || !st.need.length) errs.push(`${at}: ไม่มีจุดที่ต้องหา`);
        for (const p of st.need || []) {
          if (!d.parts[p]) errs.push(`${at}: ไม่มีชิ้นส่วน ${p}`);
          if (!st.notes || !st.notes[p]) errs.push(`${at}: ชิ้น ${p} ไม่มีคำอธิบาย`);
        }
        for (const p of Object.keys(st.notes || {})) if (!d.parts[p]) errs.push(`${at}: notes มีชิ้นที่ไม่รู้จัก ${p}`);
      } else if (st.type === 'order') {
        if (!st.items || st.items.length < 3) errs.push(`${at}: รายการน้อยกว่า 3`);
        if (new Set(st.items).size !== st.items.length) errs.push(`${at}: รายการซ้ำ`);
      } else if (st.type === 'measure') {
        if (typeof st.pass !== 'boolean') errs.push(`${at}: ไม่ระบุผ่านหรือไม่ผ่าน`);
        if (!st.label || st.value == null || !st.limit || !st.explain) errs.push(`${at}: ข้อมูลการวัดไม่ครบ`);
      } else {
        errs.push(`${at}: ชนิดขั้นตอนไม่รู้จัก ${st.type}`);
      }
    });
  }
  for (const e of EVENTS) {
    if (e.options.filter((o) => o.ok).length !== 1) errs.push(`เหตุการณ์ ${e.id}: ต้องมีคำตอบถูก 1 ข้อ`);
    for (const d of e.depts) if (!DEPARTMENTS[d]) errs.push(`เหตุการณ์ ${e.id}: ไม่มีแผนก ${d}`);
  }
  return errs;
}

// สุ่มลำดับแบบกำหนดค่าเริ่มได้ (ใช้สลับตัวเลือก)
export function shuffled(arr, rng = Math.random) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const k = Math.floor(rng() * (i + 1)); [a[i], a[k]] = [a[k], a[i]]; }
  return a;
}

export function seededRng(seed = 1) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
