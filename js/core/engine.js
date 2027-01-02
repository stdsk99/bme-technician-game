// เครื่องคำนวณของเกม: ไม่แตะหน้าจอ จึงทดสอบแยกได้ด้วย node --test
import { JOBS, LEVELS, LEVEL_BUDGET } from '../data/jobs.js?v=6';
import { EVENTS } from '../data/events.js?v=6';
import { DEVICES } from '../data/devices.js?v=6';
import { DEPARTMENTS } from '../data/departments.js?v=6';
import { STAGES } from '../data/stages.js?v=6';
import { CUE_KINDS, DECOY_LOOKS } from '../data/cues.js?v=6';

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

export const SAT_START = 70;   // ความพึงพอใจเริ่มต้นของทุกแผนก (เต็ม 100)
export const SHIFT_SIZE = 4;   // จำนวนใบงานในหนึ่งเวร

export function jobById(id) { return JOBS.find((j) => j.id === id) || null; }

// ---------------- ข้อมูลบันทึก ----------------
export function newSave() {
  return {
    version: SAVE_VERSION,
    money: 0,
    rep: 0,
    best: {},        // jobId -> ดาวสูงสุด (0-3)
    log: [],         // ประวัติการทำงานแต่ละครั้ง
    sat: {},         // deptId -> ความพึงพอใจของแผนก 0-100
    partsByJob: {},  // jobId -> ค่าอะไหล่ของการทำงานครั้งล่าสุด (ใช้คิดงบของด่าน)
    shifts: 0,       // จำนวนเวรที่ทำครบ
    shiftBest: 0,    // คะแนนจัดลำดับงานดีที่สุดของเวร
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
    if (d.sat && typeof d.sat === 'object') {
      for (const [k, v] of Object.entries(d.sat)) if (DEPARTMENTS[k] && Number.isFinite(v)) s.sat[k] = Math.max(0, Math.min(100, Math.round(v)));
    }
    if (d.partsByJob && typeof d.partsByJob === 'object') {
      for (const [k, v] of Object.entries(d.partsByJob)) if (jobById(k) && Number.isFinite(v) && v >= 0) s.partsByJob[k] = v;
    }
    if (Number.isInteger(d.shifts) && d.shifts >= 0) s.shifts = d.shifts;
    if (Number.isFinite(d.shiftBest) && d.shiftBest >= 0) s.shiftBest = d.shiftBest;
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

export function satOf(save, dept) { return save.sat[dept] ?? SAT_START; }

// งบอะไหล่ของด่าน: รวมค่าอะไหล่ของการทำงานครั้งล่าสุดของทุกงานในด่าน
export function budgetFor(level) { return LEVEL_BUDGET[level] ?? 0; }
export function spentFor(save, level) {
  return JOBS.filter((j) => j.level === level).reduce((a, j) => a + (save.partsByJob[j.id] || 0), 0);
}

// โหมดเวร เปิดเมื่อเปิดด่าน 3 ได้ (คือผ่านด่าน 2)
export function isShiftUnlocked(save) { return isLevelUnlocked(save, 3); }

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
    found: {},       // ชิ้นส่วน (หรือของในกล่อง) ที่ตรวจแล้วในขั้นปัจจุบัน
    form: {},        // ช่องของแบบฟอร์มที่กรอกถูกแล้ว fieldIndex -> optionIndex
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
  if (!st || run.stepDone || !['choice', 'parts', 'pick'].includes(st.type)) return null;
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
  // ซื้ออะไหล่ผิด เสียค่าอะไหล่ไปด้วย
  if (st.type === 'parts') run.partsCost += opt.cost || 0;
  addMistake(run, opt.safety, opt.fb);
  return { ok: false, safety: !!opt.safety, fb: opt.fb };
}

// แกะกล่อง: แตะของแต่ละรายการเพื่อตรวจ ต้องหาของที่ขาดหรือเสียหายให้ครบ
export function unboxTap(run, job, itemId) {
  const st = currentStep(run, job);
  if (!st || st.type !== 'unbox' || run.stepDone) return null;
  const item = st.items.find((x) => x.id === itemId);
  if (!item) return null;
  const first = !run.found[itemId];
  run.found[itemId] = true;
  if (!item.bad && first) run.penalty += WRONG_INSPECT_PENALTY;
  const left = st.items.filter((x) => x.bad && !run.found[x.id]).length;
  if (left === 0) run.stepDone = true;
  return { bad: !!item.bad, note: item.note, left, complete: left === 0 };
}

// กรอกแบบฟอร์ม: เลือกคำตอบของแต่ละช่อง ช่องที่ถูกจะล็อกไว้ ครบทุกช่องจึงผ่านขั้นนี้
export function formAnswer(run, job, fi, oi) {
  const st = currentStep(run, job);
  if (!st || st.type !== 'form' || run.stepDone) return null;
  const f = st.fields[fi];
  if (!f || !f.options[oi] || run.form[fi] != null) return null;
  const key = `${run.step}:f${fi}:${oi}`;
  if (run.tried[key]) return { ok: false, repeat: true };
  run.tried[key] = true;
  const ok = oi === f.answer;
  if (ok) {
    run.form[fi] = oi;
    if (st.fields.every((_, i) => run.form[i] != null)) run.stepDone = true;
  } else addMistake(run, !!f.safety, `${f.label}: ควรเป็น "${f.options[f.answer]}"`);
  return { ok, complete: run.stepDone, right: f.options[f.answer] };
}

// กดตรวจชิ้นส่วน
export function inspectPart(run, job, part) {
  const st = currentStep(run, job);
  if (!st || st.type !== 'inspect' || run.stepDone) return null;
  const decoy = !!(st.decoy && st.decoy.part === part);
  const note = decoy ? st.decoy.note : (st.notes[part] || 'ปกติ');
  const fault = st.need.includes(part);
  const first = !run.found[part];
  run.found[part] = true;
  if (!fault && first) run.penalty += WRONG_INSPECT_PENALTY;
  const left = st.need.filter((p) => !run.found[p]).length;
  if (left === 0) run.stepDone = true;
  return { fault, decoy, note, left, complete: left === 0 };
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
  run.form = {};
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

// ความพึงพอใจของแผนกที่เปลี่ยนจากงานนี้
export function satDelta(run, stars, overBudget) {
  let d = [-8, 0, 4, 8][stars.count];
  d -= run.safety * 6;
  if (stars.done && stars.limit != null && stars.used > stars.limit) d -= 5; // ส่งเครื่องช้า
  if (overBudget) d -= 5;
  return d;
}

export function finishRun(save, run, job, elapsedSec, now = new Date()) {
  const stars = computeStars(run, job, elapsedSec);
  const reward = computeReward(run, job, stars);
  // งบอะไหล่ของด่าน
  const budget = budgetFor(job.level);
  const wasOver = budget > 0 && spentFor(save, job.level) > budget;
  save.partsByJob[job.id] = run.partsCost;
  const spent = spentFor(save, job.level);
  const overBudget = budget > 0 && spent > budget;
  reward.budget = budget;
  reward.spent = spent;
  reward.overBudget = overBudget;
  if (overBudget && !wasOver) reward.rep -= 2;
  // ความพึงพอใจของแผนก
  reward.sat = satDelta(run, stars, overBudget);
  save.sat[job.dept] = Math.max(0, Math.min(100, satOf(save, job.dept) + reward.sat));
  reward.satNow = save.sat[job.dept];
  save.money += reward.pay;
  save.rep = Math.max(0, save.rep + reward.rep);
  save.best[job.id] = Math.max(save.best[job.id] || 0, stars.count);
  save.log.push({
    jobId: job.id, title: job.title, at: now.toISOString(), difficulty: run.difficulty,
    stars: stars.count, mistakes: run.mistakes, safety: run.safety, hints: run.hints,
    seconds: Math.round(stars.used), parts: run.partsCost, event: run.event ? run.event.id : null, eventOk: run.event ? run.event.ok : null,
  });
  if (save.log.length > 200) save.log = save.log.slice(-200);
  return { stars, reward };
}

// ---------------- โหมดเวร ----------------
// สุ่มใบงาน 4 ใบจากด่านที่เปิดแล้ว ให้มีความเร่งด่วนต่างกัน ผู้เล่นต้องเลือกลำดับเอง
export function createShift(save, rng = Math.random, size = SHIFT_SIZE) {
  const pool = JOBS.filter((j) => isLevelUnlocked(save, j.level));
  const byP = { 3: [], 2: [], 1: [] };
  for (const j of shuffled(pool, rng)) (byP[j.priority] || byP[2]).push(j);
  const pick = [];
  // ให้มีงานด่วนมากและงานตามแผนอย่างน้อยอย่างละ 1 ใบ ถ้ามี
  for (const p of [3, 1, 2]) if (byP[p].length && pick.length < size) pick.push(byP[p].shift());
  const rest = shuffled([...byP[3], ...byP[2], ...byP[1]], rng);
  while (pick.length < size && rest.length) pick.push(rest.shift());
  return { jobs: shuffled(pick, rng).map((j) => j.id), done: [], picks: [], points: 0, results: {} };
}

export function shiftRemaining(shift) { return shift.jobs.filter((id) => !shift.done.includes(id)); }

// เลือกงานถัดไปในเวร: ถูกถ้าเลือกงานที่เร่งด่วนที่สุดที่เหลืออยู่
export function shiftPick(shift, jobId) {
  const left = shiftRemaining(shift);
  if (!left.includes(jobId)) return null;
  const maxP = Math.max(...left.map((id) => jobById(id).priority || 2));
  const p = jobById(jobId).priority || 2;
  const ok = p >= maxP;
  const best = left.filter((id) => (jobById(id).priority || 2) === maxP);
  shift.picks.push({ jobId, ok });
  if (ok) shift.points += 1;
  return { ok, best };
}

export function shiftRecord(shift, jobId, starsCount) {
  if (!shift.done.includes(jobId)) shift.done.push(jobId);
  shift.results[jobId] = starsCount;
}

export function shiftFinish(save, shift) {
  const stars = Object.values(shift.results).reduce((a, b) => a + b, 0);
  const rep = shift.points; // ชื่อเสียงเพิ่ม 1 ต่อการเลือกลำดับถูก
  save.rep += rep;
  save.shifts += 1;
  save.shiftBest = Math.max(save.shiftBest, shift.points);
  return { stars, points: shift.points, max: shift.jobs.length, rep };
}

export const PRIORITY_NAME = { 3: 'ด่วนมาก ผู้ป่วยรออยู่', 2: 'ควรทำในเวรนี้', 1: 'งานตามแผน รอได้' };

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
    if (![1, 2, 3].includes(j.priority)) errs.push(`${j.id}: ไม่ระบุความเร่งด่วน`);
    (j.steps || []).forEach((st, i) => {
      const at = `${j.id} ขั้น ${i + 1}`;
      if (st.type === 'choice' || st.type === 'parts' || st.type === 'pick') {
        const ok = (st.options || []).filter((o) => o.ok).length;
        if (ok !== 1) errs.push(`${at}: ต้องมีคำตอบถูก 1 ข้อ (มี ${ok})`);
        if ((st.options || []).length < 2) errs.push(`${at}: ตัวเลือกน้อยกว่า 2`);
        for (const o of st.options || []) if (!o.t || !o.fb) errs.push(`${at}: ตัวเลือกไม่มีข้อความหรือคำอธิบาย`);
        if (st.type === 'parts') {
          for (const o of st.options) if (!(o.cost >= 0)) errs.push(`${at}: ไม่มีราคา`);
          if (st.part && !(dev && dev.parts[st.part])) errs.push(`${at}: ไม่มีชิ้นส่วน ${st.part}`);
        }
        if (st.type === 'pick') for (const o of st.options) if (!Array.isArray(o.details) || !o.details.length) errs.push(`${at}: เครื่องบนชั้นไม่มีรายละเอียด`);
      } else if (st.type === 'inspect') {
        const d = DEVICES[st.device];
        if (!d) { errs.push(`${at}: ไม่มีเครื่อง ${st.device}`); return; }
        if (!st.need || !st.need.length) errs.push(`${at}: ไม่มีจุดที่ต้องหา`);
        for (const p of st.need || []) {
          if (!d.parts[p]) errs.push(`${at}: ไม่มีชิ้นส่วน ${p}`);
          if (!st.notes || !st.notes[p]) errs.push(`${at}: ชิ้น ${p} ไม่มีคำอธิบาย`);
        }
        for (const p of Object.keys(st.notes || {})) if (!d.parts[p]) errs.push(`${at}: notes มีชิ้นที่ไม่รู้จัก ${p}`);
        // ทุกจุดเสียต้องมีอาการให้เห็นในฉาก
        for (const p of st.need || []) if (!st.cues || !CUE_KINDS[st.cues[p]]) errs.push(`${at}: จุดเสีย ${p} ไม่มีอาการในฉาก`);
        for (const p of Object.keys(st.cues || {})) if (!(st.need || []).includes(p)) errs.push(`${at}: อาการของ ${p} ไม่ใช่จุดเสีย`);
        if (st.decoy) {
          if (!d.parts[st.decoy.part] || st.need.includes(st.decoy.part)) errs.push(`${at}: อาการหลอกต้องอยู่บนชิ้นที่ปกติ`);
          if (!DECOY_LOOKS[st.decoy.look] || !st.decoy.note) errs.push(`${at}: อาการหลอกไม่ครบ`);
        }
        if (j.level >= 2 && !st.decoy) errs.push(`${at}: ด่าน 2 ขึ้นไปต้องมีอาการหลอก`);
        if (j.level < 2 && st.decoy) errs.push(`${at}: ด่าน 1 ไม่มีอาการหลอก`);
      } else if (st.type === 'unbox') {
        if (!st.items || st.items.length < 3) errs.push(`${at}: ของในกล่องน้อยกว่า 3`);
        if (!(st.items || []).some((x) => x.bad)) errs.push(`${at}: ไม่มีของที่ขาดหรือเสียหาย`);
        if (new Set((st.items || []).map((x) => x.id)).size !== (st.items || []).length) errs.push(`${at}: รหัสของในกล่องซ้ำ`);
        for (const x of st.items || []) if (!x.t || !x.note) errs.push(`${at}: ของในกล่องไม่มีชื่อหรือคำอธิบาย`);
      } else if (st.type === 'form') {
        if (!st.fields || !st.fields.length) errs.push(`${at}: ไม่มีช่องในแบบฟอร์ม`);
        for (const f of st.fields || []) if (!f.label || !f.options || f.options.length < 2 || !Number.isInteger(f.answer) || !f.options[f.answer]) errs.push(`${at}: ช่อง ${f.label || '?'} ไม่ถูก`);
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
  for (const l of LEVELS) if (!(LEVEL_BUDGET[l.level] > 0)) errs.push(`ด่าน ${l.level}: ไม่มีงบอะไหล่`);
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
