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
    if (st.type === 'choice' || st.type === 'parts') E.answerOption(run, job, st.options.findIndex((o) => o.ok));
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
  assert.equal(JOBS.length, 10);
  assert.equal(JOBS.filter((j) => j.level === 1).length, 5);
  assert.equal(JOBS.filter((j) => j.level === 2).length, 5);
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
  assert.equal(E.totalStars(save), 30);
  assert.equal(save.log.length, 10);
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
