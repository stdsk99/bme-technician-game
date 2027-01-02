// อาการของจุดเสียในฉาก 3 มิติ: ลมรั่ว สายพับ ฉนวนแตก บวม เปียก ฝุ่น ไฟกะพริบ จอเปลี่ยน
// แต่ละอาการเป็นวัตถุเล็ก ๆ ที่ติดอยู่กับชิ้นส่วนนั้น (ย้ายตามเครื่องเมื่อยกไปห้องช่าง)
// level 1 = เห็นเล็ก ๆ (ต้องสังเกตเอง), level 2 = ชัดขึ้นหลังแตะตรวจหรือขอคำใบ้
import * as THREE from '../../vendor/three.module.min.js?v=6';
import { variantTexture, canDraw } from './models.js?v=6';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

// วัสดุของอาการ: ใช้แบบไม่สะท้อนแสง เพื่อให้เห็นชัดทั้งแบบสวยและแบบประหยัด
function basic(color, opacity = 1) {
  return new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 });
}
function lit(color, o = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: o.rough ?? 0.5, metalness: o.metal ?? 0, emissive: o.emissive ?? 0, transparent: (o.opacity ?? 1) < 1, opacity: o.opacity ?? 1 });
}
function addMesh(g, geo, material, pos, part) {
  const m = new THREE.Mesh(geo, material);
  m.position.copy(pos);
  m.userData.part = part; // แตะอาการ = แตะชิ้นส่วนนั้น
  m.userData.cue = true;
  g.add(m);
  return m;
}

// ตำแหน่งกลางและขนาดของชิ้นส่วน ในพิกัดของเครื่อง (กลุ่มชิ้นส่วนไม่มีการเลื่อนหรือหมุน)
function partBox(root, g) {
  root.updateMatrixWorld(true);
  const b = new THREE.Box3();
  g.traverse((o) => { if (o.isMesh && !o.userData.cue) { o.geometry.computeBoundingBox(); const bb = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld); b.union(bb); } });
  const inv = root.matrixWorld.clone().invert();
  b.applyMatrix4(inv);
  const c = new THREE.Vector3(); b.getCenter(c);
  const sz = new THREE.Vector3(); b.getSize(sz);
  return { box: b, center: c, size: sz };
}
// เปลี่ยนแสงเรืองของชิ้นส่วน และบอกระบบสีบอกผลว่านี่คือค่าปกติใหม่ (ไม่ให้สีบอกผลเปิดไฟกลับ)
function setGlow(m, hex) { m.material.emissive.setHex(hex); m.userData.baseEmissive = hex; }
function resetGlow(m, hex) { m.material.emissive.setHex(hex); delete m.userData.baseEmissive; }
// จุดบนเส้นสาย แปลงเป็นพิกัดของกลุ่มชิ้นส่วน (สายอาจถูกเลื่อนหรือซ้อนอยู่ในกลุ่มย่อย)
function onTube(g, tube, t) {
  g.updateMatrixWorld(true);
  const rel = g.matrixWorld.clone().invert().multiply(tube.matrixWorld);
  const path = tube.geometry.parameters.path;
  const p = path.getPointAt(t).applyMatrix4(rel);
  const tg = path.getTangentAt(t).transformDirection(rel);
  return { p, tg };
}
const meshes = (g) => { const a = []; g.traverse((o) => { if (o.isMesh && !o.userData.cue) a.push(o); }); return a; };
const tubes = (g) => meshes(g).filter((m) => m.geometry.type === 'TubeGeometry');

