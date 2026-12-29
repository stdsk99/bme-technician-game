// หน้าจอทั้งหมดของเกม: หน้าแรก แผนผัง ใบงาน ทำงาน เหตุการณ์ สรุปผล สมุดบันทึก วิธีเล่น
import * as E from '../core/engine.js';
import { JOBS, LEVELS } from '../data/jobs.js';
import { DEPARTMENTS, WORKSHOP } from '../data/departments.js';
import { DEVICES } from '../data/devices.js';
import { STAGES } from '../data/stages.js';
import { mapSVG, deviceIcon, logoSVG, techSVG } from './art.js';
import { renderStep, esc } from './steps.js';

const NOTE = 'ตัวเลขทางเทคนิคในเกมเป็นค่าตัวอย่างเพื่อการเรียนรู้ ยังไม่ได้ตรวจกับมาตรฐานหรือคู่มือผู้ผลิต และวิธีปฏิบัติเป็นแนวทางทั่วไป ควรเทียบกับระเบียบของโรงพยาบาลจริง';

function stars(n, max = 3) {
  return `<span class="stars" aria-label="${n} ดาว">${[...Array(max)].map((_, i) => `<i class="${i < n ? 'on' : ''}">★</i>`).join('')}</span>`;
}
function money(n) { return `${n.toLocaleString('th-TH')} บาท`; }
function fmtTime(sec) {
  const s = Math.max(0, Math.round(Math.abs(sec)));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export class Screens {
  constructor(root, app) {
    this.root = root;
    this.app = app; // { save, persist(), sound(kind) }
    this.level = 1;
    this.deptFilter = null;
    this.timer = null;
  }

  stopTimer() { if (this.timer) { clearInterval(this.timer); this.timer = null; } }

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

  refresh() { if (this.current) this.current(); }

  // ---------------- หน้าแรก ----------------
  home() {
    this.stopTimer();
    this.current = () => this.home();
    const s = this.app.save;
    const d = s.settings.difficulty;
    this.root.innerHTML = `<main class="screen home">
      <div class="hero">${logoSVG()}
        <h1>ช่างเครื่องมือแพทย์<br><span>เวรวันนี้</span></h1>
        <p>รับใบแจ้งงานจากแผนกต่าง ๆ ไปตรวจ ซ่อม บำรุงรักษา และทดสอบเครื่องมือแพทย์ โดยให้ความปลอดภัยของผู้ป่วยมาก่อน</p>
      </div>
      <button class="btn primary big" data-act="start">เริ่มเวร</button>
      <section class="card">
        <h2>ระดับความยาก</h2>
        <div class="seg">${Object.values(E.DIFFICULTY).map((x) => `<button class="${x.id === d ? 'on' : ''}" data-diff="${x.id}">${x.name}</button>`).join('')}</div>
        <p class="small">${esc(E.DIFFICULTY[d].note)}</p>
        <label class="toggle"><input type="checkbox" id="teacher" ${s.settings.teacher ? 'checked' : ''}> โหมดครูช่วย แสดงคำใบ้ทุกขั้น (ไม่ได้ดาวเวลา)</label>
      </section>
      <div class="row">
        <button class="btn" data-act="log">สมุดบันทึกงาน</button>
        <button class="btn" data-act="help">วิธีเล่น</button>
      </div>
      <p class="note">${NOTE}</p>
      <button class="link danger" data-act="reset">ล้างข้อมูลการเล่นทั้งหมด</button>
      <p class="credit">รอบ 1 · เกมสำหรับฝึกนักศึกษาเทคโนโลยีสุขภาพ</p>
    </main>`;
    this.root.querySelector('[data-act="start"]').addEventListener('click', () => this.map());
    this.root.querySelectorAll('[data-diff]').forEach((b) => b.addEventListener('click', () => {
      s.settings.difficulty = b.dataset.diff; this.app.persist(); this.home();
    }));
    this.root.querySelector('#teacher').addEventListener('change', (e) => { s.settings.teacher = e.target.checked; this.app.persist(); });
    this.root.querySelector('[data-act="log"]').addEventListener('click', () => this.log());
    this.root.querySelector('[data-act="help"]').addEventListener('click', () => this.help());
    this.root.querySelector('[data-act="reset"]').addEventListener('click', () => this.confirmReset());
  }

  confirmReset() {
    this.modal(`<h2>ล้างข้อมูลทั้งหมด?</h2><p>ดาว เงิน ชื่อเสียง และสมุดบันทึกงานในเครื่องนี้จะหายทั้งหมด</p>
      <div class="row"><button class="btn" data-m="no">ยกเลิก</button><button class="btn danger" data-m="yes">ล้างข้อมูล</button></div>`,
    (m) => { if (m === 'yes') { this.app.reset(); } this.home(); });
  }

  // ---------------- แผนผังโรงพยาบาลและใบงาน ----------------
  map() {
    this.stopTimer();
    this.current = () => this.map();
    const s = this.app.save;
    const unlocked = E.isLevelUnlocked(s, this.level);
    const jobs = JOBS.filter((j) => j.level === this.level);
    const counts = {};
    for (const j of jobs) {
      const c = counts[j.dept] || (counts[j.dept] = { open: 0, total: 0 });
      c.total += 1; if (!s.best[j.id]) c.open += 1;
    }
    const list = jobs.filter((j) => !this.deptFilter || j.dept === this.deptFilter);
    const L = LEVELS.find((l) => l.level === this.level);
    this.root.innerHTML = `${this.topbar()}<main class="screen mapscreen">
      <div class="seg tabs">${LEVELS.map((l) => {
        const ok = E.isLevelUnlocked(s, l.level);
        return `<button class="${l.level === this.level ? 'on' : ''}" data-level="${l.level}">ด่าน ${l.level}${ok ? '' : ' 🔒'}</button>`;
      }).join('')}</div>
      <h2 class="lvname">${esc(L.name)}</h2>
      ${unlocked ? '' : `<div class="locked">ด่านนี้เปิดเมื่อได้ดาวรวม ${L.unlockStars} ดวง ตอนนี้มี ${E.totalStars(s)} ดวง</div>`}
      <div class="mapwrap">${mapSVG(DEPARTMENTS, WORKSHOP, counts)}</div>
      <div class="filter">${this.deptFilter ? `แสดงเฉพาะ ${esc(DEPARTMENTS[this.deptFilter].name)} <button class="link" data-act="clear">แสดงทุกแผนก</button>` : 'แตะแผนกบนแผนผังเพื่อดูเฉพาะงานของแผนกนั้น'}</div>
      <section class="tickets">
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
      </section>
    </main>`;
    this.bindCommon();
    this.root.querySelectorAll('[data-level]').forEach((b) => b.addEventListener('click', () => { this.level = Number(b.dataset.level); this.deptFilter = null; this.map(); }));
    this.root.querySelectorAll('[data-dept]').forEach((g) => {
      const go = () => { this.deptFilter = this.deptFilter === g.dataset.dept ? null : g.dataset.dept; this.map(); };
      g.addEventListener('click', go);
      g.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
    });
    const clr = this.root.querySelector('[data-act="clear"]');
    if (clr) clr.addEventListener('click', () => { this.deptFilter = null; this.map(); });
    this.root.querySelectorAll('[data-job]').forEach((b) => b.addEventListener('click', () => this.brief(E.jobById(b.dataset.job))));
  }

  // ---------------- ใบงาน ----------------
  brief(job) {
    this.stopTimer();
    this.current = () => this.brief(job);
    const s = this.app.save;
    const d = DEPARTMENTS[job.dept];
    const dev = DEVICES[job.device];
    const limit = E.timeLimitFor(job, s.settings.difficulty);
    this.root.innerHTML = `${this.topbar()}<main class="screen brief">
      <div class="paper" style="--dc:${d.color}">
        <div class="ph"><span>ใบแจ้งงาน ${job.id.toUpperCase()}</span><span>${esc(d.name)}</span></div>
        <div class="bubble">${esc(job.symptom)}</div>
        <div class="briefdev">${deviceIcon(job.device)}<div><b>${esc(dev.name)}</b><br><span class="small">${esc(dev.en)}</span><p class="small">${esc(dev.about)}</p></div></div>
        <dl>
          <dt>ช่วงวงจรชีวิตเครื่อง</dt><dd>${esc(STAGES[job.stage].name)}</dd>
          <dt>ความเร่งด่วนของแผนก</dt><dd>${esc(d.urgency)} · ${esc(d.note)}</dd>
          <dt>เวลา</dt><dd>${limit == null ? 'ไม่จับเวลา (ระดับง่าย)' : fmtTime(limit) + ' นาที'}</dd>
          <dt>ค่าตอบแทนเต็ม</dt><dd>${money(job.pay)}</dd>
          <dt>ขั้นตอน</dt><dd>${job.steps.length} ขั้น</dd>
        </dl>
        <div class="starhelp">ดาว 3 ดวง: ปิดงานได้ · ไม่มีข้อผิดพลาดด้านความปลอดภัย · ทันเวลาและไม่ใช้คำใบ้</div>
      </div>
      <div class="row"><button class="btn" data-act="back">กลับแผนผัง</button><button class="btn primary" data-act="go">รับงาน</button></div>
    </main>`;
    this.bindCommon();
    this.root.querySelector('[data-act="back"]').addEventListener('click', () => this.map());
    this.root.querySelector('[data-act="go"]').addEventListener('click', () => this.play(job));
  }

  // ---------------- ทำงาน ----------------
  play(job) {
    this.stopTimer();
    const s = this.app.save;
    const G = {
      job,
      run: E.createRun(job, s.settings.difficulty),
      rng: Math.random,
      shuffle: {},
      showHint: {},
      feedback: null,
      started: Date.now(),
      sound: (k) => this.app.sound(k),
    };
    this.G = G;
    this.current = () => this.drawPlay();
    if (s.settings.teacher) { G.showHint[0] = true; E.useHint(G.run); }
    this.drawPlay();
    this.timer = setInterval(() => this.tick(), 1000);
  }

  elapsed() { return (Date.now() - this.G.started) / 1000; }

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

  drawPlay() {
    const { job, run } = this.G;
    const d = DEPARTMENTS[job.dept];
    const st = E.currentStep(run, job);
    this.root.innerHTML = `<main class="screen play" style="--dc:${d.color}">
      <header class="playtop">
        <button class="iconbtn" data-act="quit" aria-label="ออกจากงาน">✕</button>
        <div class="pt"><div class="pt1">${esc(job.title)}</div><div class="pt2">${d.short} · ${esc(DEVICES[job.device].name)}</div></div>
        <div id="clock" class="clock">…</div>
      </header>
      <div class="progress">${job.steps.map((_, i) => `<i class="${i < run.step ? 'done' : i === run.step ? 'cur' : ''}"></i>`).join('')}</div>
      <div class="counters"><span>ขั้น ${run.step + 1}/${job.steps.length}</span><span>ผิด ${run.mistakes}</span><span class="${run.safety ? 'red' : ''}">ด้านความปลอดภัย ${run.safety}</span>${run.penalty ? `<span>เวลาเพิ่ม ${run.penalty} วิ</span>` : ''}</div>
      <section id="step" class="step"></section>
      ${st.hint && !this.G.showHint[run.step] && !run.stepDone ? '<button class="link" data-act="hint">ขอคำใบ้ (ไม่ได้ดาวเวลา)</button>' : ''}
    </main>`;
    renderStep(this.root.querySelector('#step'), this.G, () => this.drawPlay());
    this.tick();
    this.root.querySelector('[data-act="quit"]').addEventListener('click', () => this.modal(
      `<h2>ออกจากงานนี้?</h2><p>งานนี้จะไม่ถูกบันทึกผล</p><div class="row"><button class="btn" data-m="no">ทำต่อ</button><button class="btn danger" data-m="yes">ออก</button></div>`,
      (m) => { if (m === 'yes') this.map(); }));
    const h = this.root.querySelector('[data-act="hint"]');
    if (h) h.addEventListener('click', () => { this.G.showHint[run.step] = true; E.useHint(run); this.drawPlay(); });
    const n = this.root.querySelector('[data-act="next"]');
    if (n) n.addEventListener('click', () => this.next());
    const sc = this.root.querySelector('#step');
    if (sc && this.G.feedback) sc.querySelector('.fb')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  next() {
    const { job, run } = this.G;
    this.G.feedback = null;
    const r = E.advance(run, job);
    if (this.app.save.settings.teacher && !run.finished) { this.G.showHint[run.step] = true; E.useHint(run); }
    if (r === 'done') return this.result();
    if (r === 'event') return this.event();
    this.drawPlay();
    window.scrollTo({ top: 0 });
  }

  event() {
    const ev = E.eventById(this.G.run.event.id);
    const ord = E.shuffled([...ev.options.keys()]);
    this.app.sound('alarm');
    this.modal(`<div class="evhead">เหตุการณ์ด่วน</div><h2>${esc(ev.title)}</h2><p>${esc(ev.text)}</p>
      <div class="opts">${ord.map((i) => `<button class="opt" data-m="${i}">${esc(ev.options[i].t)}</button>`).join('')}</div>`,
    (m) => {
      const r = E.answerEvent(this.G.run, Number(m));
      this.app.sound(r.ok ? 'ok' : 'bad');
      this.modal(`<h2>${r.ok ? 'ตัดสินใจถูกต้อง' : 'ยังไม่ปลอดภัย'}</h2><p>${esc(r.fb)}</p>
        ${r.ok ? '<p class="small">ได้ชื่อเสียงเพิ่ม 2</p>' : `<p class="small">แนวทางที่ควรทำ: ${esc(r.right)}</p>`}
        <p class="note">${'แนวทางทั่วไป ควรเทียบกับระเบียบของโรงพยาบาลจริง'}</p>
        <div class="row"><button class="btn primary" data-m="ok">กลับไปทำงานต่อ</button></div>`, () => this.drawPlay());
    }, true);
  }

  result() {
    this.stopTimer();
    const { job, run } = this.G;
    const s = this.app.save;
    const before = E.isLevelUnlocked(s, 2);
    const { stars: st, reward } = E.finishRun(s, run, job, this.elapsed());
    this.app.persist();
    const unlockedNow = !before && E.isLevelUnlocked(s, 2);
    this.app.sound(st.count === 3 ? 'win' : 'ok');
    this.current = () => this.drawResult(job, run, st, reward, unlockedNow);
    this.drawResult(job, run, st, reward, unlockedNow);
  }

  drawResult(job, run, st, reward, unlockedNow) {
    const items = [
      [st.done, 'ปิดงานได้'],
      [st.safe, 'ไม่มีข้อผิดพลาดด้านความปลอดภัย'],
      [st.onTime, run.hints ? 'ใช้คำใบ้ จึงไม่ได้ดาวเวลา' : (st.limit == null ? 'ระดับง่าย ไม่จับเวลา' : `ใช้เวลา ${fmtTime(st.used)} จาก ${fmtTime(st.limit)}`)],
    ];
    this.root.innerHTML = `${this.topbar()}<main class="screen result">
      <h1>ปิดงาน ${esc(job.title)}</h1>
      <div class="bigstars">${stars(st.count)}</div>
      <ul class="starlist">${items.map(([ok, t]) => `<li class="${ok ? 'ok' : 'no'}">${ok ? '★' : '☆'} ${esc(t)}</li>`).join('')}</ul>
      <div class="sum">
        <div><b>${money(reward.pay)}</b><span>ค่าตอบแทน</span></div>
        <div><b>${reward.rep >= 0 ? '+' : ''}${reward.rep}</b><span>ชื่อเสียง</span></div>
        <div><b>${money(reward.partsCost)}</b><span>ค่าอะไหล่ของโรงพยาบาล</span></div>
      </div>
      ${unlockedNow ? '<div class="unlock">เปิดด่าน 2 แล้ว: งานใน ICU และ NICU</div>' : ''}
      ${run.mistakeLog.length ? `<section class="card"><h2>สิ่งที่ควรระวัง</h2><ul class="mlist">${run.mistakeLog.map((m) => `<li class="${m.safety ? 'red' : ''}">${m.safety ? 'ความปลอดภัย: ' : ''}${esc(m.text)}</li>`).join('')}</ul></section>` : ''}
      <section class="card"><h2>สิ่งที่ได้เรียนในงานนี้</h2><ul>${job.learn.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></section>
      <div class="row"><button class="btn" data-act="again">ทำงานนี้อีกครั้ง</button><button class="btn primary" data-act="map">กลับแผนผัง</button></div>
    </main>`;
    this.bindCommon();
    this.root.querySelector('[data-act="again"]').addEventListener('click', () => this.brief(job));
    this.root.querySelector('[data-act="map"]').addEventListener('click', () => this.map());
    window.scrollTo({ top: 0 });
  }

  // ---------------- สมุดบันทึกงาน ----------------
  log() {
    this.stopTimer();
    this.current = () => this.log();
    const s = this.app.save;
    const rows = s.log.slice().reverse();
    this.root.innerHTML = `${this.topbar()}<main class="screen logscreen">
      <h1>สมุดบันทึกงาน</h1>
      <p class="small">บันทึกในเครื่องนี้เท่านั้น ${rows.length} ครั้ง</p>
      ${rows.length ? `<div class="tablewrap"><table><thead><tr><th>วันเวลา</th><th>งาน</th><th>ดาว</th><th>ผิด</th><th>ปลอดภัย</th><th>เวลา</th></tr></thead><tbody>
        ${rows.map((r) => `<tr><td>${new Date(r.at).toLocaleString('th-TH', { dateStyle: 'short', timeStyle: 'short' })}</td><td>${esc(r.title)}<br><span class="small">${esc((E.DIFFICULTY[r.difficulty] || {}).name || '')}${r.hints ? ' · ใช้คำใบ้' : ''}</span></td><td>${stars(r.stars)}</td><td>${r.mistakes}</td><td class="${r.safety ? 'red' : ''}">${r.safety}</td><td>${fmtTime(r.seconds)}</td></tr>`).join('')}
      </tbody></table></div>` : '<p>ยังไม่มีงานที่ปิดแล้ว</p>'}
      <div class="row"><button class="btn" data-act="home">กลับหน้าแรก</button></div>
    </main>`;
    this.bindCommon();
  }

  // ---------------- วิธีเล่น ----------------
  help() {
    this.stopTimer();
    this.current = () => this.help();
    this.root.innerHTML = `${this.topbar()}<main class="screen helpscreen">
      <h1>วิธีเล่น</h1>
      <div class="helptech">${`<svg viewBox="0 0 90 100" class="techbig">${techSVG(0, 0, 1)}</svg>`}</div>
      <ol>
        <li>เลือกงานจากแผนผังโรงพยาบาล แต่ละงานมาจากแผนกจริงในโรงพยาบาล</li>
        <li>อ่านใบแจ้งงาน แล้วกดรับงาน</li>
        <li>ทำทีละขั้น มี 5 แบบ: ตัดสินใจ, กดตรวจชิ้นส่วนในภาพเครื่อง, เรียงขั้นตอน, อ่านค่าจากเครื่องวัดแล้วตัดสินผ่านหรือไม่ผ่าน, และเลือกอะไหล่</li>
        <li>ระหว่างทำงานอาจมีเหตุการณ์ด่วน ให้ตัดสินใจโดยคิดถึงผู้ป่วยก่อน</li>
        <li>ได้ดาวสูงสุด 3 ดวงต่องาน ดาวรวม 8 ดวงเปิดด่าน 2</li>
      </ol>
      <h2>ความผิดพลาดด้านความปลอดภัย</h2>
      <p>เช่น ถอดเครื่องที่ผู้ป่วยกำลังใช้โดยไม่มีเครื่องสำรอง ปิดสัญญาณเตือน หรือตัดสินว่าผ่านทั้งที่เครื่องไม่ผ่าน จะเสียดาวความปลอดภัยและชื่อเสียง</p>
      <p class="note">${NOTE}</p>
      <div class="row"><button class="btn primary" data-act="home">กลับหน้าแรก</button></div>
    </main>`;
    this.bindCommon();
  }

  // ---------------- หน้าต่างซ้อน ----------------
  modal(html, onPick, locked = false) {
    const wrap = document.createElement('div');
    wrap.className = 'modal';
    wrap.innerHTML = `<div class="mbox" role="dialog" aria-modal="true">${html}</div>`;
    document.body.appendChild(wrap);
    const close = (v) => { wrap.remove(); onPick && onPick(v); };
    wrap.querySelectorAll('[data-m]').forEach((b) => b.addEventListener('click', () => close(b.dataset.m)));
    if (!locked) wrap.addEventListener('click', (e) => { if (e.target === wrap) { wrap.remove(); } });
    const first = wrap.querySelector('button'); if (first) first.focus();
  }
}
