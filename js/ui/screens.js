// หน้าจอทั้งหมดของเกม ซ้อนบนฉาก 3 มิติ: หน้าแรก แผนผัง ใบงาน ทำงาน เหตุการณ์ สรุปผล สมุดบันทึก วิธีเล่น
// ถ้าเครื่องไม่รองรับ 3 มิติ (world = null) จะใช้ภาพวาดแบนแทนโดยอัตโนมัติ
import * as E from '../core/engine.js?v=6';
import { JOBS, LEVELS } from '../data/jobs.js?v=6';
import { DEPARTMENTS, WORKSHOP } from '../data/departments.js?v=6';
import { DEVICES } from '../data/devices.js?v=6';
import { STAGES } from '../data/stages.js?v=6';
import { mapSVG, deviceIcon, logoSVG, techSVG, instrumentName } from './art.js?v=6';
import { renderStep, esc } from './steps.js?v=6';
import { isFloorDevice } from '../render/layout.js?v=6';

const NOTE = 'ตัวเลขทางเทคนิคในเกมเป็นค่าตัวอย่างเพื่อการเรียนรู้ ยังไม่ได้ตรวจกับมาตรฐานหรือคู่มือผู้ผลิต และวิธีปฏิบัติเป็นแนวทางทั่วไป ควรเทียบกับระเบียบของโรงพยาบาลจริง';

