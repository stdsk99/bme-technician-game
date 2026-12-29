// ทดสอบเครื่องคำนวณและข้อมูลงาน: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../js/core/engine.js';
import { JOBS, LEVELS } from '../js/data/jobs.js';
import { DEVICES } from '../js/data/devices.js';
import { PART_IDS } from '../js/ui/art.js';

// เล่นงานให้ถูกทุกขั้นตอน
function playPerfect(run, job) {
  for (;;) {
    const st = E.currentStep(run, job);
    if (st.type === 'choice' || st.type === 'parts' || st.type === 'pick') E.answerOption(run, job, st.options.findIndex((o) => o.ok));
    else if (st.type === 'unbox') for (const x of st.items.filter((i) => i.bad)) E.unboxTap(run, job, x.id);
    else if (st.type === 'form') st.fields.forEach((f, i) => E.formAnswer(run, job, i, f.answer));
    else if (st.type === 'inspect') for (const p of st.need) E.inspectPart(run, job, p);
    else if (st.type === 'order') for (const it of st.items) E.orderTap(run, job, it);
    else if (st.type === 'measure') E.answerMeasure(run, job, st.pass);
    const r = E.advance(run, job);
    if (r === 'event') E.answerEvent(run, E.eventById(run.event.id).options.findIndex((o) => o.ok));
    if (r === 'done') return;
  }
}

test('ข้อมูลงาน เครื่อง แผนก และเหตุการณ์ถูกต้องครบ', () => {
  assert.deepEqual(E.validateData(), []);
  assert.equal(JOBS.length, 20);
  for (const L of [1, 2, 3, 4]) assert.equal(JOBS.filter((j) => j.level === L).length, 5, `ด่าน ${L}`);
});

test('ชิ้นส่วนในข้อมูลเครื่องตรงกับชิ้นส่วนที่วาดในภาพ', () => {
  for (const [id, d] of Object.entries(DEVICES)) {
    assert.deepEqual([...PART_IDS[id]].sort(), Object.keys(d.parts).sort(), id);
  }
});

test('ทำถูกทุกขั้นได้ 3 ดาวและค่าตอบแทนเต็ม', () => {
  const save = E.newSave();
  for (const job of JOBS) {
    const run = E.createRun(job, 'normal', E.seededRng(7));
    playPerfect(run, job);
    const { stars, reward } = E.finishRun(save, run, job, 10);
    assert.equal(stars.count, 3, job.id);
    assert.equal(reward.pay, job.pay, job.id);
  }
  assert.equal(E.totalStars(save), 60);
  assert.equal(save.log.length, 20);
  // ทำถูกทุกงาน ไม่เกินงบอะไหล่ของด่านใด
  for (const L of LEVELS) assert.ok(E.spentFor(save, L.level) <= E.budgetFor(L.level), `ด่าน ${L.level}`);
});

test('ตอบผิดด้านความปลอดภัยเสียดาวความปลอดภัย และตัวเลือกเดิมนับครั้งเดียว', () => {
  const job = E.jobById('j02');
  const run = E.createRun(job, 'easy', () => 0.99); // ไม่มีเหตุการณ์
  const st = job.steps[0];
  const bad = st.options.findIndex((o) => !o.ok && o.safety);
  E.answerOption(run, job, bad);
  E.answerOption(run, job, bad);
  assert.equal(run.mistakes, 1);
  assert.equal(run.safety, 1);
  E.answerOption(run, job, st.options.findIndex((o) => o.ok));
  assert.equal(E.advance(run, job), 'step');
  while (!run.finished) {
    const s = E.currentStep(run, job);
    if (s.type === 'choice' || s.type === 'parts') E.answerOption(run, job, s.options.findIndex((o) => o.ok));
    else if (s.type === 'inspect') for (const p of s.need) E.inspectPart(run, job, p);
    else if (s.type === 'order') for (const it of s.items) E.orderTap(run, job, it);
    else E.answerMeasure(run, job, s.pass);
    E.advance(run, job);
  }
  const stars = E.computeStars(run, job, 9999);
  assert.equal(stars.safe, false);
  assert.equal(stars.onTime, true); // ระดับง่ายไม่จับเวลา
  assert.equal(stars.count, 2);
});

