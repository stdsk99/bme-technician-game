// วาดขั้นตอนแต่ละชนิด (มินิเกม) และส่งผลการกดไปที่เครื่องคำนวณ
import * as E from '../core/engine.js?v=6';
import { DEVICES } from '../data/devices.js?v=6';
import { deviceSVG, instrumentSVG, instrumentName } from './art.js?v=6';

export function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

const TYPE_LABEL = {
  choice: 'ตัดสินใจ', inspect: 'ตรวจหาจุดเสีย', order: 'เรียงขั้นตอน', measure: 'อ่านค่าและตัดสิน', parts: 'เลือกอะไหล่',
  unbox: 'แกะกล่องตรวจของ', form: 'กรอกบันทึก', pick: 'เลือกเครื่องสำรอง',
};
export function typeLabel(st) {
  if (st.type === 'choice' && st.who) return 'ตอบคำถาม';
  return TYPE_LABEL[st.type] || '';
}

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
  } else if (st.type === 'pick') {
    // ไม่สลับลำดับ เพราะตัวเลือกตรงกับตำแหน่งเครื่องบนชั้น (ซ้าย กลาง ขวา)
    body = `
      <p class="prompt">${esc(st.prompt)}</p>
      ${G.three ? '<p class="how">แตะเครื่องบนชั้นในภาพ หรือแตะการ์ดด้านล่าง</p>' : ''}
      <div class="opts pickcards">
        ${st.options.map((o, i) => {
          const tried = run.tried[`${run.step}:${i}`];
          const state = tried ? (o.ok ? 'right' : 'wrong') : '';
          return `<button class="opt pickcard ${state}" data-opt="${i}" ${tried || run.stepDone ? 'disabled' : ''}>
            <b>${esc(o.t)}</b><ul>${o.details.map((d) => `<li>${esc(d)}</li>`).join('')}</ul>
          </button>`;
        }).join('')}
      </div>`;
  } else if (st.type === 'unbox') {
    const ord = orderFor(G, key, st.items.length);
    const left = st.items.filter((x) => x.bad && !run.found[x.id]).length;
    body = `
      <p class="prompt">${esc(st.prompt)}</p>
      <div class="found">${left ? `เหลืออีก ${left} รายการ · แตะของที่ครบและสภาพดีเสียเวลา ${E.WRONG_INSPECT_PENALTY} วินาที` : 'พบครบแล้ว'}</div>
      <div class="boxlist">
        ${ord.map((i) => {
          const x = st.items[i];
          const seen = run.found[x.id];
          return `<button class="boxitem ${seen ? (x.bad ? 'bad' : 'good') : ''}" data-box="${esc(x.id)}" ${seen || run.stepDone ? 'disabled' : ''}>
            <span class="bi-t">${esc(x.t)}</span>${seen ? `<span class="bi-n">${esc(x.note)}</span>` : '<span class="bi-n">แตะเพื่อตรวจ</span>'}
          </button>`;
        }).join('')}
      </div>`;
  } else if (st.type === 'form') {
    body = `
      <p class="prompt">${esc(st.prompt)}</p>
      <div class="formsheet">
        ${st.fields.map((f, fi) => {
          const done = run.form[fi] != null;
          const ord = orderFor(G, `${key}f${fi}`, f.options.length);
          return `<div class="ffield ${done ? 'done' : ''}"><div class="fl">${esc(f.label)}</div>
            ${done ? `<div class="fv">✓ ${esc(f.options[run.form[fi]])}</div>` : `<div class="fopts">${ord.map((oi) => {
              const tried = run.tried[`${run.step}:f${fi}:${oi}`];
              return `<button class="fopt ${tried ? 'wrong' : ''}" data-field="${fi}" data-fopt="${oi}" ${tried ? 'disabled' : ''}>${esc(f.options[oi])}</button>`;
            }).join('')}</div>`}
          </div>`;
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
        ${Object.keys(run.found).map((p) => `<li class="${st.need.includes(p) ? 'bad' : 'good'}"><b>${esc(dev.parts[p])}</b> ${esc(st.decoy && st.decoy.part === p ? st.decoy.note : (st.notes[p] || 'ปกติ'))}</li>`).join('')}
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
  el.innerHTML = `<div class="steptype">${typeLabel(st)}</div>${body}${hintHtml}${fb}${next}`;

  // ---- ผูกการกด ----
  el.querySelectorAll('[data-opt]').forEach((b) => b.addEventListener('click', () => {
    const r = E.answerOption(run, job, Number(b.dataset.opt));
    if (!r || r.repeat) return;
    G.feedback = { kind: r.ok ? 'ok' : (r.safety ? 'danger' : 'warn'), text: (r.ok ? 'ถูกต้อง ' : (r.safety ? 'อันตรายต่อผู้ป่วย: ' : 'ยังไม่ใช่: ')) + r.fb.replace(/^ถูกต้อง\s*/, '') };
    G.sound(r.ok ? 'ok' : 'bad');
    if (r.ok && st.type === 'parts' && st.part && G.hooks && G.hooks.partReplaced) G.hooks.partReplaced(st.part);
    if (st.type === 'pick' && G.hooks && G.hooks.rackMarked) G.hooks.rackMarked();
    onChange();
  }));
  el.querySelectorAll('[data-box]').forEach((b) => b.addEventListener('click', () => {
    const r = E.unboxTap(run, job, b.dataset.box);
    if (!r) return;
    const it = st.items.find((x) => x.id === b.dataset.box);
    G.feedback = { kind: r.bad ? 'ok' : 'info', text: `${it.t}: ${r.note}` };
    G.sound(r.bad ? 'ok' : 'tap');
    onChange();
  }));
  el.querySelectorAll('[data-fopt]').forEach((b) => b.addEventListener('click', () => {
    const fi = Number(b.dataset.field);
    const r = E.formAnswer(run, job, fi, Number(b.dataset.fopt));
    if (!r || r.repeat) return;
    const f = st.fields[fi];
    G.feedback = r.ok ? (r.complete ? { kind: 'ok', text: 'กรอกครบถูกต้องทุกช่อง' } : null)
      : { kind: f.safety ? 'danger' : 'warn', text: `${f.label}: ยังไม่ใช่ ลองคิดว่าข้อมูลนี้จะใช้ทำอะไรต่อ` };
    G.sound(r.ok ? 'tap' : 'bad');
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
  if (G.hooks && G.hooks.inspected) G.hooks.inspected(part, r);
  G.feedback = { kind: r.fault ? 'ok' : 'info', text: `${DEVICES[st.device].parts[part]}: ${r.note}` };
  G.sound(r.fault ? 'ok' : 'tap');
  onChange();
}
