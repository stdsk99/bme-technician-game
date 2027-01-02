// ฉาก 3 มิติ: กล้องหมุนรอบจุดสนใจ การแตะเลือก ตัวช่างเดิน เครื่องของงาน และเครื่องวัด
import * as THREE from '../../vendor/three.module.min.js?v=6';
import * as M from './models.js?v=6';
import { RoomEnvironment } from '../../vendor/addons/RoomEnvironment.js?v=6';
import { makeCue } from './cues.js?v=6';
import { ROOMS, WARDS, SITE, roomSpots, pathBetween, pathLength, BENCH, SHOP_STAND, SHOP_IDLE, SHOP_BIG, SHOP_BIG_STAND, RACK, RACK_STAND, isFloorDevice, isBedDevice } from './layout.js?v=6';

const MARK = { fault: 0xb91c1c, ok: 0x15803d, glow: 0x0e7c86 };
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const angDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };

export class World {
  static create(canvas, opts) {
    try {
      const probe = document.createElement('canvas');
      if (!(probe.getContext('webgl2') || probe.getContext('webgl'))) return null;
      return new World(canvas, opts);
    } catch (e) {
      console.warn('3D ไม่พร้อม', e);
      return null;
    }
  }

  constructor(canvas, { low = false, depts = {}, labelLayer = null, renderer = null, autoLow = true } = {}) {
    this.autoLow = autoLow;
    this.canvas = canvas;
    this.low = low;
    this.depts = depts;
    this.handlers = {};
    // renderer ส่งเข้ามาได้ เพื่อใช้ทดสอบโดยไม่ต้องมีการ์ดจอ
    this.hq = !low;
    M.setQuality(this.hq);
    this.renderer = renderer || new THREE.WebGLRenderer({ canvas, antialias: !low, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, low ? 1.25 : 2));
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xdff1f2);
    if (this.hq && !renderer) {
      // แบบสวย: ปรับโทนสีแบบภาพยนตร์ เงาจริง และแสงสะท้อนรอบห้อง
      this.renderer.toneMapping = THREE.NeutralToneMapping;
      this.renderer.toneMappingExposure = 0.95;
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      try {
        const pm = new THREE.PMREMGenerator(this.renderer);
        this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
        this.scene.environmentIntensity = 0.32;
        pm.dispose();
      } catch (e) { console.warn('สร้างแสงสะท้อนไม่ได้', e); }
    }
    this.camera = new THREE.PerspectiveCamera(38, 1, 0.03, 200);
    this.view = { target: new THREE.Vector3(0, 0, -0.5), theta: 0.35, phi: 0.82, r: 30 };
    this.limits = { rMin: 8, rMax: 60, phiMin: 0.25, phiMax: 1.35 };
    this.inset = { bottom: 0, right: 0 };
    this.anims = [];
    this.trans = null;
    this.dirty = true;
    this.mode = 'overview';
    this.pickParts = false;
    this.follow = null;