test('ตัดสินว่าผ่านทั้งที่เครื่องไม่ผ่าน เป็นความผิดพลาดด้านความปลอดภัย', () => {
  const job = E.jobById('j05');
  const run = E.createRun(job, 'normal', () => 0.99);
  for (const it of job.steps[0].items) E.orderTap(run, job, it);
  E.advance(run, job);
  E.answerMeasure(run, job, true); // ขั้น 2 ผ่านจริง ตอบผ่าน
  E.advance(run, job);
  const r = E.answerMeasure(run, job, true); // ขั้น 3 ไม่ผ่าน แต่ตอบผ่าน
  assert.equal(r.ok, false);
  assert.equal(run.safety, 1);
});

test('ตัดสินว่าไม่ผ่านทั้งที่ผ่าน เป็นความผิดพลาดธรรมดา', () => {
  const job = E.jobById('j05');
  const run = E.createRun(job, 'normal', () => 0.99);
  for (const it of job.steps[0].items) E.orderTap(run, job, it);
  E.advance(run, job);
  E.answerMeasure(run, job, false);
  assert.equal(run.mistakes, 1);
  assert.equal(run.safety, 0);
});

test('เรียงผิดลำดับนับเป็นความผิดพลาด และขั้นสลับเครื่องสำรองนับเป็นด้านความปลอดภัย', () => {
  const job = E.jobById('j09');
  const run = E.createRun(job, 'normal', () => 0.99);
  E.answerOption(run, job, 0);
  E.advance(run, job);
  const items = job.steps[1].items;
  const r = E.orderTap(run, job, items[4]);
  assert.equal(r.ok, false);
  assert.equal(r.expected, items[0]);
  assert.equal(run.safety, 1);
});

test('กดตรวจชิ้นที่ปกติเสียเวลาเพิ่มครั้งเดียวต่อชิ้น', () => {
  const job = E.jobById('j01');
  const run = E.createRun(job, 'normal', () => 0.99);
  E.answerOption(run, job, 0);
  E.advance(run, job);
  E.inspectPart(run, job, 'screen');
  E.inspectPart(run, job, 'screen');
  assert.equal(run.penalty, E.WRONG_INSPECT_PENALTY);
  E.inspectPart(run, job, 'clamp');
  const r = E.inspectPart(run, job, 'tubing');
  assert.equal(r.complete, true);
});

test('ใช้คำใบ้หรือเกินเวลาไม่ได้ดาวเวลา', () => {
  const job = E.jobById('j03');
  const run = E.createRun(job, 'hard', () => 0.99);
  playPerfect(run, job);
  const limit = E.timeLimitFor(job, 'hard');
  assert.equal(limit, Math.round(job.time * 0.7));
  assert.equal(E.computeStars(run, job, limit + 1).onTime, false);
  assert.equal(E.computeStars(run, job, limit - 1).onTime, true);
  run.hints = 1;
  assert.equal(E.computeStars(run, job, 1).onTime, false);
});

test('เหตุการณ์สุ่มเกิดเฉพาะแผนกที่เกี่ยวข้อง และเกิดระหว่างขั้นตอน', () => {
  for (const job of JOBS) {
    for (let seed = 1; seed < 40; seed++) {
      const ev = E.pickEvent(job, 'hard', E.seededRng(seed));
      if (!ev) continue;
      assert.ok(E.eventById(ev.id).depts.includes(job.dept));
      assert.ok(ev.at >= 1 && ev.at < job.steps.length);
    }
  }
  assert.equal(E.pickEvent(JOBS[0], 'normal', () => 0.99), null);
});