// ตัวปล่อยละออง (ลมรั่ว ไอร้อน): ทรงกลมโปร่งแสงลอยออกแล้วจางหาย
class Puffs {
  constructor(g, part, { origin, dir, color = 0xffffff, rate = 1.2, size = 0.012, speed = 0.12, life = 1.1, spread = 0.5, inward = false, max = 10 }) {
    Object.assign(this, { g, part, origin, dir: dir.clone().normalize(), color, rate, size, speed, life, spread, inward });
    this.pool = [];
    this.acc = 0;
    const geo = new THREE.SphereGeometry(1, 8, 6);
    for (let i = 0; i < max; i++) {
      const m = new THREE.Mesh(geo, basic(color, 0.0));
      m.visible = false; m.userData.cue = true; m.userData.part = part; m.raycast = () => {};
      g.add(m); this.pool.push({ m, t: 0, v: new THREE.Vector3() });
    }
  }
  update(dt, level) {
    const rate = this.rate * (level >= 2 ? 4 : 1);
    this.acc += dt * rate;
    while (this.acc >= 1) {
      this.acc -= 1;
      const p = this.pool.find((q) => !q.m.visible);
      if (!p) break;
      const j = V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(this.spread);
      p.v.copy(this.dir).add(j).normalize().multiplyScalar(this.speed * (0.7 + Math.random() * 0.6));
      p.t = 0; p.m.visible = true;
      p.m.position.copy(this.origin);
      if (this.inward) p.m.position.addScaledVector(p.v, this.life);
    }
    for (const p of this.pool) {
      if (!p.m.visible) continue;
      p.t += dt;
      const k = p.t / this.life;
      if (k >= 1) { p.m.visible = false; continue; }
      p.m.position.addScaledVector(p.v, this.inward ? -dt : dt);
      const s = this.size * (level >= 2 ? 1.6 : 1) * (this.inward ? 1.6 - k : 0.6 + k * 1.6);
      p.m.scale.setScalar(s);
      p.m.material.opacity = (level >= 2 ? 0.65 : 0.38) * Math.sin(k * Math.PI);
    }
  }
}

// สายพับหรือหักงอ: เพิ่มรอยพับรูปตัว V บนเส้นสาย
function kinkOn(g, part, tube, t = 0.6, color = null) {
  const r = tube.geometry.parameters.radius;
  const { p, tg } = onTube(g, tube, t);
  const n = new THREE.Vector3(0, 1, 0).cross(tg).normalize();
  if (n.lengthSq() < 0.01) n.set(1, 0, 0);
  const a = p.clone().addScaledVector(tg, -0.035), b = p.clone().addScaledVector(n, 0.03).addScaledVector(tg, 0.0), c = p.clone().addScaledVector(tg, 0.035);
  const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([a, p.clone().lerp(b, 0.6), b, p.clone().lerp(b, 0.6).addScaledVector(tg, 0.02), c], false, 'catmullrom', 0.05), 24, r * 1.25, 8);
  const m = addMesh(g, geo, lit(color ?? tube.material.color.getHex(), { rough: 0.4 }), V(0, 0, 0), part);
  // จุดสีเข้มตรงรอยหัก
  addMesh(g, new THREE.SphereGeometry(r * 1.5, 10, 8), lit(0x1f2a30), b, part);
  return m;
}

// จอเครื่องแสดงอาการ กะพริบสลับสองภาพ
function screenVariant(world, g, variant) {
  if (!canDraw()) return null;
  const face = meshes(g).find((m) => m.material && m.material.map && m.material.isMeshBasicMaterial);
  if (!face) return null;
  const old = face.material.map;
  const tex = [variantTexture(variant, 0), variantTexture(variant, 1)];
  let t = 0; let ph = -1;
  return {
    update(dt, level) {
      t += dt * (level >= 2 ? 2.2 : 1.3);
      const k = Math.floor(t) % 2;
      if (k !== ph) { ph = k; face.material.map = tex[k]; face.material.needsUpdate = true; }
    },
    dispose() { face.material.map = old; face.material.needsUpdate = true; },
  };
}

// ไฟกะพริบ (ไฟพร้อมใช้ ไฟเตือน)
function blink(g, color, speed = 2.5) {
  const ms = meshes(g).filter((m) => m.material && m.material.emissive);
  const keep = ms.map((m) => ({ m, c: m.material.color.getHex(), e: m.material.emissive.getHex() }));
  let t = 0;
  for (const m of ms) m.material.color.setHex(color);
  return {
    update(dt, level) {
      t += dt * speed * (level >= 2 ? 1.8 : 1);
      const on = Math.sin(t * Math.PI) > 0;
      for (const m of ms) setGlow(m, on ? color : 0x000000);
    },
    dispose() { for (const k of keep) { k.m.material.color.setHex(k.c); resetGlow(k.m, k.e); } },
  };
}

function tint(g, color, amount) {
  const ms = meshes(g);
  const keep = ms.map((m) => ({ m, c: m.material.color.getHex() }));
  for (const m of ms) if (m.material.color) m.material.color.lerp(new THREE.Color(color), amount);
  return () => { for (const k of keep) k.m.material.color.setHex(k.c); };
}