    const hemi = new THREE.HemisphereLight(0xffffff, 0x9fb4b9, this.hq ? 0.75 : 2.2);
    this.scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xfff6ea, this.hq ? 2.6 : 1.6);
    sun.position.set(8, 20, 12);
    this.scene.add(sun);
    this.scene.add(sun.target);
    this.sun = sun;
    if (this.hq) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(2048, 2048);
      sun.shadow.bias = -0.0004;
      sun.shadow.normalBias = 0.02;
      sun.shadow.radius = 3;
    }
    this.alarmLight = new THREE.PointLight(0xff3030, 0, 6);
    this.scene.add(this.alarmLight);

    const H = M.buildHospital(depts);
    this._shadows(H.group, true);
    this.scene.add(H.group);
    this.floors = H.floors;
    this.hospital = H.group;

    // คนในฉาก: ช่าง และพยาบาลประจำแผนก
    this.tech = M.buildTech();
    this.tech.position.set(SHOP_IDLE.x, 0, SHOP_IDLE.z);
    this._shadows(this.tech);
    this.scene.add(this.tech);
    this.nurses = {};
    for (const id of WARDS) {
      const n = id === 'or' ? M.buildORNurse() : M.buildNurse();
      const sp = roomSpots(id).nurse;
      n.position.set(sp.x, 0, sp.z);
      n.rotation.y = Math.atan2(roomSpots(id).device.x - sp.x, roomSpots(id).device.z - sp.z);
      this._shadows(n);
      this.scene.add(n);
      this.nurses[id] = n;
    }

    // ของที่อาจบังกล้อง (ผนัง เตียง ชั้นวาง คน): ซ่อนชั่วคราวเมื่ออยู่ระหว่างกล้องกับสิ่งที่กำลังดู
    this.occluders = [];
    this.hospital.updateMatrixWorld(true);
    for (const o of this.hospital.children) {
      if (o.userData.room || o.userData.floor || o.isLineSegments) continue;
      this.occluders.push({ obj: o, box: new THREE.Box3().setFromObject(o).expandByScalar(0.08) });
    }
    for (const n of Object.values(this.nurses)) { n.updateMatrixWorld(true); this.occluders.push({ obj: n, box: new THREE.Box3().setFromObject(n).expandByScalar(0.05) }); }
    this.occluders.push({ obj: this.tech, box: new THREE.Box3(), dynamic: true });

    this.dev = null;      // เครื่องของงานปัจจุบัน
    this.inst = null;     // เครื่องวัดที่วางอยู่
    this.cart = null;
    this.carton = null;   // กล่องเครื่องใหม่ (แบบฝึกแกะกล่อง)
    this.cueFx = [];      // อาการของจุดเสียที่แสดงอยู่
    this.cueSpec = [];
    this.rack = null;     // เครื่องสำรองบนชั้น (แบบฝึกเลือกเครื่อง)
    this.marks = {};

    this.labelLayer = labelLayer;
    this.labels = {};
    if (labelLayer) this._initLabels();
    this._initInput();
    this.resize();
    window.addEventListener('resize', () => this.resize());
    this.overview(false);
    this.last = performance.now();
    if (!renderer) {
      const loop = (t) => { this._frame(t); requestAnimationFrame(loop); };
      requestAnimationFrame(loop);
    }
  }

  // เปิดเงาให้ชิ้นในกลุ่ม: พื้นรับเงาอย่างเดียว ของอื่นทั้งทอดเงาและรับเงา
  _shadows(obj) {
    if (!this.hq) return obj;
    obj.traverse((o) => {
      if (!o.isMesh) return;
      const flat = o.userData.floor || o.userData.room || o.geometry.type === 'PlaneGeometry';
      o.receiveShadow = true;
      o.castShadow = !flat && !(o.material && o.material.transparent);
    });
    return obj;
  }

  // มือถือที่ช้า: ลดคุณภาพเองระหว่างเล่น (ปิดเงา ลดความละเอียด)
  _downgrade() {
    if (!this.hq || this.downgraded) return;
    this.downgraded = true;
    this.renderer.shadowMap.enabled = false;
    this.sun.castShadow = false;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
    this.scene.traverse((o) => { if (o.isMesh && o.material) o.material.needsUpdate = true; });
    this.resize();
    this.emit('quality', 'low');
  }

  on(name, fn) { this.handlers[name] = fn; }
  emit(name, ...a) { this.handlers[name]?.(...a); }
  invalidate() { this.dirty = true; }

  // ---------------- ป้ายชื่อห้อง (HTML ลอยบนฉาก) ----------------
  _initLabels() {
    for (const id of Object.keys(ROOMS)) {
      const el = document.createElement('button');
      el.className = 'rlabel';
      el.dataset.room = id;
      el.innerHTML = `<span class="rl-n"></span><span class="rl-b"></span>`;
      el.addEventListener('click', () => this.emit('room', id));
      this.labelLayer.appendChild(el);
      this.labels[id] = el;
    }
  }

  setLabels(info) {
    // info: { id: { name, short, color, count } }
    for (const [id, el] of Object.entries(this.labels)) {
      const d = info[id];
      if (!d) { el.style.display = 'none'; continue; }
      el.style.display = '';
      el.style.setProperty('--dc', d.color || '#5b7480');
      const n = el.querySelector('.rl-n');
      n.textContent = '';
      const b1 = document.createElement('b'); b1.textContent = d.short || d.name; n.appendChild(b1);
      if (d.short) { const b2 = document.createElement('small'); b2.textContent = d.name; n.appendChild(b2); }
      const b = el.querySelector('.rl-b');
      b.textContent = d.count ? String(d.count) : '';
      b.style.display = d.count ? '' : 'none';
      el.classList.toggle('sel', !!d.selected);
    }
    this.invalidate();
  }

  _placeLabels() {
    if (!this.labelLayer) return;
    const show = this.mode === 'overview';
    this.labelLayer.classList.toggle('hidden', !show);
    if (!show) return;
    const w = this.renderer.domElement.clientWidth, h = this.renderer.domElement.clientHeight;
    const v = new THREE.Vector3();
    for (const [id, el] of Object.entries(this.labels)) {
      const r = ROOMS[id];
      v.set(r.x, 1.4, r.z).project(this.camera);
      const x = (v.x * 0.5 + 0.5) * w, y = (-v.y * 0.5 + 0.5) * h;
      el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
      el.style.visibility = v.z < 1 ? 'visible' : 'hidden';
    }
  }

  // ---------------- กล้อง ----------------
  setInset(bottom = 0, right = 0) {
    if (this.inset.bottom === bottom && this.inset.right === right) return;
    this.inset = { bottom, right };
    this.resize();
    if (this.mode === 'overview') this.overview(true);
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.canvas.style.width = `${w}px`; this.canvas.style.height = `${h}px`;
    const vw = Math.max(1, w - this.inset.right), vh = Math.max(1, h - this.inset.bottom);
    this.camera.aspect = vw / vh;
    this.camera.setViewOffset(vw, vh, 0, 0, w, h);
    this.camera.updateProjectionMatrix();
    this.vAspect = vw / vh;
    this.invalidate();
  }

  // ระยะกล้องที่ทำให้วงกลมรัศมี R อยู่ในภาพพอดี
  _fit(R) {
    const vf = THREE.MathUtils.degToRad(this.camera.fov) / 2;
    const hf = Math.atan(Math.tan(vf) * (this.vAspect || 1));
    return R / Math.sin(Math.min(vf, hf));
  }

  _applyCamera() {
    const { target, theta, phi, r } = this.view;
    this.camera.position.set(
      target.x + r * Math.sin(phi) * Math.sin(theta),
      target.y + r * Math.cos(phi),
      target.z + r * Math.sin(phi) * Math.cos(theta),
    );
    this.camera.lookAt(target);
  }

  // ย้ายกล้องไปมุมใหม่อย่างนุ่มนวล
  goTo(goal, dur = 0.9) {
    const from = { target: this.view.target.clone(), theta: this.view.theta, phi: this.view.phi, r: this.view.r };
    const to = { target: goal.target.clone(), theta: from.theta + angDiff(from.theta, goal.theta), phi: goal.phi, r: goal.r };
    if (goal.limits) this.limits = goal.limits;
    if (dur <= 0) { Object.assign(this.view, { target: to.target, theta: to.theta, phi: to.phi, r: to.r }); this.invalidate(); return Promise.resolve(); }
    return new Promise((res) => { this.trans = { from, to, t: 0, dur, res }; this.invalidate(); });
  }

  // ระยะกล้องที่ทำให้จุดทั้งหมดอยู่ในพื้นที่ที่มองเห็น (ไม่รวมส่วนที่แผงบัง) โดยไม่ล้นขอบ
  _fitPoints(points, target, theta, phi, margin = 0.06) {
    const w = window.innerWidth, h = window.innerHeight;
    const vw = Math.max(1, w - this.inset.right), vh = Math.max(1, h - this.inset.bottom);
    const xMax = -1 + (2 * vw) / w - margin, xMin = -1 + margin;
    const yMin = 1 - (2 * vh) / h + margin, yMax = 1 - margin;
    const save = { ...this.view, target: this.view.target.clone() };
    const v = new THREE.Vector3();
    const fits = (r) => {
      Object.assign(this.view, { target, theta, phi, r });
      this._applyCamera();
      this.camera.updateMatrixWorld();
      return points.every((p) => { v.copy(p).project(this.camera); return v.x >= xMin && v.x <= xMax && v.y >= yMin && v.y <= yMax && v.z < 1; });
    };
    let lo = 2, hi = 200;
    for (let i = 0; i < 30; i++) { const mid = (lo + hi) / 2; if (fits(mid)) hi = mid; else lo = mid; }
    Object.assign(this.view, save);
    this._applyCamera();
    // จุดกึ่งกลางของภาพไม่ตรงกับกึ่งกลางอาคาร เลื่อนเป้าหมายให้อาคารอยู่กลางพื้นที่ที่เห็น
    return hi;
  }

  overview(anim = true) {
    this.mode = 'overview';
    this.follow = null;
    this.pickParts = false;
    const wide = (this.vAspect || 1) >= 1.1;
    const theta = wide ? Math.PI / 2 - 0.12 : 0.1;
    const phi = 0.62;
    const x0 = SITE.x - SITE.w / 2 + 0.5, x1 = SITE.x + SITE.w / 2 - 0.5;
    const z0 = SITE.z - SITE.d / 2 + 0.8, z1 = SITE.z + SITE.d / 2 - 0.8;
    const pts = [];
    for (const x of [x0, x1]) for (const z of [z0, z1]) for (const y of [0, 1.2]) pts.push(new THREE.Vector3(x, y, z));
    const target = new THREE.Vector3(SITE.x, 0, SITE.z);
    const r = this._fitPoints(pts, target, theta, phi);
    return this.goTo({ target, theta, phi, r, limits: { rMin: 6, rMax: r * 1.5, phiMin: 0.3, phiMax: 1.25 } }, anim ? 0.9 : 0);
  }

  focusRoom(id) {
    this.mode = 'room';
    this.follow = null;
    this.pickParts = false;
    const r0 = ROOMS[id];
    const s = Math.sign(r0.x) || 1;
    const center = id === 'shop' ? new THREE.Vector3(1.2, 0.3, -9.6) : new THREE.Vector3(r0.x + s * 0.8, 0.3, r0.z - 0.7);
    const r = this._fit(id === 'shop' ? 4.4 : 3.6);
    return this.goTo({ target: center, theta: id === 'shop' ? 0.2 : -s * 0.9, phi: 0.92, r, limits: { rMin: 3, rMax: r * 1.6, phiMin: 0.3, phiMax: 1.3 } });
  }

  focusDevice() {
    if (!this.dev) return Promise.resolve();
    this.mode = 'device';
    this.follow = null;
    this.pickParts = true;
    const c = this.dev.model.center.clone().applyMatrix4(this.dev.group.matrixWorld);
    const R = this.dev.model.radius;
    const r = this._fit(R * 1.05);
    const face = this.dev.group.rotation.y; // ด้านหน้าเครื่องหันไปทาง +z ของตัวเอง
    return this.goTo({ target: c, theta: face + 0.35, phi: this.dev.model.viewPhi || 1.12, r, limits: { rMin: r * 0.45, rMax: r * 1.8, phiMin: 0.2, phiMax: 1.75 } });
  }

  // มุมกล้องดูโต๊ะช่าง (แบบฝึกแกะกล่อง)
  focusBench() {
    this.mode = 'measure';
    this.follow = null;
    this.pickParts = false;
    const c = new THREE.Vector3(BENCH.x + 0.1, BENCH.top + 0.12, BENCH.z + 0.05);
    const r = this._fit(0.75);
    return this.goTo({ target: c, theta: 0.25, phi: 0.85, r, limits: { rMin: r * 0.5, rMax: r * 1.8, phiMin: 0.25, phiMax: 1.45 } });
  }

  // มุมกล้องดูชั้นเครื่องสำรอง
  focusRack() {
    this.mode = 'measure';
    this.follow = null;
    this.pickParts = false;
    const c = new THREE.Vector3(RACK.x, RACK.top + 0.15, RACK.z);
    const r = this._fit(1.05);
    return this.goTo({ target: c, theta: 0.1, phi: 0.95, r, limits: { rMin: r * 0.5, rMax: r * 1.8, phiMin: 0.25, phiMax: 1.45 } });
  }

  focusMeasure() {
    if (!this.dev || !this.inst) return this.focusDevice();
    this.mode = 'measure';
    this.follow = null;
    this.pickParts = false;
    const a = this.dev.model.center.clone().applyMatrix4(this.dev.group.matrixWorld);
    const b = new THREE.Vector3(); this.inst.group.getWorldPosition(b); b.y += 0.08;
    const c = a.clone().lerp(b, 0.5);
    const R = Math.max(0.45, a.distanceTo(b) * 0.75);
    const r = this._fit(R);
    const face = this.dev.group.rotation.y;
    return this.goTo({ target: c, theta: face + 0.15, phi: 0.95, r, limits: { rMin: r * 0.5, rMax: r * 1.8, phiMin: 0.25, phiMax: 1.45 } });
  }

  // ---------------- ตัวช่างเดิน ----------------
  walk(to, { carry = null } = {}) {
    const from = { x: this.tech.position.x, z: this.tech.position.z };
    const pts = pathBetween(from, to);
    const L = pathLength(pts);
    if (L < 0.05) return Promise.resolve();
    this.mode = 'follow';
    this.follow = true;
    this.pickParts = false;
    const r = this._fit(4.5);
    this.goTo({ target: new THREE.Vector3(from.x, 0.8, from.z), theta: this.view.theta, phi: 0.85, r, limits: { rMin: 4, rMax: 40, phiMin: 0.3, phiMax: 1.3 } }, 0.6);
    const speed = 3.2;
    const dur = L / speed;
    return new Promise((res) => {
      let t = 0;
      this.anims.push((dt) => {
        t = Math.min(dur, t + dt);
        let d = t * speed; let i = 1;
        while (i < pts.length - 1 && d > Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z)) { d -= Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z); i++; }
        const a = pts[i - 1], b = pts[i];
        const seg = Math.hypot(b.x - a.x, b.z - a.z) || 1;
        const k = Math.min(1, d / seg);
        const x = a.x + (b.x - a.x) * k, z = a.z + (b.z - a.z) * k;
        this.tech.position.set(x, Math.abs(Math.sin(t * 9)) * 0.03, z);
        this.tech.rotation.y = Math.atan2(b.x - a.x, b.z - a.z);
        this._swing(t * 9);
        if (carry) this._carryPose(carry);
        if (this.follow && !this.trans) this.view.target.lerp(new THREE.Vector3(x, 0.8, z), 0.15);
        if (t >= dur) { this._swing(0); this.tech.position.y = 0; res(); return true; }
        return false;
      });
    });
  }

  _swing(p) {
    const L = this.tech.userData.limbs; const a = Math.sin(p) * 0.6;
    L.legL.rotation.x = a; L.legR.rotation.x = -a; L.armL.rotation.x = -a * 0.7; L.armR.rotation.x = a * 0.7;
  }

  _carryPose(obj) {
    // ถือเครื่องเล็กไว้ด้านหน้า หรือเข็นเครื่องใหญ่ไปข้างหน้า
    const big = isFloorDevice(obj.model.kind);
    const f = new THREE.Vector3(0, 0, big ? 0.85 : 0.32).applyAxisAngle(new THREE.Vector3(0, 1, 0), this.tech.rotation.y);
    obj.group.position.set(this.tech.position.x + f.x, big ? 0 : 0.85, this.tech.position.z + f.z);
    obj.group.rotation.y = this.tech.rotation.y + (big ? Math.PI : Math.PI);
    if (!big) { const L = this.tech.userData.limbs; L.armL.rotation.x = -1.2; L.armR.rotation.x = -1.2; }
  }

  faceTo(p) { this.tech.rotation.y = Math.atan2(p.x - this.tech.position.x, p.z - this.tech.position.z); this.invalidate(); }

  // ---------------- เครื่องของงาน ----------------
  _clearDevice() {
    this._disposeCues();
    this.cueSpec = [];
    if (this.dev) { this.scene.remove(this.dev.group); this.dev = null; }
    this.hideInstrument();
    this.hideCarton();
    this.hideRack();
    for (const o of this.hospital.children) if (o.userData.slot) o.userData.slotHidden = false;
  }

  // กลับสู่สภาพว่าง: ไม่มีเครื่องของงาน ช่างยืนในห้องช่าง
  setupIdle() {
    this._clearDevice();
    this.job = null;
    this.alarm(false);
    this.tech.position.set(SHOP_IDLE.x, 0, SHOP_IDLE.z);
    this.tech.rotation.y = 0;
    this._swing(0);
    this.invalidate();
  }

  // วางเครื่องของงานตามตำแหน่ง ('ward' หรือ 'shop')
  setupJob(job, place, baby) {
    this._clearDevice();
    this.job = job;
    this.marks = {};
    this._placeDevice(place, baby);
    // ช่างกลับไปยืนที่ห้องช่างก่อนเริ่มงาน
    const p = place === 'shop' ? this.standFor('shop') : SHOP_IDLE;
    this.tech.position.set(p.x, 0, p.z);
    this._swing(0);
    if (place === 'shop') this.faceTo(this.devicePos());
    this.invalidate();
  }

  _placeDevice(place, baby) {
    const job = this.job;
    const big = isFloorDevice(job.device);
    const bed = isBedDevice(job.device);
    const model = M.buildDevice(job.device, { onBench: place === 'shop' && !big, baby });
    const group = model.group;
    const obj = { model, group, place };
    if (place === 'shop') {
      if (big) { group.position.set(SHOP_BIG.x, 0, SHOP_BIG.z); this._face(group, SHOP_BIG_STAND); }
      else { group.position.set(BENCH.x - 0.15, BENCH.top, BENCH.z + 0.05); this._face(group, SHOP_STAND); }
    } else {
      const sp = roomSpots(job.dept);
      if (bed) {
        group.position.set(sp.bed1.x, 0, sp.bed1.z);
        this._face(group, sp.techBed);
        for (const o of this.hospital.children) if (o.userData.slot === `${job.dept}:bed1`) o.userData.slotHidden = true;
      } else {
        group.position.set(sp.device.x, 0, sp.device.z);
        this._face(group, sp.tech);
      }
    }
    this._shadows(group);
    this.scene.add(group);
    group.updateMatrixWorld(true);
    this.dev = obj;
    this.setMarks(this.marks);
  }

  _face(group, p) { group.rotation.y = Math.atan2(p.x - group.position.x, p.z - group.position.z); }

  devicePos() { return { x: this.dev.group.position.x, z: this.dev.group.position.z }; }

  standFor(place) {
    const dev = this.job && this.job.device;
    if (place === 'shop') return isFloorDevice(dev) ? SHOP_BIG_STAND : SHOP_STAND;
    const sp = roomSpots(this.job.dept);
    return isBedDevice(dev) ? sp.techBed : sp.tech;
  }

  setBaby(on) { if (this.dev && this.dev.model.baby) { this.dev.model.baby.visible = on; this.invalidate(); } }

  // ช่างเดินไปที่เครื่อง (ในแผนกหรือห้องช่าง)
  async goToDevice() {
    const stand = this.standFor(this.dev.place);
    await this.walk(stand);
    this.faceTo(this.devicePos());
  }

  // ยกหรือเข็นเครื่องจากแผนกกลับห้องช่าง
  async carryToShop() {
    if (!this.dev || this.dev.place === 'shop') return;
    const big = isFloorDevice(this.job.device);
    let carried = this.dev;
    if (!big) {
      // เครื่องเล็ก: เปลี่ยนเป็นแบบไม่มีเสา แล้วถือไป
      const marks = this.marks; const baby = false;
      this._disposeCues();
      this.scene.remove(this.dev.group);
      const model = M.buildDevice(this.job.device, { onBench: true, baby });
      this._shadows(model.group);
      carried = { model, group: model.group, place: 'carry' };
      this.scene.add(model.group);
      this.dev = carried; this.setMarks(marks);
      this._applyCues();
    }
    await this.walk(this.standFor('shop'), { carry: carried });
    for (const o of this.hospital.children) if (o.userData.slot === `${this.job.dept}:bed1`) o.userData.slotHidden = false;
    const L = this.tech.userData.limbs; L.armL.rotation.x = 0; L.armR.rotation.x = 0;
    if (big) { carried.group.position.set(SHOP_BIG.x, 0, SHOP_BIG.z); this._face(carried.group, SHOP_BIG_STAND); }
    else { carried.group.position.set(BENCH.x - 0.15, BENCH.top, BENCH.z + 0.05); this._face(carried.group, SHOP_STAND); }
    carried.place = 'shop';
    carried.group.updateMatrixWorld(true);
    this.faceTo(this.devicePos());
    this.invalidate();
  }

  // ---------------- อาการของจุดเสีย ----------------
  // list: [{ part, kind, decoy, revealed }] ตั้งใหม่ทุกขั้น อาการที่มีอยู่แล้วจะไม่สร้างซ้ำ
  setCues(list) {
    this.cueSpec = list.map((c) => ({ ...c }));
    this._applyCues();
  }

  _applyCues() {
    if (!this.dev) return;
    const key = (c) => `${c.part}|${c.kind}|${c.decoy ? 1 : 0}`;
    const want = new Map(this.cueSpec.map((c) => [key(c), c]));
    this.cueFx = this.cueFx.filter((fx) => { if (want.has(key(fx))) return true; fx.dispose(); return false; });
    for (const [k, c] of want) {
      let fx = this.cueFx.find((f) => key(f) === k);
      if (!fx) {
        try { fx = makeCue(this, this.dev.model, c.part, c.kind, c.decoy); } catch (e) { console.warn('แสดงอาการไม่ได้', c, e); fx = null; }
        if (!fx) continue;
        this.cueFx.push(fx);
      }
      fx.level = c.revealed ? 2 : 1;
    }
    this.dev.group.updateMatrixWorld(true);
    this.invalidate();
  }

  _disposeCues() { for (const fx of this.cueFx) fx.dispose(); this.cueFx = []; }

  // แตะตรวจชิ้นที่มีอาการแล้ว: อาการชัดขึ้น และกล้องเข้าใกล้ชิ้นนั้น
  revealCue(part) {
    let hit = false;
    for (const c of this.cueSpec) if (c.part === part) { c.revealed = true; hit = true; }
    for (const fx of this.cueFx) if (fx.part === part) { fx.level = 2; if (fx.sound) this.emit('sound', fx.sound); }
    if (hit) this.focusPart(part);
    this.invalidate();
  }

  // ขอคำใบ้: อาการของจุดเสียชัดขึ้นชั่วครู่
  pulseCues() { for (const fx of this.cueFx) if (!fx.decoy) fx.pulse = 2.5; this.invalidate(); }

  // เสียงของอาการ (เล่นครั้งเดียวเมื่อเริ่มขั้นตรวจ)
  cueSounds(parts) {
    const kinds = new Set(this.cueFx.filter((fx) => !fx.decoy && fx.sound && (!parts || parts.includes(fx.part))).map((fx) => fx.sound));
    for (const k of kinds) this.emit('sound', k);
  }

  focusPart(part) {
    const g = this.dev && this.dev.model.parts[part];
    if (!g) return Promise.resolve();
    // เล็งที่อาการที่มองเห็น ถ้าไม่มีก็เล็งตัวชิ้นส่วน (ไม่รวมสายถ้ามีตัวหลักอยู่)
    g.updateMatrixWorld(true);
    const all = [], fx = [];
    g.traverse((o) => { if (!o.isMesh) return; if (o.userData.cue) { if (o.visible && !o.userData.noFocus) fx.push(o); } else all.push(o); });
    const solid = all.filter((m) => m.geometry.type !== 'TubeGeometry');
    const b = new THREE.Box3();
    for (const m of (fx.length ? fx : solid.length ? solid : all)) b.expandByObject(m);
    if (b.isEmpty()) return Promise.resolve();
    const c = new THREE.Vector3(); b.getCenter(c);
    const sz = new THREE.Vector3(); b.getSize(sz);
    const r = Math.max(this.limits.rMin, this._fit(Math.max(0.14, sz.length() * 0.7)));
    // ชิ้นที่อยู่ด้านหลังเครื่อง: หมุนกล้องไปดูด้านหลัง
    let theta = this.view.theta;
    const local = this.dev.group.worldToLocal(c.clone()).sub(this.dev.model.center);
    if (local.z < -0.05) theta = this.dev.group.rotation.y + Math.PI - 0.5;
    // ชิ้นที่อยู่สูงเหนือศีรษะ (หลอดไฟด้านใต้โคม): มองจากด้านล่างขึ้นไป
    let phi = this.view.phi;
    if (local.y > 0.3) { phi = 2.2; this.limits = { ...this.limits, phiMax: Math.max(this.limits.phiMax ?? 0, 2.3) }; }
    this.mode = 'device'; this.pickParts = true; this.follow = null;
    return this.goTo({ target: c, theta, phi, r: Math.min(r, this.view.r) }, 0.6);
  }

  // ---------------- สีบอกผลการตรวจ ----------------
  setMarks(marks) {
    this.marks = { ...marks };
    if (!this.dev) return;
    for (const [id, g] of Object.entries(this.dev.model.parts)) {
      const m = marks[id];
      const c = m ? MARK[m] : null;
      g.traverse((o) => {
        if (!o.isMesh || !o.material.emissive) return;
        if (o.userData.baseEmissive == null) o.userData.baseEmissive = o.material.emissive.getHex();
        o.material.emissive.setHex(c ?? o.userData.baseEmissive);
      });
    }
    this.invalidate();
  }

  // ชิ้นส่วนกะพริบเมื่อเปลี่ยนอะไหล่
  flashPart(id) {
    const g = this.dev && this.dev.model.parts[id];
    if (!g) return;
    let t = 0;
    this.anims.push((dt) => {
      t += dt;
      const k = Math.sin(t * 12) > 0;
      g.traverse((o) => { if (o.isMesh && o.material.emissive) o.material.emissive.setHex(k ? MARK.ok : (o.userData.baseEmissive ?? 0x000000)); });
      g.scale.setScalar(1 + Math.sin(Math.min(t, 1.2) / 1.2 * Math.PI) * 0.15);
      if (t > 1.4) { g.scale.setScalar(1); this.marks[id] = 'ok'; this.setMarks(this.marks); return true; }
      return false;
    });
  }

  // ---------------- เครื่องวัด ----------------
  showInstrument(type, value, unit, title) {
    this.hideInstrument();
    const I = M.buildInstrument(type);
    const p = this.dev.group.position;
    const yaw = this.dev.group.rotation.y;
    const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)); // ด้านขวาของเครื่องเมื่อมองจากด้านหน้า
    const fwd = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    if (this.dev.place === 'shop' && !isFloorDevice(this.job.device)) {
      I.group.position.set(p.x + right.x * 0.55 + fwd.x * 0.1, BENCH.top, p.z + right.z * 0.55 + fwd.z * 0.1);
    } else {
      // วางบนรถเข็นเล็กหน้าเครื่อง
      this.cart = M.buildTable(0.6, 0.45, 0.8, 0xdfe8ea);
      const cp = new THREE.Vector3(p.x, 0, p.z).addScaledVector(fwd, isFloorDevice(this.job.device) ? 0.75 : 0.55).addScaledVector(right, 0.45);
      this.cart.position.copy(cp); this.cart.rotation.y = yaw;
      this.scene.add(this.cart);
      I.group.position.set(cp.x, 0.8, cp.z);
    }
    I.group.rotation.y = yaw;
    I.screen.material.map = this._lcdTexture(title, value, unit);
    I.screen.material.needsUpdate = true;
    this._shadows(I.group); if (this.cart) this._shadows(this.cart);
    this.scene.add(I.group);
    this.inst = I;
    this.invalidate();
  }

  hideInstrument() {
    if (this.inst) { this.scene.remove(this.inst.group); this.inst = null; }
    if (this.cart) { this.scene.remove(this.cart); this.cart = null; }
    this.invalidate();
  }

  // ---------------- กล่องเครื่องใหม่ ----------------
  showCarton(opts) {
    this.hideCarton();
    const c = M.buildCarton(opts);
    c.position.set(BENCH.x + 0.5, BENCH.top, BENCH.z + 0.02);
    c.rotation.y = 0.15;
    this._shadows(c);
    this.scene.add(c);
    this.carton = c;
    this.invalidate();
  }

  hideCarton() { if (this.carton) { this.scene.remove(this.carton); this.carton = null; this.invalidate(); } }

  // ---------------- ชั้นเครื่องสำรอง ----------------
  // วางเครื่องชนิดเดียวกัน n เครื่องบนชั้น ติดสติกเกอร์ PM และป้ายสถานะ (สีเดียวกันทุกเครื่อง ไม่บอกคำตอบ)
  showRack(deviceId, n = 3) {
    this.hideRack();
    const items = [];
    for (let i = 0; i < n; i++) {
      const m = isFloorDevice(deviceId) ? M.buildDevice(deviceId) : M.buildDevice(deviceId, { onBench: true });
      const x = RACK.x + (i - (n - 1) / 2) * 0.62;
      m.group.position.set(x, isFloorDevice(deviceId) ? 0 : RACK.top, RACK.z);
      m.group.rotation.y = 0;
      const tag = M.box(0.06, 0.04, 0.004, 0xffd166); tag.position.set(x - 0.08, (isFloorDevice(deviceId) ? 0 : RACK.top) + 0.03, RACK.z + 0.24);
      const num = M.box(0.1, 0.05, 0.004, 0xffffff); num.position.set(x + 0.08, (isFloorDevice(deviceId) ? 0 : RACK.top) + 0.03, RACK.z + 0.24);
      const sel = M.box(0.5, 0.01, 0.42, 0x0e7c86, { opacity: 0 });
      sel.position.set(x, (isFloorDevice(deviceId) ? 0 : RACK.top) + 0.006, RACK.z);
      const g = new THREE.Group(); g.add(m.group, tag, num, sel);
      g.traverse((o) => { o.userData.rack = i; });
      this._shadows(g);
      this.scene.add(g);
      items.push({ group: g, sel });
    }
    this.rack = items;
    this.pickRack = true;
    this.invalidate();
  }

  // ไฮไลต์เครื่องบนชั้น: state[i] = 'ok' | 'fault' | null
  markRack(state) {
    if (!this.rack) return;
    this.rack.forEach((it, i) => {
      const m = state[i];
      it.sel.material = M.mat(m === 'ok' ? MARK.ok : m === 'fault' ? MARK.fault : 0x0e7c86, { opacity: m ? 0.55 : 0 });
    });
    this.invalidate();
  }

  hideRack() {
    if (this.rack) { for (const it of this.rack) this.scene.remove(it.group); this.rack = null; }
    this.pickRack = false;
    this.invalidate();
  }

  async goToRack() { await this.walk(RACK_STAND); this.faceTo({ x: RACK.x, z: RACK.z }); }
  async backToDevice() { this.hideRack(); await this.goToDevice(); }

  _lcdTexture(title, value, unit) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 200;
    const x = c.getContext && c.getContext('2d');
    if (!x) return null;
    x.fillStyle = '#12303a'; x.fillRect(0, 0, 512, 200);
    x.fillStyle = '#7ff0c4';
    x.font = '500 26px "IBM Plex Sans Thai", sans-serif';
    x.fillText(title || '', 18, 38);
    const v = String(value);
    x.font = `700 ${v.length > 6 ? 56 : 92}px "IBM Plex Sans Thai", sans-serif`;
    x.textBaseline = 'alphabetic';
    const tw = x.measureText(v).width;
    x.fillText(v, 18, 160);
    x.font = '500 40px "IBM Plex Sans Thai", sans-serif';
    x.fillText(unit || '', Math.min(26 + tw, 440), 160);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  // ---------------- เหตุการณ์ด่วน: ไฟแดงกะพริบ ----------------
  alarm(on) {
    this.alarmOn = on;
    if (on && this.job) {
      const r = ROOMS[this.dev && this.dev.place === 'shop' ? 'shop' : this.job.dept];
      this.alarmLight.position.set(r.x, 2.4, r.z);
    }
    if (!on) this.alarmLight.intensity = 0;
    this.invalidate();
  }

  // ---------------- การแตะ ลาก ซูม ----------------
  _initInput() {
    const el = this.canvas;
    const pts = new Map();
    let g = null;
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('pointerdown', (e) => {
      el.setPointerCapture(e.pointerId);
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY });
      if (pts.size === 2) { const [a, b] = [...pts.values()]; g = { multi: true, d: Math.hypot(a.x - b.x, a.y - b.y), moved: true }; }
      else g = { multi: false, moved: false };
    });
    el.addEventListener('pointermove', (e) => {
      const p = pts.get(e.pointerId);
      if (!p || !g) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.x = e.clientX; p.y = e.clientY;
      if (g.multi && pts.size >= 2) {
        const [a, b] = [...pts.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (g.d > 0) this._zoom(g.d / d);
        g.d = d;
        return;
      }
      if (Math.hypot(e.clientX - p.sx, e.clientY - p.sy) > 8) g.moved = true;
      if (!g.moved) return;
      this.follow = null;
      this.view.theta -= dx * 0.008;
      this.view.phi = THREE.MathUtils.clamp(this.view.phi - dy * 0.006, this.limits.phiMin, this.limits.phiMax);
      this.trans = null;
      this.invalidate();
    });
    const up = (e) => {
      const p = pts.get(e.pointerId);
      pts.delete(e.pointerId);
      if (p && g && !g.moved && !g.multi) this._tap(e.clientX, e.clientY);
      if (pts.size === 0) g = null;
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', (e) => { pts.delete(e.pointerId); if (!pts.size) g = null; });
    el.addEventListener('wheel', (e) => { e.preventDefault(); this._zoom(e.deltaY > 0 ? 1.1 : 0.9); }, { passive: false });
  }

  // ชิ้นส่วนแรกที่รังสีชน: ถ้าชนตัวเครื่องก่อน (ไม่ใช่ชิ้นส่วน) ถือว่าถูกบัง ยกเว้นฝาครอบใสของตู้อบที่มองทะลุได้
  _firstPart(ray) {
    const hits = ray.intersectObject(this.dev.group, true).filter((h) => h.object.visible && h.object.isMesh);
    let hood = null;
    for (const h of hits) {
      const id = h.object.userData.part;
      if (!id) { if (h.object.material && h.object.material.transparent) continue; return hood; }
      if (id === 'hood') { hood = hood || id; continue; }
      return id;
    }
    return hood;
  }

  _zoom(f) {
    this.trans = null;
    this.view.r = THREE.MathUtils.clamp(this.view.r * f, this.limits.rMin, this.limits.rMax);
    this.invalidate();
  }

  _tap(cx, cy) {
    const rect = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((cx - rect.left) / rect.width) * 2 - 1, -((cy - rect.top) / rect.height) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, this.camera);
    if (this.pickRack && this.rack) {
      const hit = ray.intersectObjects(this.rack.map((it) => it.group), true).find((h) => h.object.visible);
      if (hit && hit.object.userData.rack != null) this.emit('rack', hit.object.userData.rack);
      return;
    }
    if (this.pickParts && this.dev) {
      const first = this._firstPart(ray);
      if (first) { this.emit('part', first); return; }
      // ชิ้นเล็กหรือสายเส้นบาง: เลือกชิ้นที่มองเห็นและอยู่ใกล้จุดแตะบนจอที่สุด (ไม่เกิน 34 px)
      let best = null; let bd = 34;
      const v = new THREE.Vector3(); const bb = new THREE.Box3();
      for (const [id, g] of Object.entries(this.dev.model.parts)) {
        if (!g.children.length) continue;
        g.traverse((o) => {
          if (!o.isMesh) return;
          bb.setFromObject(o); if (bb.isEmpty()) return;
          bb.getCenter(v);
          const p3 = v.clone();
          v.project(this.camera);
          const px = (v.x * 0.5 + 0.5) * rect.width + rect.left, py = (-v.y * 0.5 + 0.5) * rect.height + rect.top;
          const d = Math.hypot(px - cx, py - cy);
          if (d >= bd) return;
          // ต้องมองเห็นชิ้นนี้จริง ไม่ถูกตัวเครื่องบัง
          const r2 = new THREE.Raycaster(this.camera.position, p3.clone().sub(this.camera.position).normalize());
          if (this._firstPart(r2) === id) { bd = d; best = id; }
        });
      }
      if (best) this.emit('part', best);
      return;
    }
    if (this.mode === 'overview') {
      const hit = ray.intersectObjects(this.floors, false)[0];
      if (hit) this.emit('room', hit.object.userData.room);
    }
  }

  // ซ่อนสิ่งที่อยู่ระหว่างกล้องกับจุดที่กำลังดู (ใช้เมื่อดูใกล้ ๆ: ห้อง เครื่อง เครื่องวัด)
  _updateOcclusion() {
    const close = this.mode === 'device' || this.mode === 'measure' || this.mode === 'room' || this.mode === 'follow';
    const cam = this.camera.position;
    const targets = [this.view.target.clone()];
    if (close && (this.mode === 'device' || this.mode === 'measure') && this.dev) {
      const b = new THREE.Box3().setFromObject(this.dev.group);
      const c = new THREE.Vector3(); b.getCenter(c);
      targets.push(c, new THREE.Vector3(b.min.x, c.y, c.z), new THREE.Vector3(b.max.x, c.y, c.z), new THREE.Vector3(c.x, c.y, b.min.z), new THREE.Vector3(c.x, c.y, b.max.z), new THREE.Vector3(c.x, b.max.y, c.z), new THREE.Vector3(c.x, b.min.y + 0.1, c.z));
      if (this.inst) { const p = new THREE.Vector3(); this.inst.group.getWorldPosition(p); targets.push(p); }
    }
    const ray = new THREE.Ray(); const hit = new THREE.Vector3();
    for (const oc of this.occluders) {
      let hide = false;
      if (close) {
        if (oc.dynamic) oc.box.setFromObject(oc.obj).expandByScalar(0.05);
        for (const t of targets) {
          const dist = cam.distanceTo(t);
          ray.set(cam, t.clone().sub(cam).normalize());
          if (oc.box.containsPoint(cam)) { hide = true; break; }
          if (ray.intersectBox(oc.box, hit) && cam.distanceTo(hit) < dist - 0.05) {
            // ไม่ซ่อนของที่จุดที่ดูอยู่ข้างใน (เช่น พื้นห้องหรือเตียงที่เครื่องวางอยู่)
            if (!oc.box.containsPoint(t)) { hide = true; break; }
          }
        }
      }
      oc.obj.visible = !hide && !oc.obj.userData.slotHidden;
    }
  }

  // ---------------- วนรอบการวาด ----------------
  _frame(now) {
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    let active = false;
    if (this.trans) {
      const T = this.trans;
      T.t += dt / T.dur;
      const k = ease(Math.min(1, T.t));
      this.view.target.lerpVectors(T.from.target, T.to.target, k);
      this.view.theta = T.from.theta + (T.to.theta - T.from.theta) * k;
      this.view.phi = T.from.phi + (T.to.phi - T.from.phi) * k;
      this.view.r = T.from.r + (T.to.r - T.from.r) * k;
      if (T.t >= 1) { this.trans = null; T.res(); }
      active = true;
    }
    if (this.anims.length) {
      this.anims = this.anims.filter((f) => !f(dt));
      active = true;
    }
    if (this.alarmOn) { this.alarmLight.intensity = 4 + Math.sin(now / 120) * 4; active = true; }
    if (this.cueFx.length && this.mode !== 'overview') { for (const fx of this.cueFx) fx.tick(dt); active = true; }
    // วัดความลื่นช่วงที่ภาพเคลื่อนไหว ถ้าช้ากว่าราว 22 ภาพต่อวินาทีต่อเนื่อง ให้ลดคุณภาพ
    if (this.hq && this.autoLow && !this.downgraded && active) {
      this.perf = this.perf || { t: 0, n: 0 };
      this.perf.t += (now - (this.perf.last ?? now)); this.perf.n += 1;
      if (this.perf.n >= 90) { if (this.perf.t / this.perf.n > 45) this._downgrade(); this.perf = { t: 0, n: 0 }; }
    }
    if (this.perf) this.perf.last = now;
    if (active || this.dirty) {
      if (this.hq && this.sun.castShadow) {
        // ให้กรอบเงาตามจุดที่ดูอยู่ เงาจะคมเมื่อดูใกล้
        const T = this.view.target;
        const size = this.mode === 'overview' ? 19 : this.mode === 'follow' ? 8 : 4;
        this.sun.position.set(T.x + 7, T.y + 16, T.z + 9);
        this.sun.target.position.copy(T);
        const c = this.sun.shadow.camera;
        if (c.right !== size) { c.left = -size; c.right = size; c.top = size; c.bottom = -size; c.near = 1; c.far = 50; c.updateProjectionMatrix(); }
      }
      this._applyCamera();
      this._updateOcclusion();
      this.renderer.render(this.scene, this.camera);
      this._placeLabels();
      this.dirty = false;
    }
  }
}