test('ตอบเหตุการณ์ถูกได้ชื่อเสียงเพิ่ม ตอบผิดเป็นความผิดพลาดด้านความปลอดภัย', () => {
  const job = E.jobById('j04');
  const run = E.createRun(job, 'normal', () => 0.99);
  run.event = { id: 'codeblue', at: 1, done: false, ok: null };
  const r = E.answerEvent(run, 1);
  assert.equal(r.ok, false);
  assert.equal(run.safety, 1);
  assert.ok(r.right);
  const run2 = E.createRun(job, 'normal', () => 0.99);
  run2.event = { id: 'codeblue', at: 1, done: false, ok: null };
  E.answerEvent(run2, 0);
  playPerfect(run2, job);
  assert.equal(E.computeReward(run2, job, E.computeStars(run2, job, 1)).rep, 8);
});

test('ด่าน 2 เปิดเมื่อได้ดาวครบตามเกณฑ์', () => {
  const save = E.newSave();
  assert.equal(E.isLevelUnlocked(save, 1), true);
  assert.equal(E.isLevelUnlocked(save, 2), false);
  save.best = { j01: 3, j02: 3, j03: 2 };
  assert.equal(E.isLevelUnlocked(save, 2), LEVELS[1].unlockStars <= 8);
});

test('อ่านข้อมูลบันทึกที่เสียหรือเก่าได้โดยไม่พัง', () => {
  assert.deepEqual(E.parseSave('ไม่ใช่ json'), E.newSave());
  assert.deepEqual(E.parseSave('{"version":0}'), E.newSave());
  const s = E.parseSave(JSON.stringify({ version: 1, money: 500, rep: -3, best: { j01: 9, zzz: 2 }, settings: { difficulty: 'hard', teacher: 1 } }));
  assert.equal(s.money, 500);
  assert.equal(s.rep, 0);
  assert.deepEqual(s.best, { j01: 3 });
  assert.equal(s.settings.difficulty, 'hard');
  assert.equal(s.settings.teacher, true);
});

test('ตำแหน่งตามชื่อเสียง', () => {
  assert.equal(E.rankFor(0).name, 'ช่างฝึกหัด ขั้นต้น');
  assert.equal(E.rankFor(40).name, 'ช่างฝึกหัด ขั้นสูง');
  assert.equal(E.rankFor(100).next, null);
});


test('แกะกล่อง: ต้องหาของที่ขาดหรือเสียหายให้ครบ และแตะของปกติเสียเวลา', () => {
  const job = E.jobById('j11');
  const run = E.createRun(job, 'easy', () => 0.99);
  const st = job.steps[0];
  const good = st.items.find((x) => !x.bad);
  const bad = st.items.filter((x) => x.bad);
  assert.equal(E.unboxTap(run, job, good.id).bad, false);
  E.unboxTap(run, job, good.id);
  assert.equal(run.penalty, E.WRONG_INSPECT_PENALTY);
  for (const x of bad) E.unboxTap(run, job, x.id);
  assert.equal(run.stepDone, true);
});

test('แบบฟอร์ม: ช่องที่ตอบผิดนับผิด ช่องถูกล็อกไว้ ครบทุกช่องจึงผ่าน', () => {
  const job = E.jobById('j11');
  const run = E.createRun(job, 'easy', () => 0.99);
  run.step = job.steps.findIndex((s) => s.type === 'form');
  const st = job.steps[run.step];
  const wrong = st.fields[0].answer === 0 ? 1 : 0;
  assert.equal(E.formAnswer(run, job, 0, wrong).ok, false);
  assert.equal(run.mistakes, 1);
  assert.equal(E.formAnswer(run, job, 0, st.fields[0].answer).ok, true);
  assert.equal(E.formAnswer(run, job, 0, wrong), null); // ล็อกแล้ว
  st.fields.forEach((f, i) => { if (i) E.formAnswer(run, job, i, f.answer); });
  assert.equal(run.stepDone, true);
});

test('เลือกเครื่องสำรองที่เลยรอบ PM ถือว่าผิดด้านความปลอดภัย', () => {
  const job = E.jobById('j15');
  const run = E.createRun(job, 'easy', () => 0.99);
  const st = job.steps[0];
  E.answerOption(run, job, st.options.findIndex((o) => !o.ok));
  assert.equal(run.safety, 1);
});