function stars(n, max = 3) {
  return `<span class="stars" aria-label="${n} ดาว">${[...Array(max)].map((_, i) => `<i class="${i < n ? 'on' : ''}">★</i>`).join('')}</span>`;
}
function money(n) { return `${n.toLocaleString('th-TH')} บาท`; }
function fmtTime(sec) {
  const s = Math.max(0, Math.round(Math.abs(sec)));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export class Screens {
  constructor(root, app, world) {
    this.root = root;
    this.app = app;   // { save, persist(), sound(kind), toggleMute(), reset() }
    this.world = world; // ฉาก 3 มิติ หรือ null
    this.level = 1;
    this.deptFilter = null;
    this.timer = null;
    this.busy = false;
    if (world) {
      world.on('room', (id) => this.onRoomTap(id));
      world.on('part', (id) => this.onPartTap(id));
      world.on('rack', (i) => this.onRackTap(i));
      world.on('sound', (k) => this.app.sound(k));
    }
    document.body.classList.toggle('three', !!world);
    // แจ้งฉาก 3 มิติว่าแผงด้านล่างหรือด้านข้างบังจอแค่ไหน เพื่อให้ภาพอยู่กลางพื้นที่ที่เหลือ
    if (world && 'ResizeObserver' in window) {
      this.ro = new ResizeObserver(() => this.syncInset());
      window.addEventListener('resize', () => this.syncInset());
    }
  }

  // ---------------- ส่วนช่วย ----------------
  stopTimer() { if (this.timer) { clearInterval(this.timer); this.timer = null; } }
  refresh() { if (this.current) this.current(); }

  setScreen(html, kind = 'sheet') {
    // ชื่อคลาสของกล่องหลักขึ้นต้นด้วย mode- เพื่อไม่ชนกับคลาส .sheet ของแผงด้านล่าง
    this.root.className = `ui ${kind.split(' ').map((k) => `mode-${k}`).join(' ')}`;
    this.root.innerHTML = html;
    // ปุ่มย่อหรือขยายแผงด้านล่าง เพื่อให้เห็นฉาก 3 มิติมากขึ้น
    const sheet = this.root.querySelector('.sheet');
    if (sheet && this.world && !sheet.classList.contains('small-sheet')) {
      const g = sheet.querySelector('.grab');
      const b = document.createElement('button');
      b.className = 'fold';
      b.type = 'button';
      const label = () => { b.textContent = this.folded ? 'ขยายแผง ▲' : 'ย่อแผง ▼'; b.setAttribute('aria-expanded', String(!this.folded)); };
      label();
      sheet.classList.toggle('folded', !!this.folded);
      b.addEventListener('click', () => { this.folded = !this.folded; sheet.classList.toggle('folded', this.folded); label(); this.syncInset(); });
      if (g) g.replaceWith(b); else sheet.prepend(b);
    }
    if (this.ro) {
      this.ro.disconnect();
      const sh = this.root.querySelector('.sheet');
      if (sh) this.ro.observe(sh);
    }
    this.syncInset();
  }

  syncInset() {
    if (!this.world) return;
    const sh = this.root.querySelector('.sheet');
    const full = this.root.classList.contains('mode-full');
    if (!sh || full) { this.world.setInset(0, 0); return; }
    const r = sh.getBoundingClientRect();
    const side = window.innerWidth >= 900;
    if (side) this.world.setInset(0, Math.round(window.innerWidth - r.left));
    else this.world.setInset(Math.round(window.innerHeight - r.top), 0);
  }

  topbar() {
    const s = this.app.save;
    const rank = E.rankFor(s.rep);
    return `<header class="top">
      <button class="iconbtn" data-act="home" aria-label="หน้าแรก">⌂</button>
      <div class="who2"><div class="rank">${esc(rank.name)}</div>
        <div class="meta">ชื่อเสียง ${s.rep}${rank.next ? ` / ${rank.next.min}` : ''} · ${money(s.money)} · ★ ${E.totalStars(s)}</div></div>
      <button class="iconbtn" data-act="sound" aria-label="เปิดปิดเสียง">${this.app.muted ? '🔇' : '🔊'}</button>
    </header>`;
  }

  bindCommon() {
    this.root.querySelectorAll('[data-act="home"]').forEach((b) => b.addEventListener('click', () => this.home()));
    this.root.querySelectorAll('[data-act="sound"]').forEach((b) => b.addEventListener('click', () => { this.app.toggleMute(); this.refresh(); }));
  }

  labelsFor(level) {
    const s = this.app.save;
    const info = { shop: { name: 'ห้องช่าง', color: '#5b7480' } };
    for (const d of Object.values(DEPARTMENTS)) {
      const jobs = JOBS.filter((j) => j.level === level && j.dept === d.id);
      info[d.id] = { name: d.name, short: d.short, color: d.color, count: jobs.filter((j) => !s.best[j.id]).length, selected: this.deptFilter === d.id };
    }
    return info;
  }

  // ---------------- หน้าแรก ----------------
  home() {
    this.stopTimer();
    this.current = () => this.home();
    if (this.world) { this.world.setupIdle(); this.world.overview(); this.world.setLabels({}); }
    const s = this.app.save;
    const d = s.settings.difficulty;
    this.setScreen(`<main class="panel home">
      <div class="hero">${logoSVG()}
        <h1>ช่างเครื่องมือแพทย์<br><span>เวรวันนี้</span></h1>
        <p>รับใบแจ้งงานจากแผนกต่าง ๆ เดินไปตรวจ ซ่อม บำรุงรักษา และทดสอบเครื่องมือแพทย์ โดยให้ความปลอดภัยของผู้ป่วยมาก่อน</p>
      </div>
      <button class="btn primary big" data-act="start">เลือกงานจากแผนผัง</button>
      ${E.isShiftUnlocked(s)
        ? `<button class="btn big shiftbtn" data-act="shift">โหมดเวร: รับใบงานพร้อมกัน ${E.SHIFT_SIZE} ใบ</button>`
        : `<p class="small center">โหมดเวรเปิดเมื่อผ่านด่าน 2 (ได้ดาวรวม ${LEVELS.find((l) => l.level === 3).unlockStars} ดวง)</p>`}
      <section class="card">
        <h2>ระดับความยาก</h2>
        <div class="seg">${Object.values(E.DIFFICULTY).map((x) => `<button class="${x.id === d ? 'on' : ''}" data-diff="${x.id}">${x.name}</button>`).join('')}</div>
        <p class="small">${esc(E.DIFFICULTY[d].note)}</p>
        <label class="toggle"><input type="checkbox" id="teacher" ${s.settings.teacher ? 'checked' : ''}> โหมดครูช่วย แสดงคำใบ้ทุกขั้น (ไม่ได้ดาวเวลา)</label>
        ${this.world ? `<label class="toggle"><input type="checkbox" id="lowq" ${this.app.lowQuality ? 'checked' : ''}> ภาพแบบประหยัด ไม่มีเงา สำหรับมือถือที่เครื่องช้า (เปิดเกมใหม่จึงมีผล)</label>
          <p class="small">${this.app.autoQuality ? 'ตอนนี้เกมเลือกคุณภาพภาพให้ตามเครื่อง' : 'คุณเลือกคุณภาพภาพเองแล้ว'}${this.world.downgraded ? ' · ลดเป็นแบบประหยัดชั่วคราวเพราะภาพกระตุก' : ''}</p>` : '<p class="small">เครื่องนี้แสดงภาพ 3 มิติไม่ได้ จึงใช้ภาพแบนแทน</p>'}
      </section>
      <div class="row">
        <button class="btn" data-act="log">สมุดบันทึกงาน</button>
        <button class="btn" data-act="help">วิธีเล่น</button>
      </div>
      <p class="note">${NOTE}</p>
      <button class="link danger" data-act="reset">ล้างข้อมูลการเล่นทั้งหมด</button>
      <p class="credit">รอบ 2 · เกมสำหรับฝึกนักศึกษาเทคโนโลยีสุขภาพ</p>
    </main>`, 'full');
    this.root.querySelector('[data-act="start"]').addEventListener('click', () => { this.shift = null; this.map(); });
    const sb = this.root.querySelector('[data-act="shift"]');
    if (sb) sb.addEventListener('click', () => this.shiftStart());
    this.root.querySelectorAll('[data-diff]').forEach((b) => b.addEventListener('click', () => { s.settings.difficulty = b.dataset.diff; this.app.persist(); this.home(); }));
    this.root.querySelector('#teacher').addEventListener('change', (e) => { s.settings.teacher = e.target.checked; this.app.persist(); });
    const lq = this.root.querySelector('#lowq');
    if (lq) lq.addEventListener('change', (e) => this.app.setLowQuality(e.target.checked));
    this.root.querySelector('[data-act="log"]').addEventListener('click', () => this.log());
    this.root.querySelector('[data-act="help"]').addEventListener('click', () => this.help());
    this.root.querySelector('[data-act="reset"]').addEventListener('click', () => this.confirmReset());
  }

  confirmReset() {
    this.modal(`<h2>ล้างข้อมูลทั้งหมด?</h2><p>ดาว เงิน ชื่อเสียง และสมุดบันทึกงานในเครื่องนี้จะหายทั้งหมด</p>
      <div class="row"><button class="btn" data-m="no">ยกเลิก</button><button class="btn danger" data-m="yes">ล้างข้อมูล</button></div>`,
    (m) => { if (m === 'yes') this.app.reset(); this.home(); });
  }

  // ---------------- แผนผังโรงพยาบาลและใบงาน ----------------
  onRoomTap(id) {
    if (this.screen !== 'map') return;
    if (id === 'shop') return;
    this.deptFilter = this.deptFilter === id ? null : id;
    this.map();
  }

  map() {
    this.stopTimer();
    this.screen = 'map';
    this.current = () => this.map();
    const s = this.app.save;
    const unlocked = E.isLevelUnlocked(s, this.level);
    const jobs = JOBS.filter((j) => j.level === this.level);
    const list = jobs.filter((j) => !this.deptFilter || j.dept === this.deptFilter);
    const L = LEVELS.find((l) => l.level === this.level);
    let flat = '';
    if (!this.world) {
      const counts = {};
      for (const j of jobs) { const c = counts[j.dept] || (counts[j.dept] = { open: 0, total: 0 }); c.total += 1; if (!s.best[j.id]) c.open += 1; }
      flat = `<div class="mapwrap">${mapSVG(DEPARTMENTS, WORKSHOP, counts)}</div>`;
    } else {
      this.world.setLabels(this.labelsFor(this.level));
      if (this.world.mode !== 'overview') this.world.overview();
    }
    this.setScreen(`${this.topbar()}
      <section class="sheet mapsheet">
        <div class="grab"></div>
        <div class="seg tabs">${LEVELS.map((l) => {
          const ok = E.isLevelUnlocked(s, l.level);
          return `<button class="${l.level === this.level ? 'on' : ''}" data-level="${l.level}">ด่าน ${l.level}${ok ? '' : ' 🔒'}</button>`;
        }).join('')}</div>
        <h2 class="lvname">${esc(L.name)}</h2>
        ${unlocked ? '' : `<div class="locked">ด่านนี้เปิดเมื่อได้ดาวรวม ${L.unlockStars} ดวง ตอนนี้มี ${E.totalStars(s)} ดวง</div>`}
        ${this.budgetBar(this.level)}
        ${flat}
        <div class="filter">${this.deptFilter ? `แสดงเฉพาะ ${esc(DEPARTMENTS[this.deptFilter].name)} · ความพึงพอใจ ${E.satOf(s, this.deptFilter)}/100 <button class="link" data-act="clear">แสดงทุกแผนก</button>` : 'แตะห้องบนแผนผังเพื่อดูเฉพาะงานของแผนกนั้น'}</div>
        ${this.satList()}
        <div class="tickets">
          ${list.map((j) => {
            const d = DEPARTMENTS[j.dept];
            const b = s.best[j.id] || 0;
            return `<button class="ticket" data-job="${j.id}" ${unlocked ? '' : 'disabled'} style="--dc:${d.color}">
              <div class="tk-ic">${deviceIcon(j.device)}</div>
              <div class="tk-tx"><div class="tk-d">${d.short} · ${esc(DEVICES[j.device].name)}</div>
                <div class="tk-t">${esc(j.title)}</div>
                <div class="tk-s">${esc(STAGES[j.stage].name)}</div></div>
              <div class="tk-st">${stars(b)}</div>
            </button>`;
          }).join('') || '<p class="small">แผนกนี้ไม่มีงานในด่านนี้</p>'}
        </div>
      </section>`);
    this.bindCommon();
    this.root.querySelectorAll('[data-level]').forEach((b) => b.addEventListener('click', () => { this.level = Number(b.dataset.level); this.deptFilter = null; this.map(); }));
    this.root.querySelectorAll('[data-dept]').forEach((g) => {
      const go = () => this.onRoomTap(g.dataset.dept);
      g.addEventListener('click', go);
      g.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
    });
    const clr = this.root.querySelector('[data-act="clear"]');
    if (clr) clr.addEventListener('click', () => { this.deptFilter = null; this.map(); });
    this.root.querySelectorAll('[data-job]').forEach((b) => b.addEventListener('click', () => this.brief(E.jobById(b.dataset.job))));
  }

  budgetBar(level) {
    const s = this.app.save;
    const b = E.budgetFor(level), sp = E.spentFor(s, level);
    const pct = b ? Math.min(100, Math.round((sp / b) * 100)) : 0;
    return `<div class="budget ${sp > b ? 'over' : ''}"><div class="bt">งบอะไหล่ของด่านนี้ ใช้ไป ${money(sp)} จาก ${money(b)}</div><div class="bar"><i style="width:${pct}%"></i></div></div>`;
  }

  satList() {
    const s = this.app.save;
    return `<details class="satlist"><summary>ความพึงพอใจของแผนก</summary><ul>${Object.values(DEPARTMENTS).map((d) => {
      const v = E.satOf(s, d.id);
      return `<li style="--dc:${d.color}"><span>${d.short} ${esc(d.name)}</span><span class="bar"><i style="width:${v}%"></i></span><b>${v}</b></li>`;
    }).join('')}</ul><p class="small">ส่งเครื่องคืนช้า ผิดด้านความปลอดภัย หรือใช้งบอะไหล่เกิน ทำให้แผนกพอใจลดลง</p></details>`;
  }

  // ---------------- ใบงาน ----------------
  brief(job) {
    this.stopTimer();
    this.screen = 'brief';
    this.current = () => this.brief(job);
    const s = this.app.save;
    const d = DEPARTMENTS[job.dept];
    const dev = DEVICES[job.device];
    const limit = E.timeLimitFor(job, s.settings.difficulty);
    const startShop = E.placeAt(job, 0) === 'shop';
    if (this.world) this.world.focusRoom(startShop ? 'shop' : job.dept);
    this.setScreen(`${this.topbar()}
      <section class="sheet brief">
        <div class="grab"></div>
        <div class="paper" style="--dc:${d.color}">
          <div class="ph"><span>ใบแจ้งงาน ${job.id.toUpperCase()}</span><span>${esc(d.name)}</span></div>
          <div class="bubble">${esc(job.symptom)}</div>
          <div class="briefdev">${deviceIcon(job.device)}<div><b>${esc(dev.name)}</b><br><span class="small">${esc(dev.en)}</span><p class="small">${esc(dev.about)}</p></div></div>
          <dl>
            <dt>ช่วงวงจรชีวิตเครื่อง</dt><dd>${esc(STAGES[job.stage].name)}</dd>
            <dt>เครื่องอยู่ที่</dt><dd>${startShop ? 'ห้องช่าง' : esc(d.name)}</dd>
            <dt>ความเร่งด่วนของแผนก</dt><dd>${esc(d.urgency)} · ${esc(d.note)}</dd>
            ${this.shift ? '' : `<dt>ความเร่งด่วนของงาน</dt><dd>${esc(E.PRIORITY_NAME[job.priority] || '')}</dd>`}
            <dt>ความพึงพอใจของแผนก</dt><dd>${E.satOf(s, job.dept)}/100</dd>
            <dt>เวลา</dt><dd>${limit == null ? 'ไม่จับเวลา (ระดับง่าย)' : `${fmtTime(limit)} นาที`}</dd>
            <dt>ค่าตอบแทนเต็ม</dt><dd>${money(job.pay)}</dd>
          </dl>
          <div class="starhelp">ดาว 3 ดวง: ปิดงานได้ · ไม่มีข้อผิดพลาดด้านความปลอดภัย · ทันเวลาและไม่ใช้คำใบ้</div>
        </div>
        <div class="row"><button class="btn" data-act="back">${this.shift ? 'กลับกระดานเวร' : 'กลับแผนผัง'}</button><button class="btn primary" data-act="go">รับงาน</button></div>
      </section>`);
    this.bindCommon();
    this.root.querySelector('[data-act="back"]').addEventListener('click', () => (this.shift ? this.shiftBoard() : this.map()));
    this.root.querySelector('[data-act="go"]').addEventListener('click', () => this.play(job));
  }

  // ---------------- ทำงาน ----------------
  async play(job) {
    this.stopTimer();
    this.screen = 'play';
    const s = this.app.save;
    const G = {
      job,
      run: E.createRun(job, s.settings.difficulty),
      rng: Math.random,
      shuffle: {},
      showHint: {},
      feedback: null,
      marks: {},
      three: !!this.world,
      sound: (k) => this.app.sound(k),
      hooks: {
        partReplaced: (id) => { G.replaced.add(id); if (this.world) { this.world.flashPart(id); this.world.setCues(this.cuesFor(G)); } G.marks[id] = 'ok'; },
        rackMarked: () => { if (this.world) this.world.markRack(this.rackState()); },
        // แตะตรวจชิ้นที่มีอาการ (จุดเสียหรืออาการหลอก): อาการชัดขึ้น
        inspected: (id, r) => { if ((r.fault || r.decoy) && this.world) { G.revealed.add(id); this.world.revealCue(id); } },
      },
      replaced: new Set(),
      revealed: new Set(),
    };
    this.G = G;
    this.current = () => this.drawPlay();
    if (s.settings.teacher) { G.showHint[0] = true; E.useHint(G.run); }
    const place = E.placeAt(job, 0);
    if (this.world) {
      this.world.setLabels({});
      this.world.setupJob(job, place, E.babyAt(job, 0));
      this.world.setCues(this.cuesFor(G));
      const first = job.steps[0].type;
      this.moving(first === 'pick' ? 'ไปที่ชั้นเครื่องสำรอง…' : place === 'shop' ? 'ไปที่โต๊ะช่าง…' : `กำลังเดินไป${DEPARTMENTS[job.dept].name}…`);
      if (first === 'pick') { this.world.showRack(job.device, job.steps[0].options.length); await this.world.goToRack(); }
      else await this.world.goToDevice();
      if (this.G !== G) return;
    }
    G.started = Date.now();
    this.timer = setInterval(() => this.tick(), 1000);
    this.drawPlay();
  }

  // แผงระหว่างตัวช่างเดิน
  moving(text) {
    this.setScreen(`<section class="sheet small-sheet"><div class="moving"><span class="dot"></span>${esc(text)}</div></section>`);
  }

  elapsed() { return this.G.started ? (Date.now() - this.G.started) / 1000 : 0; }

  tick() {
    const el = this.root.querySelector('#clock');
    if (!el || !this.G) return;
    const limit = E.timeLimitFor(this.G.job, this.G.run.difficulty);
    if (limit == null) { el.textContent = `ใช้ไป ${fmtTime(this.elapsed() + this.G.run.penalty)}`; return; }
    const left = limit - this.elapsed() - this.G.run.penalty;
    el.textContent = left >= 0 ? `เหลือ ${fmtTime(left)}` : `เกินเวลา ${fmtTime(left)}`;
    el.classList.toggle('late', left < 0);
    el.classList.toggle('soon', left >= 0 && left < 30);
  }

  // อาการของจุดเสียที่ควรเห็นตอนนี้: ตั้งแต่เริ่มงานจนถึงขั้นถัดจากขั้นตรวจ และหายไปเมื่อเปลี่ยนอะไหล่ชิ้นนั้นแล้ว
  cuesFor(G) {
    const { job, run } = G;
    const out = [];
    job.steps.forEach((st, i) => {
      if (st.type !== 'inspect' || run.step > i + 1) return;
      for (const [part, kind] of Object.entries(st.cues || {})) if (!G.replaced.has(part)) out.push({ part, kind, revealed: G.revealed.has(part) });
      if (st.decoy) out.push({ part: st.decoy.part, kind: st.decoy.look, decoy: true, revealed: G.revealed.has(st.decoy.part) });
    });
    return out;
  }

  // ย้ายกล้องให้เหมาะกับขั้นตอน
  frameStep() {
    const w = this.world; if (!w) return;
    const { job, run } = this.G;
    const st = E.currentStep(run, job);
    w.setCues(this.cuesFor(this.G));
    if (st.type === 'inspect' && this.G.soundStep !== run.step) {
      this.G.soundStep = run.step;
      setTimeout(() => { if (this.G && this.world && this.G.run.step === run.step) this.world.cueSounds(st.need); }, 900);
    }
    w.setBaby(E.babyAt(job, run.step));
    w.setMarks(this.G.marks);
    const place = E.placeAt(job, run.step);
    if (st.type !== 'unbox') w.hideCarton();
    if (st.type === 'measure') {
      w.showInstrument(st.instrument, st.value, st.unit, instrumentName(st.instrument));
      w.focusMeasure();
    } else if (st.type === 'unbox') {
      w.hideInstrument();
      w.showCarton(st.carton);
      w.focusBench();
    } else if (st.type === 'pick') {
      w.hideInstrument();
      if (!w.rack) w.showRack(job.device, st.options.length);
      w.markRack(this.rackState());
      w.focusRack();
    } else {
      w.hideInstrument();
      if (st.type === 'inspect' || st.type === 'parts') w.focusDevice();
      else w.focusRoom(place === 'shop' ? 'shop' : job.dept);
    }
  }

  drawPlay(reframe = true) {
    const { job, run } = this.G;
    const d = DEPARTMENTS[job.dept];
    const st = E.currentStep(run, job);
    this.setScreen(`<header class="playtop" style="--dc:${d.color}">
        <button class="iconbtn" data-act="quit" aria-label="ออกจากงาน">✕</button>
        <div class="pt"><div class="pt1">${esc(job.title)}</div><div class="pt2">${d.short} · ${esc(DEVICES[job.device].name)} · ${E.placeAt(job, run.step) === 'shop' ? 'ห้องช่าง' : esc(d.name)}</div></div>
        <div id="clock" class="clock">…</div>
      </header>
      <section class="sheet playsheet" style="--dc:${d.color}">
        <div class="grab"></div>
        <div class="progress">${job.steps.map((_, i) => `<i class="${i < run.step ? 'done' : i === run.step ? 'cur' : ''}"></i>`).join('')}</div>
        <div class="counters"><span>ขั้น ${run.step + 1}/${job.steps.length}</span><span>ผิด ${run.mistakes}</span><span class="${run.safety ? 'red' : ''}">ด้านความปลอดภัย ${run.safety}</span>${run.penalty ? `<span>เวลาเพิ่ม ${run.penalty} วิ</span>` : ''}</div>
        <div id="step" class="step"></div>
        ${st.hint && !this.G.showHint[run.step] && !run.stepDone ? '<button class="link" data-act="hint">ขอคำใบ้ (ไม่ได้ดาวเวลา)</button>' : ''}
      </section>`, `sheet play-${st.type}`);
    renderStep(this.root.querySelector('#step'), this.G, () => this.drawPlay(false));
    if (this.world) this.world.setMarks(this.G.marks);
    if (reframe) this.frameStep();
    this.tick();
    this.root.querySelector('[data-act="quit"]').addEventListener('click', () => this.modal(
      `<h2>ออกจากงานนี้?</h2><p>งานนี้จะไม่ถูกบันทึกผล</p><div class="row"><button class="btn" data-m="no">ทำต่อ</button><button class="btn danger" data-m="yes">ออก</button></div>`,
      (m) => { if (m === 'yes') { this.G = null; this.stopTimer(); if (this.shift) this.shiftBoard(); else this.map(); } }));
    const h = this.root.querySelector('[data-act="hint"]');
    if (h) h.addEventListener('click', () => { this.G.showHint[run.step] = true; E.useHint(run); if (this.world) this.world.pulseCues(); this.drawPlay(false); });
    const n = this.root.querySelector('[data-act="next"]');
    if (n) n.addEventListener('click', () => this.next());
    const fb = this.root.querySelector('.fb');
    if (fb && fb.scrollIntoView) fb.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  rackState() {
    const { job, run } = this.G;
    const st = E.currentStep(run, job);
    if (!st || st.type !== 'pick') return [];
    return st.options.map((o, i) => (run.tried[`${run.step}:${i}`] ? (o.ok ? 'ok' : 'fault') : null));
  }

  onRackTap(i) {
    if (this.screen !== 'play' || !this.G || this.busy) return;
    const btn = this.root.querySelector(`.pickcard[data-opt="${i}"]`);
    if (btn && !btn.disabled) btn.click();
  }

  onPartTap(id) {
    if (this.screen !== 'play' || !this.G || this.busy) return;
    const st = E.currentStep(this.G.run, this.G.job);
    if (!st || st.type !== 'inspect') return;
    const btn = this.root.querySelector(`[data-chip="${id}"]`);
    if (btn) btn.click();
  }

  async next() {
    if (this.busy) return;
    const G = this.G;
    const { job, run } = G;
    G.feedback = null;
    const before = E.placeAt(job, run.step);
    const wasPick = E.currentStep(run, job).type === 'pick';
    const r = E.advance(run, job);
    if (this.app.save.settings.teacher && !run.finished) { G.showHint[run.step] = true; E.useHint(run); }
    if (r === 'done') return this.result();
    if (wasPick && this.world && E.currentStep(run, job).type !== 'pick') {
      // เลือกเครื่องสำรองแล้ว ถือเครื่องกลับไปที่โต๊ะช่าง (ไม่นับเวลาระหว่างเดิน)
      this.busy = true;
      const t0 = Date.now();
      this.moving('นำเครื่องที่เลือกไปที่โต๊ะช่าง…');
      await this.world.backToDevice();
      if (this.G) this.G.started += Date.now() - t0;
      this.busy = false;
    }
    if (r === 'event') return this.event();
    await this.moveIfNeeded(before);
    if (this.G !== G) return;
    this.drawPlay();
  }

  // ถ้าขั้นต่อไปทำที่ห้องช่าง ให้ช่างนำเครื่องกลับห้องช่างก่อน (ไม่นับเวลาระหว่างเดิน)
  async moveIfNeeded(before) {
    const { job, run } = this.G;
    const after = E.placeAt(job, run.step);
    if (before === after || !this.world) return;
    this.busy = true;
    const t0 = Date.now();
    this.moving(job.device === 'incubator' ? 'กำลังเข็นตู้อบกลับห้องช่าง…' : isFloorDevice(job.device) ? 'กำลังเข็นเครื่องกลับห้องช่าง…' : 'กำลังนำเครื่องกลับห้องช่าง…');
    this.world.hideInstrument();
    await this.world.carryToShop();
    if (this.G) this.G.started += Date.now() - t0;
    this.busy = false;
  }

  event() {
    const G = this.G;
    const ev = E.eventById(G.run.event.id);
    const ord = E.shuffled([...ev.options.keys()]);
    this.app.sound('alarm');
    if (this.world) this.world.alarm(true);
    this.modal(`<div class="evhead">เหตุการณ์ด่วน</div><h2>${esc(ev.title)}</h2><p>${esc(ev.text)}</p>
      <div class="opts">${ord.map((i) => `<button class="opt" data-m="${i}">${esc(ev.options[i].t)}</button>`).join('')}</div>`,
    (m) => {
      const r = E.answerEvent(G.run, Number(m));
      if (this.world) this.world.alarm(false);
      this.app.sound(r.ok ? 'ok' : 'bad');
      this.modal(`<h2>${r.ok ? 'ตัดสินใจถูกต้อง' : 'ยังไม่ปลอดภัย'}</h2><p>${esc(r.fb)}</p>
        ${r.ok ? '<p class="small">ได้ชื่อเสียงเพิ่ม 2</p>' : `<p class="small">แนวทางที่ควรทำ: ${esc(r.right)}</p>`}
        <p class="note">แนวทางทั่วไป ควรเทียบกับระเบียบของโรงพยาบาลจริง</p>
        <div class="row"><button class="btn primary" data-m="ok">กลับไปทำงานต่อ</button></div>`, async () => {
        const prev = E.placeAt(G.job, G.run.step - 1);
        await this.moveIfNeeded(prev);
        if (this.G === G) this.drawPlay();
      }, true);
    }, true);
  }

  result() {
    this.stopTimer();
    const { job, run } = this.G;
    const s = this.app.save;
    const before = LEVELS.filter((l) => E.isLevelUnlocked(s, l.level)).map((l) => l.level);
    const shiftBefore = E.isShiftUnlocked(s);
    const { stars: st, reward } = E.finishRun(s, run, job, this.elapsed());
    if (this.shift && this.shift.active === job.id) { E.shiftRecord(this.shift, job.id, st.count); this.shift.active = null; }
    this.app.persist();
    const opened = LEVELS.filter((l) => E.isLevelUnlocked(s, l.level) && !before.includes(l.level));
    const unlockedNow = [
      ...opened.map((l) => `เปิดด่าน ${l.level} แล้ว: ${l.name.replace(/^ด่าน \d+ /, '')}`),
      ...(!shiftBefore && E.isShiftUnlocked(s) ? ['เปิดโหมดเวรแล้ว เลือกได้ที่หน้าแรก'] : []),
    ];
    this.app.sound(st.count === 3 ? 'win' : 'ok');
    this.screen = 'result';
    if (this.world) { this.world.hideInstrument(); this.world.focusRoom(E.placeAt(job, job.steps.length - 1) === 'shop' ? 'shop' : job.dept); }
    this.current = () => this.drawResult(job, run, st, reward, unlockedNow);
    this.drawResult(job, run, st, reward, unlockedNow);
  }

  drawResult(job, run, st, reward, unlockedNow) {
    const items = [
      [st.done, 'ปิดงานได้'],
      [st.safe, 'ไม่มีข้อผิดพลาดด้านความปลอดภัย'],
      [st.onTime, run.hints ? 'ใช้คำใบ้ จึงไม่ได้ดาวเวลา' : (st.limit == null ? 'ระดับง่าย ไม่จับเวลา' : `ใช้เวลา ${fmtTime(st.used)} จาก ${fmtTime(st.limit)}`)],
    ];
    this.setScreen(`${this.topbar()}<section class="sheet result">
      <div class="grab"></div>
      <h1>ปิดงาน ${esc(job.title)}</h1>
      <div class="bigstars">${stars(st.count)}</div>
      <ul class="starlist">${items.map(([ok, t]) => `<li class="${ok ? 'ok' : 'no'}">${ok ? '★' : '☆'} ${esc(t)}</li>`).join('')}</ul>
      <div class="sum">
        <div><b>${money(reward.pay)}</b><span>ค่าตอบแทน</span></div>
        <div><b>${reward.rep >= 0 ? '+' : ''}${reward.rep}</b><span>ชื่อเสียง</span></div>
        <div><b>${money(reward.partsCost)}</b><span>ค่าอะไหล่ของโรงพยาบาล</span></div>
        <div><b>${reward.sat >= 0 ? '+' : ''}${reward.sat}</b><span>ความพึงพอใจของ${esc(DEPARTMENTS[job.dept].short)} (เป็น ${reward.satNow})</span></div>
      </div>
      <div class="budget ${reward.overBudget ? 'over' : ''}"><div class="bt">งบอะไหล่ของด่าน ${job.level}: ใช้ไป ${money(reward.spent)} จาก ${money(reward.budget)}${reward.overBudget ? ' · เกินงบ แผนกพอใจลดลงและเสียชื่อเสียง' : ''}</div><div class="bar"><i style="width:${Math.min(100, Math.round((reward.spent / reward.budget) * 100))}%"></i></div></div>
      ${unlockedNow.map((t) => `<div class="unlock">${esc(t)}</div>`).join('')}
      ${run.mistakeLog.length ? `<section class="card"><h2>สิ่งที่ควรระวัง</h2><ul class="mlist">${run.mistakeLog.map((m) => `<li class="${m.safety ? 'red' : ''}">${m.safety ? 'ความปลอดภัย: ' : ''}${esc(m.text)}</li>`).join('')}</ul></section>` : ''}
      <section class="card"><h2>สิ่งที่ได้เรียนในงานนี้</h2><ul>${job.learn.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></section>
      ${this.shift
        ? `<div class="row"><button class="btn primary" data-act="board">${E.shiftRemaining(this.shift).length ? 'กลับกระดานเวร เลือกงานถัดไป' : 'ดูสรุปเวร'}</button></div>`
        : `<div class="row"><button class="btn" data-act="again">ทำงานนี้อีกครั้ง</button><button class="btn primary" data-act="map">กลับแผนผัง</button></div>`}
    </section>`);
    this.bindCommon();
    const ag = this.root.querySelector('[data-act="again"]');
    if (ag) ag.addEventListener('click', () => this.brief(job));
    const mp = this.root.querySelector('[data-act="map"]');
    if (mp) mp.addEventListener('click', () => this.map());
    const bd = this.root.querySelector('[data-act="board"]');
    if (bd) bd.addEventListener('click', () => this.shiftBoard());
  }

  // ---------------- โหมดเวร ----------------
  shiftStart() {
    this.shift = E.createShift(this.app.save);
    this.shiftBoard();
  }

  shiftBoard() {
    this.stopTimer();
    const sh = this.shift;
    if (!sh) return this.home();
    const left = E.shiftRemaining(sh);
    if (!left.length) return this.shiftEnd();
    this.screen = 'shift';
    this.current = () => this.shiftBoard();
    if (this.world) {
      this.world.setupIdle();
      const info = { shop: { name: 'ห้องช่าง', color: '#5b7480' } };
      for (const d of Object.values(DEPARTMENTS)) {
        const n = left.filter((id) => E.jobById(id).dept === d.id).length;
        info[d.id] = { name: d.name, short: d.short, color: d.color, count: n };
      }
      this.world.setLabels(info);
      this.world.overview();
    }
    const active = sh.active ? E.jobById(sh.active) : null;
    this.setScreen(`${this.topbar()}
      <section class="sheet mapsheet">
        <div class="grab"></div>
        <h2 class="lvname">กระดานเวร: เหลือ ${left.length} จาก ${sh.jobs.length} งาน</h2>
        <p class="small">ใบงานเข้ามาพร้อมกัน อ่านอาการแล้วเลือกงานที่ควรทำก่อน งานที่มีผู้ป่วยรออยู่ควรได้ทำก่อนงานตามแผน</p>
        <div class="shiftscore">จัดลำดับถูก ${sh.points} จาก ${sh.picks.length} ครั้ง</div>
        ${active ? `<div class="unlock">งานที่เลือกไว้: ${esc(active.title)} <button class="btn primary" data-act="resume">ทำต่อ</button></div>` : ''}
        <div class="tickets">
          ${left.map((id) => {
            const j = E.jobById(id);
            const d = DEPARTMENTS[j.dept];
            return `<button class="ticket shiftticket" data-sjob="${j.id}" ${active ? 'disabled' : ''} style="--dc:${d.color}">
              <div class="tk-ic">${deviceIcon(j.device)}</div>
              <div class="tk-tx"><div class="tk-d">${d.short} · ${esc(DEVICES[j.device].name)}</div>
                <div class="tk-t">${esc(j.title)}</div>
                <div class="tk-s">${esc(j.symptom)}</div></div>
            </button>`;
          }).join('')}
        </div>
        <div class="row"><button class="btn" data-act="endshift">เลิกเวรนี้</button></div>
      </section>`);
    this.bindCommon();
    this.root.querySelectorAll('[data-sjob]').forEach((b) => b.addEventListener('click', () => {
      const job = E.jobById(b.dataset.sjob);
      const r = E.shiftPick(sh, job.id);
      if (!r) return;
      sh.active = job.id;
      this.app.sound(r.ok ? 'ok' : 'bad');
      const best = r.best.map((id) => E.jobById(id));
      this.modal(r.ok
        ? `<h2>จัดลำดับถูก</h2><p>${esc(job.title)} เป็นงานที่เร่งด่วนที่สุดที่เหลืออยู่ (${esc(E.PRIORITY_NAME[job.priority])})</p><div class="row"><button class="btn primary" data-m="ok">อ่านใบงาน</button></div>`
        : `<h2>ยังมีงานที่ด่วนกว่า</h2><p>งานนี้: ${esc(E.PRIORITY_NAME[job.priority])}</p><p>ควรทำก่อน: ${best.map((x) => `${esc(x.title)} (${esc(E.PRIORITY_NAME[x.priority])})`).join(', ')}</p><p class="small">ครั้งนี้ทำงานที่เลือกไปก่อนได้ แต่ไม่ได้คะแนนจัดลำดับ</p><div class="row"><button class="btn primary" data-m="ok">อ่านใบงาน</button></div>`,
      () => this.brief(job), true);
    }));
    const rs = this.root.querySelector('[data-act="resume"]');
    if (rs) rs.addEventListener('click', () => this.brief(active));
    this.root.querySelector('[data-act="endshift"]').addEventListener('click', () => this.modal(
      `<h2>เลิกเวรนี้?</h2><p>งานที่ยังไม่ได้ทำจะไม่นับ และไม่ได้ชื่อเสียงจากการจัดลำดับ</p><div class="row"><button class="btn" data-m="no">ทำต่อ</button><button class="btn danger" data-m="yes">เลิกเวร</button></div>`,
      (m) => { if (m === 'yes') { this.shift = null; this.home(); } }));
  }

  shiftEnd() {
    const sh = this.shift;
    const r = E.shiftFinish(this.app.save, sh);
    this.app.persist();
    this.shift = null;
    this.screen = 'shiftend';
    this.current = () => this.home();
    this.app.sound(r.points === r.max ? 'win' : 'ok');
    if (this.world) { this.world.setupIdle(); this.world.setLabels({}); this.world.focusRoom('shop'); }
    this.setScreen(`${this.topbar()}<section class="sheet result">
      <div class="grab"></div>
      <h1>จบเวร</h1>
      <div class="sum">
        <div><b>${r.points}/${r.max}</b><span>จัดลำดับงานถูก</span></div>
        <div><b>${r.stars}</b><span>ดาวที่ได้ในเวรนี้</span></div>
        <div><b>+${r.rep}</b><span>ชื่อเสียงจากการจัดลำดับ</span></div>
      </div>
      <section class="card"><h2>ลำดับที่คุณเลือก</h2><ol>${sh.picks.map((p) => { const j = E.jobById(p.jobId); return `<li class="${p.ok ? '' : 'red'}">${esc(j.title)} · ${esc(E.PRIORITY_NAME[j.priority])} ${p.ok ? '✓' : '✗'}</li>`; }).join('')}</ol></section>
      <p class="small">หลักคิด: งานที่ผู้ป่วยกำลังรอหรือกระทบการรักษาทันทีมาก่อน งานที่ควรทำในเวรรองลงมา งานตามแผน เช่น ตรวจรับหรือ PM ทำทีหลังได้</p>
      <div class="row"><button class="btn" data-act="home">หน้าแรก</button><button class="btn primary" data-act="again">เริ่มเวรใหม่</button></div>
    </section>`);
    this.bindCommon();
    this.root.querySelector('[data-act="again"]').addEventListener('click', () => this.shiftStart());
  }

  // ---------------- สมุดบันทึกงาน ----------------
  log() {
    this.stopTimer();
    this.screen = 'log';
    this.current = () => this.log();
    const rows = this.app.save.log.slice().reverse();
    this.setScreen(`${this.topbar()}<main class="panel logscreen">
      <h1>สมุดบันทึกงาน</h1>
      <p class="small">บันทึกในเครื่องนี้เท่านั้น ${rows.length} ครั้ง</p>
      ${rows.length ? `<div class="tablewrap"><table><thead><tr><th>วันเวลา</th><th>งาน</th><th>ดาว</th><th>ผิด</th><th>ปลอดภัย</th><th>เวลา</th></tr></thead><tbody>
        ${rows.map((r) => `<tr><td>${new Date(r.at).toLocaleString('th-TH', { dateStyle: 'short', timeStyle: 'short' })}</td><td>${esc(r.title)}<br><span class="small">${esc((E.DIFFICULTY[r.difficulty] || {}).name || '')}${r.hints ? ' · ใช้คำใบ้' : ''}</span></td><td>${stars(r.stars)}</td><td>${r.mistakes}</td><td class="${r.safety ? 'red' : ''}">${r.safety}</td><td>${fmtTime(r.seconds)}</td></tr>`).join('')}
      </tbody></table></div>` : '<p>ยังไม่มีงานที่ปิดแล้ว</p>'}
      <div class="row"><button class="btn" data-act="home">กลับหน้าแรก</button></div>
    </main>`, 'full');
    this.bindCommon();
  }

  // ---------------- วิธีเล่น ----------------
  help() {
    this.stopTimer();
    this.screen = 'help';
    this.current = () => this.help();
    this.setScreen(`${this.topbar()}<main class="panel helpscreen">
      <h1>วิธีเล่น</h1>
      <div class="helptech"><svg viewBox="0 0 90 100" class="techbig">${techSVG(0, 0, 1)}</svg></div>
      <ol>
        <li>เลือกงานจากแผนผังโรงพยาบาล แต่ละงานมาจากแผนกจริงในโรงพยาบาล แตะห้องบนแผนผังเพื่อดูเฉพาะงานของห้องนั้น</li>
        <li>อ่านใบแจ้งงาน แล้วกดรับงาน ตัวช่างจะเดินไปที่เครื่องเอง</li>
        <li>ทำทีละขั้น มี 8 แบบ: ตัดสินใจ, ตรวจชิ้นส่วนของเครื่อง, เรียงขั้นตอน, อ่านค่าจากเครื่องวัดแล้วตัดสินผ่านหรือไม่ผ่าน, เลือกอะไหล่, แกะกล่องตรวจของ, กรอกทะเบียนหรือบันทึก, และเลือกเครื่องสำรองจากชั้น</li>
        <li>บางขั้นเป็นคำถามจากพยาบาลระหว่างอบรม ให้เลือกคำตอบที่ถูกและปลอดภัย</li>
        <li>ตอนตรวจเครื่อง ลากนิ้วเพื่อหมุนเครื่อง ถ่างนิ้วเพื่อซูม บางชิ้นอยู่ด้านหลังเครื่อง เช่น แบตเตอรี่</li>
        <li>ระหว่างทำงานอาจมีเหตุการณ์ด่วน ให้ตัดสินใจโดยคิดถึงผู้ป่วยก่อน</li>
        <li>ได้ดาวสูงสุด 3 ดวงต่องาน ดาวรวม ${LEVELS.slice(1).map((l) => `${l.unlockStars} ดวงเปิดด่าน ${l.level}`).join(', ')}</li>
        <li>แต่ละด่านมีงบอะไหล่ เลือกอะไหล่ผิดก็เสียเงิน ถ้าใช้เกินงบหรือส่งเครื่องคืนช้า แผนกจะพอใจลดลง</li>
        <li>ผ่านด่าน 2 แล้วจะเปิดโหมดเวร ใบงานเข้ามาพร้อมกัน ${E.SHIFT_SIZE} ใบ ต้องเลือกทำงานที่เร่งด่วนที่สุดก่อน</li>
      </ol>
      <h2>ความผิดพลาดด้านความปลอดภัย</h2>
      <p>เช่น ถอดเครื่องที่ผู้ป่วยกำลังใช้โดยไม่มีเครื่องสำรอง ปิดสัญญาณเตือน หรือตัดสินว่าผ่านทั้งที่เครื่องไม่ผ่าน จะเสียดาวความปลอดภัยและชื่อเสียง</p>
      <p class="note">${NOTE}</p>
      <div class="row"><button class="btn primary" data-act="home">กลับหน้าแรก</button></div>
    </main>`, 'full');
    this.bindCommon();
  }

  // ---------------- หน้าต่างซ้อน ----------------
  modal(html, onPick, locked = false) {
    const wrap = document.createElement('div');
    wrap.className = 'modal';
    wrap.innerHTML = `<div class="mbox" role="dialog" aria-modal="true">${html}</div>`;
    document.body.appendChild(wrap);
    const close = (v) => { wrap.remove(); if (onPick) onPick(v); };
    wrap.querySelectorAll('[data-m]').forEach((b) => b.addEventListener('click', () => close(b.dataset.m)));
    if (!locked) wrap.addEventListener('click', (e) => { if (e.target === wrap) wrap.remove(); });
    const first = wrap.querySelector('button'); if (first) first.focus();
  }
}