// ฝุ่นจุดเล็ก ๆ บนผิวชิ้นส่วน
function specks(g, part, info, n, color, face = 'z') {
  const { box } = info; const out = [];
  let seed = 11;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < n; i++) {
    const p = V(box.min.x + rnd() * (box.max.x - box.min.x), box.min.y + rnd() * (box.max.y - box.min.y), box.min.z + rnd() * (box.max.z - box.min.z));
    if (face === 'z') p.z = box.max.z + 0.002; else if (face === 'x') p.x = box.max.x + 0.002; else p.z = box.min.z - 0.002;
    out.push(addMesh(g, new THREE.BoxGeometry(0.006 + rnd() * 0.01, 0.004 + rnd() * 0.008, 0.003), lit(color, { rough: 1 }), p, part));
  }
  return out;
}

// หน้าของชิ้นส่วน (ด้านที่หันออกมากที่สุด) สำหรับวางรอยถลอกหรือสติกเกอร์
function frontFace(info) {
  const { box, size } = info;
  // ชิ้นที่บางตามแกน x (เช่น แผ่นกรองด้านข้าง) ใช้ด้าน x
  if (size.x < size.z * 0.4) return 'x';
  return 'z';
}

// ---------------- อาการแต่ละชนิด ----------------
// แต่ละฟังก์ชันคืน { update(dt, level), dispose(), sound? }
const CUES = {
  pinch(w, root, g, part) {
    const ms = meshes(g);
    const wheel = ms.find((m) => m.geometry.type === 'CylinderGeometry');
    const y0 = wheel ? wheel.position.y : 0;
    if (wheel) wheel.position.y -= 0.018;
    const info = partBox(root, g);
    const band = addMesh(g, new THREE.BoxGeometry(0.03, 0.008, 0.03), lit(0xffffff, { rough: 0.3 }), info.center.clone().add(V(-0.012, -0.03, 0)), part);
    let t = 0;
    return { update(dt, level) { t += dt; band.scale.y = 1 + (level >= 2 ? 0.6 * Math.abs(Math.sin(t * 4)) : 0); }, dispose() { if (wheel) wheel.position.y = y0; } };
  },
  kink(w, root, g, part) {
    const tb = tubes(g)[0];
    if (tb) kinkOn(g, part, tb, 0.66);
    // เครื่องให้สารน้ำเตือนว่าสายอุดตัน
    const scr = root.userData.parts && root.userData.parts.screen ? screenVariant(w, root.userData.parts.screen, 'occlusion') : null;
    return { update(dt, level) { scr && scr.update(dt, level); }, dispose() { scr && scr.dispose(); } };
  },
  kinkspo2(w, root, g, part) {
    const tb = tubes(g)[0]; if (tb) kinkOn(g, part, tb, 0.5);
    const scr = root.userData.parts.screen ? screenVariant(w, root.userData.parts.screen, 'spo2drop') : null;
    return { update(dt, level) { scr && scr.update(dt, level); }, dispose() { scr && scr.dispose(); } };
  },
  kinkecg(w, root, g, part) {
    const tb = tubes(g)[0]; if (tb) kinkOn(g, part, tb, 0.55);
    const scr = root.userData.parts.screen ? screenVariant(w, root.userData.parts.screen, 'ecgdrop') : null;
    return { update(dt, level) { scr && scr.update(dt, level); }, dispose() { scr && scr.dispose(); } };
  },
  crack(w, root, g, part) {
    const tb = tubes(g)[0];
    if (tb) {
      const { p, tg } = onTube(g, tb, 0.8);
      const r = tb.geometry.parameters.radius;
      // ฉนวนแตกเป็นช่องยาว เห็นลวดทองแดงข้างใน
      const gap = addMesh(g, new THREE.CylinderGeometry(r * 1.02, r * 1.02, 0.05, 12), lit(0x2a2a2a, { rough: 0.9 }), p.clone(), part);
      gap.quaternion.setFromUnitVectors(V(0, 1, 0), tg);
      for (let i = 0; i < 3; i++) {
        const m = addMesh(g, new THREE.CylinderGeometry(r * 0.32, r * 0.32, 0.052, 6), lit(0xe08a2e, { rough: 0.25, metal: 0.8, emissive: 0x3a1a00 }), p.clone().add(V((i - 1) * r * 0.55, r * 0.75, 0)), part);
        m.quaternion.setFromUnitVectors(V(0, 1, 0), tg);
      }
      for (const k of [-1, 1]) {
        const f = addMesh(g, new THREE.TorusGeometry(r * 1.05, r * 0.25, 6, 12, Math.PI * 1.2), lit(0x2f3b40), p.clone().addScaledVector(tg, k * 0.028), part);
        f.quaternion.setFromUnitVectors(V(0, 0, 1), tg);
      }
    }
    return { update() {}, dispose() {} };
  },
  swell(w, root, g, part) {
    const ms = meshes(g); const b = ms[0];
    const info = partBox(root, g);
    const s0 = b ? b.scale.clone() : null;
    if (b) b.scale.z *= 3.2;
    const bulge = addMesh(g, new THREE.SphereGeometry(1, 18, 12), lit(0x7fbf72, { rough: 0.5 }), info.center.clone().add(V(0, 0, -0.012)), part);
    bulge.scale.set(info.size.x * 0.42, info.size.y * 0.42, 0.018);
    let t = 0;
    return { update(dt, level) { t += dt; if (level >= 2) bulge.scale.z = 0.018 * (1 + 0.15 * Math.sin(t * 5)); }, dispose() { if (b) b.scale.copy(s0); } };
  },
  cuffleak(w, root, g, part) {
    const ms = meshes(g);
    const cuff = ms.find((m) => m.geometry.type !== 'TubeGeometry') || ms[ms.length - 1];
    const s0 = cuff.scale.clone();
    const info = partBox(root, g);
    const origin = V(info.box.max.x - 0.01, cuff.position.y + 0.01, cuff.position.z + 0.02);
    const puffs = new Puffs(g, part, { origin, dir: V(1, 0.6, 0.4), rate: 1.6, size: 0.01, speed: 0.15 });
    let t = 0;
    return {
      sound: 'hiss',
      update(dt, level) {
        t += dt;
        // พองแล้วยุบเร็ว เพราะลมรั่ว
        const k = (t % 2.2) / 2.2;
        const inflate = k < 0.55 ? k / 0.55 : Math.max(0, 1 - (k - 0.55) / 0.18);
        cuff.scale.set(s0.x, s0.y * (1 + 1.4 * inflate), s0.z * (1 + 0.35 * inflate));
        puffs.update(dt, inflate > 0.2 ? level : 0.2);
      },
      dispose() { cuff.scale.copy(s0); },
    };
  },
  dangle(w, root, g, part) {
    const ms = meshes(g).filter((m) => m.geometry.type !== 'TubeGeometry');
    const keep = ms.map((m) => ({ m, p: m.position.clone(), r: m.rotation.clone() }));
    const lift = part === 'skinprobe' ? V(0.02, 0.13, -0.02) : V(0.04, -0.07, 0.05);
    for (const m of ms) { m.position.add(lift); m.rotation.x += 0.9; m.rotation.z += 0.4; }
    // ไฟแดงของหัววัดส่องออกมาเห็นได้ เพราะไม่มีนิ้วบัง
    const led = ms.find((m) => m.material.emissive && m.material.color.getHex() === 0xff4d4d);
    const ledE = led ? led.material.emissive.getHex() : 0;
    if (led) setGlow(led, 0xff2020);
    let t = 0;
    return {
      update(dt, level) { t += dt; const sw = Math.sin(t * 1.6) * (level >= 2 ? 0.25 : 0.12); for (const k of keep) k.m.rotation.z = k.r.z + 0.4 + sw; },
      dispose() { for (const k of keep) { k.m.position.copy(k.p); k.m.rotation.copy(k.r); } if (led) resetGlow(led, ledE); },
    };
  },
  wet(w, root, g, part) {
    const tb = tubes(g)[0];
    const p0 = tb ? onTube(g, tb, 0.04).p : partBox(root, g).center;
    const drops = [];
    for (let i = 0; i < 6; i++) drops.push(addMesh(g, new THREE.SphereGeometry(0.006 + (i % 3) * 0.002, 10, 8), lit(0xbfe8ff, { rough: 0.02, opacity: 0.8 }), p0.clone().add(V((i - 3) * 0.012, (i % 2) * 0.015 - 0.01, -0.004)), part));
    const film = addMesh(g, new THREE.CircleGeometry(0.035, 20), lit(0x9fd4ef, { rough: 0.02, opacity: 0.35 }), p0.clone().add(V(0, 0, -0.003)), part);
    film.rotation.y = Math.PI;
    const drip = addMesh(g, new THREE.SphereGeometry(0.006, 10, 8), lit(0xbfe8ff, { rough: 0.02, opacity: 0.85 }), p0.clone(), part);
    let t = 0;
    return { update(dt, level) { t += dt * (level >= 2 ? 1.6 : 1); const k = t % 1.6; drip.position.set(p0.x + 0.004, p0.y - 0.012 - k * k * 0.06, p0.z - 0.004); drip.visible = k < 1.2; }, dispose() {} };
  },
  cold(w, root, g) {
    const ms = meshes(g); const keep = ms.map((m) => ({ m, c: m.material.color.getHex(), e: m.material.emissive ? m.material.emissive.getHex() : 0 }));
    for (const m of ms) { m.material.color.setHex(0x8a9093); if (m.material.emissive) setGlow(m, 0); }
    return { update() {}, dispose() { for (const k of keep) { k.m.material.color.setHex(k.c); if (k.m.material.emissive) resetGlow(k.m, k.e); } } };
  },
  sun(w, root, g, part) {
    const info = partBox(root, g);
    // ลำแสงแดดจากหน้าต่าง (ด้านบนเฉียง) ลงบนฝาครอบ
    const top = info.center.clone().add(V(-0.9, 1.3, -0.5));
    const end = info.center.clone().add(V(0, info.size.y * 0.5, 0));
    const len = top.distanceTo(end);
    const beam = addMesh(g, new THREE.CylinderGeometry(0.2, 0.34, len, 16, 1, true), basic(0xffe08a, 0.1), top.clone().lerp(end, 0.5), part);
    beam.material.side = THREE.DoubleSide; beam.raycast = () => {}; beam.userData.noFocus = true;
    beam.quaternion.setFromUnitVectors(V(0, 1, 0), top.clone().sub(end).normalize());
    const glare = addMesh(g, new THREE.PlaneGeometry(info.size.x * 0.7, info.size.z * 0.7), basic(0xfff2b8, 0.35), end.clone().add(V(0, 0.004, 0)), part);
    glare.rotation.x = -Math.PI / 2; glare.raycast = () => {};
    let t = 0;
    return { update(dt, level) { t += dt; beam.material.opacity = (level >= 2 ? 0.2 : 0.1) + 0.03 * Math.sin(t * 2); glare.material.opacity = level >= 2 ? 0.55 : 0.32; }, dispose() {} };
  },
  tearleak(w, root, g, part) {
    const ms = meshes(g); const ring = ms[ms.length - 1] || ms[0];
    const c = ring.position.clone();
    // ช่องฉีกบนยางขอบ
    addMesh(g, new THREE.BoxGeometry(0.03, 0.02, 0.01), lit(0x1f2a30), c.clone().add(V(0.05, 0.045, 0.002)), part);
    const puffs = new Puffs(g, part, { origin: c.clone().add(V(0.05, 0.05, 0.01)), dir: V(0.3, 1, 0.6), color: 0xffd6a0, rate: 1.2, size: 0.012, speed: 0.1, life: 1.4 });
    return { sound: 'hiss', update(dt, level) { puffs.update(dt, level); }, dispose() {} };
  },
  dirty(w, root, g, part) {
    const undo = tint(g, 0x6b5a45, 0.62);
    const info = partBox(root, g);
    specks(g, part, info, 14, 0x5a4a3a, frontFace(info));
    return { update() {}, dispose() { undo(); } };
  },
  lowbatt(w, root, g) {
    const kind = root.userData.kind;
    const P = root.userData.parts;
    const scr = P.screen ? screenVariant(w, P.screen, kind === 'defib' ? 'lowbatt_defib' : 'lowbatt_syringe') : null;
    const bl = kind === 'defib' && P.readylight ? blink(P.readylight, 0xf2c94c, 1.6) : null;
    return { sound: 'beep', update(dt, level) { scr && scr.update(dt, level); bl && bl.update(dt, level); }, dispose() { scr && scr.dispose(); bl && bl.dispose(); } };
  },
  suckleak(w, root, g, part) {
    const ms = meshes(g); const lid = ms[0]; const r0 = lid.rotation.clone();
    lid.rotation.z += 0.09;
    const info = partBox(root, g);
    const puffs = new Puffs(g, part, { origin: V(info.box.max.x, info.center.y, info.center.z + 0.02), dir: V(1, 0.3, 0.5), rate: 2.4, size: 0.014, speed: 0.12, inward: true, color: 0xeaf6ff });
    return { sound: 'hiss', update(dt, level) { puffs.update(dt, level); }, dispose() { lid.rotation.copy(r0); } };
  },
  wetfilter(w, root, g) {
    const undo = tint(g, 0xc9a94a, 0.75);
    const can = root.userData.parts.canister;
    let liq = null; let s0; let y0;
    if (can) {
      const cm = meshes(can); liq = cm[1];
      if (liq) { s0 = liq.scale.clone(); y0 = liq.position.y; liq.scale.y = 2.9; liq.position.y = y0 + 0.04 * 1.9 / 2 + 0.0; }
    }
    return { update() {}, dispose() { undo(); if (liq) { liq.scale.copy(s0); liq.position.y = y0; } } };
  },
  ledsout(w, root, g, part) {
    const ms = meshes(g); const off = [1, 4, 7, 10].map((i) => ms[i]).filter(Boolean);
    const keep = off.map((m) => ({ m, c: m.material.color.getHex(), e: m.material.emissive.getHex() }));
    for (const m of off) { m.material.color.setHex(0x1f2a2e); setGlow(m, 0); }
    const undo = tint(root.userData.parts.lamphead || g, 0x9a9a9a, 0.25);
    // แสงบนพื้นใต้โคม เป็นหย่อม
    let pool = null;
    if (canDraw()) {
      const c = document.createElement('canvas'); c.width = c.height = 128;
      const x = c.getContext('2d');
      const gr = x.createRadialGradient(64, 64, 4, 64, 64, 62); gr.addColorStop(0, 'rgba(120,190,255,0.9)'); gr.addColorStop(1, 'rgba(120,190,255,0)');
      x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
      x.fillStyle = 'rgba(0,0,0,1)'; x.globalCompositeOperation = 'destination-out';
      for (const [px, py] of [[40, 50], [86, 44], [52, 90], [92, 86]]) { x.beginPath(); x.arc(px, py, 16, 0, Math.PI * 2); x.fill(); }
      const tex = new THREE.CanvasTexture(c);
      pool = addMesh(g, new THREE.PlaneGeometry(0.9, 0.7), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }), V(0, 0.012, 0.35), part);
      pool.rotation.x = -Math.PI / 2; pool.raycast = () => {}; pool.userData.noFocus = true;
    }
    return { update() {}, dispose() { for (const k of keep) { k.m.material.color.setHex(k.c); resetGlow(k.m, k.e); } undo(); } };
  },
  hourshigh(w, root, g) {
    const scr = screenVariant(w, g, 'hours');
    return { update(dt, level) { scr && scr.update(dt, level); }, dispose() { scr && scr.dispose(); } };
  },
  smallsyringe(w, root, g) {
    const ms = meshes(g); const keep = ms.map((m) => ({ m, s: m.scale.clone() }));
    for (const m of ms) m.scale.set(m.scale.x * 0.55, m.scale.y * 0.62, m.scale.z * 0.55);
    return { update() {}, dispose() { for (const k of keep) k.m.scale.copy(k.s); } };
  },
  syringe50(w, root, g) {
    const scr = screenVariant(w, g, 'syr50');
    return { update(dt, level) { scr && scr.update(dt, level); }, dispose() { scr && scr.dispose(); } };
  },
  hotvents(w, root, g, part) {
    const undo = tint(g, 0x6b5a45, 0.5);
    const info = partBox(root, g);
    specks(g, part, info, 10, 0x7a6a5a, 'back');
    const puffs = new Puffs(g, part, { origin: V(info.center.x, info.box.max.y, info.box.min.z - 0.02), dir: V(0, 1, -0.4), color: 0xffb27a, rate: 1.4, size: 0.02, speed: 0.08, life: 1.6, spread: 0.8 });
    return { update(dt, level) { puffs.update(dt, level); }, dispose() { undo(); } };
  },
  dirtyfluid(w, root, g) {
    const ms = meshes(g); const liq = ms[1];
    if (!liq) return { update() {}, dispose() {} };
    const c0 = liq.material.color.getHex(); const s0 = liq.scale.clone(); const y0 = liq.position.y;
    liq.material.color.setHex(0x8a6a3a); liq.scale.y = 1.7; liq.position.y = y0 + 0.028;
    return { update() {}, dispose() { liq.material.color.setHex(c0); liq.scale.copy(s0); liq.position.y = y0; } };
  },
  missing(w, root, g, part) {
    const tb = tubes(g)[0];
    if (!tb) return { update() {}, dispose() {} };
    tb.visible = false;
    const p = onTube(g, tb, 0).p;
    // เหลือแต่ข้อต่อเปล่า
    const stub = addMesh(g, new THREE.CylinderGeometry(0.01, 0.012, 0.03, 12), lit(0x8cc8ec, { rough: 0.3 }), p.clone().add(V(0, 0.012, 0)), part);
    stub.rotation.x = 0.3;
    return { update() {}, dispose() { tb.visible = true; } };
  },
  expired(w, root, g, part) {
    const info = partBox(root, g);
    const lab = addMesh(g, new THREE.BoxGeometry(0.06, 0.003, 0.03), lit(0xe5484d, { rough: 0.6 }), V(info.center.x, info.box.max.y + 0.002, info.center.z + 0.03), part);
    let t = 0;
    return { update(dt, level) { t += dt; lab.scale.setScalar(level >= 2 ? 1 + 0.15 * Math.abs(Math.sin(t * 4)) : 1); }, dispose() {} };
  },
  redblink(w, root, g) {
    const bl = blink(g, 0xe5484d, 2.2);
    return { sound: 'beep', update(dt, level) { bl.update(dt, level); }, dispose() { bl.dispose(); } };
  },
};

