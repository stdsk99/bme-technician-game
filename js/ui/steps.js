// วาดขั้นตอนแต่ละชนิด (มินิเกม) และส่งผลการกดไปที่เครื่องคำนวณ
import * as E from '../core/engine.js?v=3';
import { DEVICES } from '../data/devices.js?v=3';
import { deviceSVG, instrumentSVG, instrumentName } from './art.js?v=3';

export function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

const TYPE_LABEL = {
  choice: 'ตัดสินใจ', inspect: 'ตรวจหาจุดเสีย', order: 'เรียงขั้นตอน', measure: 'อ่านค่าและตัดสิน', parts: 'เลือกอะไหล่',
};
export function typeLabel(t) { return TYPE_LABEL[t] || ''; }

// คืนค่าลำดับตัวเลือกที่สลับแล้ว (คงที่ตลอดขั้นนั้น)
function orderFor(G, key, n) {
  if (!G.shuffle[key]) G.shuffle[key] = E.shuffled([...Array(n).keys()], G.rng);
  return G.shuffle[key];
}

// el = กล่องที่จะวาดลงไป, G = สถานะหน้าจอของงานนี้, onChange = เรียกเมื่อต้องวาดใหม่
export function renderStep(el, G, onChange) {
  const { run, job } = G;
  const st = E.currentStep(run, job);
  const key = `s${run.step}`;
  const hintOn = G.showHint[run.step];
  const hintHtml = st.hint && hintOn ? `<div class="hint">คำใบ้: ${esc(st.hint)}</div>` : '';
  let body = '';

  if (st.type === 'choice' || st.type === 'parts') {
    const ord = orderFor(G, key, st.options.length);
    body = `
      ${st.who ? `<div class="who">${esc(st.who)}</div>` : ''}
      <p class="prompt">${esc(st.prompt)}</p>
      <div class="opts">
        ${ord.map((i) => {
          const o = st.options[i];
          const tried = run.tried[`${run.step}:${i}`];
          const state = tried ? (o.ok ? 'right' : 'wrong') : '';
          return `<button class="opt ${state}" data-opt="${i}" ${tried || run.stepDone ? 'disabled' : ''}>
            <span>${esc(o.t)}</span>${st.type === 'parts' ? `<span class="cost">${o.cost.toLocaleString('th-TH')} บาท</span>` : ''}
          </button>`;
        }).join('')}
      </div>`;
  } else if (st.type === 'inspect') {
    const dev = DEVICES[st.device];
    const marks = {};
    for (const p of Object.keys(run.found)) marks[p] = st.need.includes(p) ? 'fault' : 'ok';
    const left = st.need.filter((p) => !run.found[p]).length;
    body = `
      <p class="prompt">${esc(st.prompt)}</p>
      ${G.three ? '<p class="how">ลากนิ้วเพื่อหมุนเครื่อง ถ่างนิ้วหรือหมุนล้อเมาส์เพื่อซูม แล้วแตะชิ้นส่วนที่อยากตรวจ</p>' : `<div class="devwrap">${deviceSVG(st.device, marks)}</div>`}
      <div class="found">${left ? `เหลืออีก ${left} จุด · ตรวจชิ้นที่ปกติเสียเวลา ${E.WRONG_INSPECT_PENALTY} วินาที` : 'พบครบแล้ว'}</div>
      <ul class="notes">
        ${Object.keys(run.found).map((p) => `<li class="${st.need.includes(p) ? 'bad' : 'good'}"><b>${esc(dev.parts[p])}</b> ${esc(st.notes[p] || 'ปกติ')}</li>`).join('')}
      </ul>
      ${G.three && !run.stepDone ? `<details class="chips"><summary>แตะยาก? เลือกจากชื่อชิ้นส่วนแทนได้</summary>
        ${Object.entries(dev.parts).map(([pid, name]) => `<button class="chip ${run.found[pid] ? (st.need.includes(pid) ? 'bad' : 'good') : ''}" data-chip="${pid}">${esc(name)}</button>`).join('')}
      </details>` : ''}`;
  } else if (st.type === 'order') {
    const done = st.items.slice(0, run.orderPos);
    const ord = orderFor(G, key, st.items.length);
    body = `
      <p class="prompt">${esc(st.prompt)}</p>
      <ol class="ordered">${done.map((t) => `<li>${esc(t)}</li>`).join('')}${run.stepDone ? '' : '<li class="next">แตะขั้นตอนถัดไปจากรายการด้านล่าง</li>'}</ol>
      <div class="opts">
        ${ord.map((i) => st.items[i]).filter((t) => !done.includes(t)).map((t) => `<button class="opt" data-item="${esc(t)}">${esc(t)}</button>`).join('')}
      </div>`;
  } else if (st.type === 'measure') {
    body = `
      <p class="prompt">${esc(instrumentName(st.instrument))}: ${esc(st.label)}</p>
      ${G.three ? `<div class="reading"><b>${esc(st.value)}</b> ${esc(st.unit || '')}</div>` : `<div class="devwrap">${instrumentSVG(st.instrument, st.value, st.unit)}</div>`}
      <div class="limit">เกณฑ์: ${esc(st.limit)}</div>
      <div class="opts two">
        <button class="opt pass" data-pass="1" ${run.stepDone ? 'disabled' : ''}>ผ่าน</button>
        <button class="opt fail" data-pass="0" ${run.stepDone ? 'disabled' : ''}>ไม่ผ่าน</button>
      </div>`;
  }

  const fb = G.feedback ? `<div class="fb ${G.feedback.kind}" role="status">${esc(G.feedback.text)}</div>` : '';
  const next = run.stepDone ? `<button class="btn primary next" data-act="next">${run.step === job.steps.length - 1 ? 'ปิดงาน' : 'ขั้นต่อไป'}</button>` : '';
  el.innerHTML = `<div class="steptype">${typeLabel(st.type)}</div>${body}${hintHtml}${fb}${next}`;

  // ---- ผูกการกด ----
  el.querySelectorAll('[data-opt]').forEach((b) => b.addEventListener('click', () => {
    const r = E.answerOption(run, job, Number(b.dataset.opt));
    if (!r || r.repeat) return;
    G.feedback = { kind: r.ok ? 'ok' : (r.safety ? 'danger' : 'warn'), text: (r.ok ? 'ถูกต้อง ' : (r.safety ? 'อันตรายต่อผู้ป่วย: ' : 'ยังไม่ใช่: ')) + r.fb.replace(/^ถูกต้อง\s*/, '') };
    G.sound(r.ok ? 'ok' : 'bad');
    if (r.ok && st.type === 'parts' && st.part && G.hooks && G.hooks.partReplaced) G.hooks.partReplaced(st.part);
    onChange();
  }));
  el.querySelectorAll('[data-chip]').forEach((b) => b.addEventListener('click', () => doInspect(G, b.dataset.chip, onChange)));
  el.querySelectorAll('[data-part]').forEach((g) => {
    const go = () => doInspect(G, g.dataset.part, onChange);
    g.addEventListener('click', go);
    g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
  });
  el.querySelectorAll('[data-item]').forEach((b) => b.addEventListener('click', () => {
    const r = E.orderTap(run, job, b.dataset.item);
    if (!r) return;
    G.feedback = r.ok ? (r.complete ? { kind: 'ok', text: 'เรียงครบถูกต้อง' } : null)
      : { kind: st.safety ? 'danger' : 'warn', text: `ยังไม่ใช่ ลองคิดว่าอะไรต้องทำก่อน` };
    G.sound(r.ok ? 'tap' : 'bad');
    onChange();
  }));
  el.querySelectorAll('[data-pass]').forEach((b) => b.addEventListener('click', () => {
    const r = E.answerMeasure(run, job, b.dataset.pass === '1');
    if (!r) return;
    const dangerous = !r.ok && !st.pass;
    G.feedback = { kind: r.ok ? 'ok' : (dangerous ? 'danger' : 'warn'), text: (r.ok ? 'ตัดสินถูก ' : (dangerous ? 'อันตราย คุณปล่อยเครื่องที่ไม่ผ่าน: ' : 'ตัดสินผิด: ')) + r.explain };
    G.sound(r.ok ? 'ok' : 'bad');
    onChange();
  }));
}

// ตรวจชิ้นส่วน (เรียกได้ทั้งจากภาพแบน ปุ่มชื่อ และการแตะในฉาก 3 มิติ)
export function doInspect(G, part, onChange) {
  const { run, job } = G;
  const st = E.currentStep(run, job);
  if (!st || st.type !== 'inspect') return;
  const r = E.inspectPart(run, job, part);
  if (!r) return;
  G.marks[part] = r.fault ? 'fault' : 'ok';
  G.feedback = { kind: r.fault ? 'ok' : 'info', text: `${DEVICES[st.device].parts[part]}: ${r.note}` };
  G.sound(r.fault ? 'ok' : 'tap');
  onChange();
}