test('เลือกอะไหล่ผิดเสียค่าอะไหล่ และใช้เกินงบทำให้แผนกพอใจลดลง', () => {
  const save = E.newSave();
  const job = E.jobById('j02');
  const run = E.createRun(job, 'easy', () => 0.99);
  const pi = job.steps.findIndex((s) => s.type === 'parts');
  run.step = pi;
  const st = job.steps[pi];
  const costly = st.options.filter((o) => !o.ok).sort((a, b) => b.cost - a.cost)[0];
  E.answerOption(run, job, st.options.indexOf(costly));
  E.answerOption(run, job, st.options.findIndex((o) => o.ok));
  assert.equal(run.partsCost, costly.cost + st.options.find((o) => o.ok).cost);
  save.partsByJob.j01 = E.budgetFor(1); // ใช้งบไปเกือบหมดแล้ว
  run.finished = true;
  const { reward } = E.finishRun(save, run, job, 10);
  assert.equal(reward.overBudget, true);
  assert.ok(reward.sat < 4);
  assert.equal(save.sat[job.dept], E.SAT_START + reward.sat);
});

test('ความพึงพอใจเพิ่มเมื่อทำงานได้ 3 ดาว และไม่เกิน 100', () => {
  const save = E.newSave();
  const job = E.jobById('j01');
  save.sat[job.dept] = 98;
  const run = E.createRun(job, 'normal', () => 0.99);
  playPerfect(run, job);
  E.finishRun(save, run, job, 10);
  assert.equal(E.satOf(save, job.dept), 100);
  assert.equal(E.satOf(save, 'or'), E.SAT_START);
});

test('โหมดเวร: เปิดหลังผ่านด่าน 2 สุ่มงานความเร่งด่วนต่างกัน และให้คะแนนการจัดลำดับ', () => {
  const save = E.newSave();
  assert.equal(E.isShiftUnlocked(save), false);
  for (const j of JOBS.filter((x) => x.level <= 2)) save.best[j.id] = 3;
  assert.equal(E.isShiftUnlocked(save), true);
  const sh = E.createShift(save, E.seededRng(3));
  assert.equal(sh.jobs.length, E.SHIFT_SIZE);
  assert.equal(new Set(sh.jobs).size, E.SHIFT_SIZE);
  const ps = sh.jobs.map((id) => E.jobById(id).priority);
  assert.ok(ps.includes(3) && ps.includes(1));
  // เลือกงานด่วนน้อยที่สุดก่อน = ผิด
  const low = sh.jobs.find((id) => E.jobById(id).priority === 1);
  assert.equal(E.shiftPick(sh, low).ok, false);
  E.shiftRecord(sh, low, 3);
  // ที่เหลือเลือกตามความเร่งด่วน
  while (E.shiftRemaining(sh).length) {
    const left = E.shiftRemaining(sh).sort((a, b) => E.jobById(b).priority - E.jobById(a).priority);
    assert.equal(E.shiftPick(sh, left[0]).ok, true);
    E.shiftRecord(sh, left[0], 2);
  }
  const rep0 = save.rep;
  const r = E.shiftFinish(save, sh);
  assert.equal(r.points, E.SHIFT_SIZE - 1);
  assert.equal(save.rep, rep0 + r.points);
  assert.equal(save.shifts, 1);
});

test('ข้อมูลบันทึกเก่าของรอบ 1 เปิดได้ และค่าใหม่เริ่มต้นถูก', () => {
  const old = JSON.stringify({ version: 1, money: 500, rep: 4, best: { j01: 3 }, log: [], settings: { difficulty: 'hard', teacher: false } });
  const s = E.parseSave(old);
  assert.equal(s.money, 500);
  assert.deepEqual(s.sat, {});
  assert.deepEqual(s.partsByJob, {});
  assert.equal(s.shifts, 0);
  const s2 = E.parseSave(JSON.stringify({ ...JSON.parse(old), sat: { er: 150, xx: 3 }, partsByJob: { j01: 900, zz: 1 } }));
  assert.deepEqual(s2.sat, { er: 100 });
  assert.deepEqual(s2.partsByJob, { j01: 900 });
});