// อาการหลอก: ดูคล้ายเสีย แต่ไม่ใช่สาเหตุ
const DECOYS = {
  scuff(w, root, g, part) {
    const info = partBox(root, g); const f = frontFace(info);
    const ms = [];
    for (let i = 0; i < 4; i++) {
      const p = info.center.clone().add(V((i - 1.5) * info.size.x * 0.12, (i % 2 ? 0.2 : -0.15) * info.size.y, 0));
      if (f === 'z') p.z = info.box.max.z + 0.002; else p.x = info.box.max.x + 0.002;
      const m = addMesh(g, new THREE.BoxGeometry(Math.max(0.02, info.size.x * 0.18), 0.002, 0.002), lit(0xc5cdd0, { rough: 1 }), p, part);
      m.rotation.z = 0.35 + i * 0.1; ms.push(m);
    }
    return { update() {}, dispose() {} };
  },
  dust(w, root, g, part) {
    const undo = tint(g, 0x9a9488, 0.2);
    const info = partBox(root, g);
    specks(g, part, info, 6, 0x8a8478, frontFace(info));
    return { update() {}, dispose() { undo(); } };
  },
  sticker(w, root, g, part) {
    const info = partBox(root, g); const f = frontFace(info);
    const p = info.center.clone().add(V(info.size.x * 0.25, info.size.y * 0.2, 0));
    if (f === 'z') p.z = info.box.max.z + 0.003; else p.x = info.box.max.x + 0.003;
    const s = addMesh(g, new THREE.PlaneGeometry(0.035, 0.025), lit(0xffd166, { rough: 0.8 }), p, part);
    s.material.side = THREE.DoubleSide;
    if (f === 'x') s.rotation.y = Math.PI / 2;
    const corner = addMesh(g, new THREE.PlaneGeometry(0.012, 0.012), lit(0xf0f0f0, { rough: 0.8 }), p.clone().add(V(0.016, 0.011, f === 'z' ? 0.006 : 0)), part);
    corner.rotation.x = -0.9; corner.material.side = THREE.DoubleSide;
    return { update() {}, dispose() {} };
  },
};

export const CUE_IMPL = CUES;
export const DECOY_IMPL = DECOYS;

// สร้างอาการหนึ่งอย่างบนชิ้นส่วน คืนวัตถุควบคุม หรือ null ถ้าไม่มีชิ้นนั้น
export function makeCue(world, model, part, kind, decoy = false) {
  const g = model.parts[part];
  if (!g) return null;
  const root = model.group;
  root.userData.parts = model.parts;
  root.userData.kind = model.kind;
  const impl = (decoy ? DECOYS : CUES)[kind];
  if (!impl) return null;
  const before = new Set(g.children);
  const fx = impl(world, root, g, part);
  const added = g.children.filter((c) => !before.has(c));
  return {
    part, kind, decoy, level: 1, sound: fx.sound,
    update: (dt) => fx.update(dt, 1),
    tick(dt) { fx.update(dt, this.pulse > 0 ? 2 : this.level); if (this.pulse > 0) this.pulse -= dt; },
    dispose() { fx.dispose(); for (const c of added) g.remove(c); },
  };
}
