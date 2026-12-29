// โมเดล 3 มิติทั้งหมดของเกม ปั้นจากรูปทรงพื้นฐานในโค้ด (ไม่ใช้ไฟล์โมเดลหรือภาพจากที่อื่น)
// ชิ้นส่วนที่กดตรวจได้อยู่ใน Group ที่มี userData.part = รหัสชิ้นส่วน (ต้องตรงกับ js/data/devices.js)
import * as THREE from '../../vendor/three.module.min.js?v=4';
import { ROOMS, WARDS, SITE, roomSpots, BENCH, SHOP_BIG, RACK } from './layout.js?v=4';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const cache = new Map();

// วัสดุใช้ร่วมกัน (ส่วนที่ไม่ต้องเรืองแสงแยกชิ้น)
export function mat(color, o = {}) {
  const k = `${color}|${o.opacity ?? 1}|${o.emissive ?? 0}`;
  if (!cache.has(k)) {
    cache.set(k, new THREE.MeshLambertMaterial({
      color, transparent: (o.opacity ?? 1) < 1, opacity: o.opacity ?? 1,
      emissive: o.emissive ?? 0, depthWrite: (o.opacity ?? 1) >= 1,
    }));
  }
  return cache.get(k);
}

function mesh(geo, color, o) { const m = new THREE.Mesh(geo, mat(color, o)); return m; }
export function box(w, h, d, color, o) { return mesh(new THREE.BoxGeometry(w, h, d), color, o); }
export function cyl(rt, rb, h, color, seg = 14, o) { return mesh(new THREE.CylinderGeometry(rt, rb, h, seg), color, o); }
export function sph(r, color, o) { return mesh(new THREE.SphereGeometry(r, 14, 10), color, o); }
function tube(points, r, color, o) {
  return mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), Math.max(16, points.length * 10), r, 7), color, o);
}
const at = (m, x, y, z) => { m.position.set(x, y, z); return m; };

// รวมชิ้นเป็นชิ้นส่วนที่กดได้: วัสดุถูกคัดลอกแยก เพื่อให้เรืองแสงเฉพาะชิ้นนี้
function part(id, ...objs) {
  const g = new THREE.Group();
  g.userData.part = id;
  for (const o of objs) {
    o.traverse((m) => {
      if (m.isMesh) { m.material = m.material.clone(); m.userData.part = id; }
    });
    g.add(o);
  }
  return g;
}

function result(group, parts, extra) {
  const map = {};
  group.traverse((o) => { if (o.userData.part && o.isGroup) map[o.userData.part] = o; });
  return { group, parts: map, ...extra };
}

// ---------------- เครื่องให้สารน้ำ ----------------
// onBench: วางบนโต๊ะช่าง (ไม่มีเสาน้ำเกลือและสายให้สารน้ำ)
export function buildPump({ onBench = false } = {}) {
  const g = new THREE.Group();
  const Y = onBench ? 0.16 : 1.05; // กึ่งกลางตัวเครื่อง
  const stand = new THREE.Group();
  if (!onBench) {
    stand.add(at(cyl(0.014, 0.014, 1.95, 0xb8c6ca), 0, 0.975, 0));
    for (let i = 0; i < 5; i++) {
      const leg = box(0.28, 0.025, 0.03, 0x8fa1a6);
      const a = (i / 5) * Math.PI * 2;
      leg.position.set(Math.cos(a) * 0.14, 0.04, Math.sin(a) * 0.14);
      leg.rotation.y = -a; stand.add(leg);
      stand.add(at(sph(0.02, 0x3b4b50), Math.cos(a) * 0.27, 0.02, Math.sin(a) * 0.27));
    }
    stand.add(at(box(0.16, 0.015, 0.015, 0x8fa1a6), 0, 1.93, 0));
    stand.add(at(box(0.13, 0.2, 0.04, 0xd6ecff, { opacity: 0.75 }), 0.06, 1.8, 0.02)); // ถุงน้ำเกลือ
    stand.add(at(cyl(0.012, 0.012, 0.05, 0xe8f4ff, 10, { opacity: 0.8 }), 0.06, 1.67, 0.02));
  }
  g.add(stand);
  const bx = 0.15;
  g.add(at(box(0.24, 0.28, 0.14, 0xf3f7f8), bx, Y, 0)); // ตัวเครื่อง
  g.add(at(box(0.25, 0.02, 0.15, 0x0e7c86), bx, Y + 0.15, 0)); // แถบสีด้านบน
  g.add(part('screen', at(box(0.12, 0.07, 0.006, 0x12303a, { emissive: 0x0a2a24 }), bx + 0.035, Y + 0.07, 0.072)));
  const keys = [];
  for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) keys.push(at(box(0.026, 0.018, 0.008, 0xdfe8ea), bx + 0.005 + c * 0.034, Y - 0.01 - r * 0.028, 0.073));
  keys.push(at(box(0.03, 0.022, 0.009, 0x46a758), bx + 0.09, Y - 0.08, 0.073));
  g.add(part('keypad', ...keys));
  g.add(part('door', at(box(0.075, 0.23, 0.01, 0xaad2e6, { opacity: 0.55 }), bx - 0.075, Y - 0.005, 0.076)));
  g.add(part('sensor', at(box(0.045, 0.022, 0.012, 0x5b6f75), bx - 0.075, Y - 0.095, 0.083)));
  if (!onBench) {
    const tx = bx - 0.075;
    g.add(part('tubing', tube([V(0.06, 1.64, 0.02), V(tx, 1.4, 0.07), V(tx, Y + 0.1, 0.085), V(tx, Y - 0.12, 0.085), V(tx + 0.02, 0.75, 0.12), V(0.2, 0.68, 0.32), V(0.3, 0.7, 0.42), V(0.32, 0.66, 0.46), V(0.36, 0.7, 0.5), V(0.5, 0.72, 0.62)], 0.006, 0x8cc8ec)));
    g.add(part('clamp', at(box(0.026, 0.05, 0.022, 0x4fb3a9), tx + 0.012, 0.8, 0.1), at(cyl(0.012, 0.012, 0.014, 0x2d7d75, 12), tx + 0.012, 0.8, 0.114)));
    g.children[g.children.length - 1].children[1].rotation.x = Math.PI / 2;
    g.add(part('poleclamp', at(box(0.06, 0.07, 0.06, 0xc9d4d7), 0.01, Y, 0), at(cyl(0.015, 0.015, 0.05, 0x6f858c), -0.035, Y, 0)));
    g.children[g.children.length - 1].children[1].rotation.z = Math.PI / 2;
  } else {
    g.add(part('tubing'));
    g.add(part('clamp'));
    g.add(part('poleclamp', at(box(0.06, 0.07, 0.06, 0xc9d4d7), 0.01, Y, 0)));
  }
  // สายไฟจากด้านหลัง
  const cordEnd = onBench ? V(0.55, 0.0, -0.25) : V(0.4, 0.03, -0.35);
  g.add(part('powercord', tube([V(bx + 0.06, Y - 0.06, -0.072), V(bx + 0.12, Y - 0.12, -0.12), V((bx + cordEnd.x) / 2, Math.max(cordEnd.y, Y - 0.3), -0.2), cordEnd], 0.007, 0x2f3b40), at(box(0.04, 0.03, 0.05, 0x2f3b40), cordEnd.x, cordEnd.y + 0.015, cordEnd.z)));
  // แบตเตอรี่ด้านหลัง
  g.add(part('battery', at(box(0.13, 0.08, 0.012, 0x7fbf72), bx, Y + 0.02, -0.075), at(box(0.04, 0.02, 0.004, 0xffffff), bx - 0.03, Y + 0.03, -0.082)));
  return result(g, null, { center: V(bx, Y, 0), radius: 0.3, kind: 'pump' });
}

// ---------------- เครื่องติดตามสัญญาณชีพ ----------------
export function buildMonitor({ onBench = false } = {}) {
  const g = new THREE.Group();
  const Y = onBench ? 0.155 : 1.25;
  if (!onBench) {
    g.add(at(cyl(0.02, 0.02, 1.08, 0xb8c6ca), 0, 0.56, 0));
    g.add(at(box(0.14, 0.05, 0.12, 0xc9d4d7), 0, 1.09, 0));
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const leg = box(0.3, 0.03, 0.035, 0x8fa1a6); leg.position.set(Math.cos(a) * 0.15, 0.05, Math.sin(a) * 0.15); leg.rotation.y = -a; g.add(leg);
      g.add(at(sph(0.025, 0x3b4b50), Math.cos(a) * 0.29, 0.025, Math.sin(a) * 0.29));
    }
  }
  g.add(at(box(0.4, 0.3, 0.13, 0xeef3f4), 0, Y, 0));
  const scr = at(box(0.27, 0.2, 0.006, 0x12303a, { emissive: 0x061a18 }), -0.04, Y + 0.01, 0.067);
  const w1 = at(box(0.22, 0.006, 0.002, 0x7ff0c4, { emissive: 0x3fbf8a }), -0.04, Y + 0.06, 0.071);
  const w2 = at(box(0.22, 0.006, 0.002, 0x79c6ff, { emissive: 0x3f86bf }), -0.04, Y + 0.0, 0.071);
  const w3 = at(box(0.1, 0.03, 0.002, 0xf2c94c, { emissive: 0x8a6d1c }), -0.1, Y - 0.06, 0.071);
  g.add(part('screen', scr, w1, w2, w3));
  g.add(part('alarmlight', at(box(0.13, 0.025, 0.05, 0xf2b01e, { emissive: 0x3a2a00 }), 0, Y + 0.163, 0.02)));
  const knob = at(cyl(0.028, 0.028, 0.02, 0xdfe8ea, 16), 0.14, Y - 0.04, 0.072); knob.rotation.x = Math.PI / 2;
  g.add(part('knob', knob, at(box(0.004, 0.022, 0.004, 0x3d5a62), 0.14, Y - 0.03, 0.084)));
  const low = onBench ? 0.005 : 0.85;
  const fy = Y - 0.12;
  // สาย ECG แยกเป็น 3 ขั้ว
  const e0 = V(-0.2, fy, 0.03);
  const ej = onBench ? V(-0.32, 0.01, 0.2) : V(-0.32, low, 0.28);
  const leads = [V(-0.42, ej.y, ej.z + 0.12), V(-0.32, ej.y, ej.z + 0.18), V(-0.22, ej.y, ej.z + 0.14)];
  const ecg = [tube([e0, V(-0.26, fy - 0.05, 0.08), ej], 0.007, 0x2f3b40)];
  const colors = [0xe5484d, 0xf2c94c, 0x46a758];
  leads.forEach((p, i) => { ecg.push(tube([ej, V((ej.x + p.x) / 2, ej.y + (onBench ? 0.0 : 0.02), (ej.z + p.z) / 2), p], 0.004, 0x2f3b40)); ecg.push(at(sph(0.014, colors[i]), p.x, p.y, p.z)); });
  g.add(part('ecgcable', ...ecg));
  // สายต่อและหัววัด SpO2
  const sp = onBench ? V(0.0, 0.012, 0.3) : V(0.02, low - 0.05, 0.4);
  g.add(part('spo2cable', tube([V(-0.06, fy, 0.06), V(-0.04, fy - 0.08, 0.15), V(sp.x - 0.04, sp.y + 0.02, sp.z - 0.05)], 0.006, 0x2f3b40)));
  g.add(part('spo2probe', at(box(0.06, 0.03, 0.035, 0x2f6f9b), sp.x, sp.y, sp.z), at(sph(0.007, 0xff4d4d, { emissive: 0x660000 }), sp.x + 0.02, sp.y + 0.017, sp.z)));
  // ผ้าพันแขนวัดความดัน
  const cf = onBench ? V(0.28, 0.02, 0.26) : V(0.3, low - 0.08, 0.36);
  g.add(part('nibpcuff', tube([V(0.1, fy, 0.06), V(0.18, fy - 0.1, 0.18), V(cf.x - 0.06, cf.y + 0.02, cf.z - 0.02)], 0.007, 0x8aa0a6), at(box(0.17, 0.035, 0.07, 0x6c8ebf), cf.x, cf.y, cf.z)));
  const cordEnd = onBench ? V(0.5, 0.0, -0.3) : V(0.35, 0.03, -0.4);
  g.add(part('powercord', tube([V(0.12, Y - 0.08, -0.066), V(0.2, Y - 0.15, -0.12), V((0.12 + cordEnd.x) / 2, Math.max(cordEnd.y, Y - 0.35), -0.25), cordEnd], 0.007, 0x2f3b40), at(box(0.04, 0.03, 0.05, 0x2f3b40), cordEnd.x, cordEnd.y + 0.015, cordEnd.z)));
  g.add(part('battery', at(box(0.14, 0.09, 0.012, 0x7fbf72), -0.06, Y - 0.02, -0.068)));
  return result(g, null, onBench ? { center: V(0, 0.12, 0.1), radius: 0.45, kind: 'monitor' } : { center: V(0, Y - 0.17, 0.14), radius: 0.52, kind: 'monitor' });
}

// ---------------- ตู้อบเด็ก ----------------
export function buildIncubator({ baby = false } = {}) {
  const g = new THREE.Group();
  // ขาและล้อ
  for (const x of [-0.42, 0.42]) for (const z of [-0.22, 0.22]) {
    g.add(at(cyl(0.02, 0.02, 0.55, 0xb8c6ca), x, 0.33, z));
    g.add(at(sph(0.035, 0x3b4b50), x, 0.035, z));
  }
  g.add(at(box(1.0, 0.32, 0.55, 0xeef3f4), 0, 0.75, 0)); // ตู้ฐาน
  g.add(at(box(1.02, 0.02, 0.57, 0x0e7c86), 0, 0.92, 0));
  g.add(at(box(0.82, 0.04, 0.42, 0xcfe9f3), 0, 0.95, 0)); // ที่นอน
  // ฝาครอบโปร่งใส
  const hood = at(box(0.9, 0.42, 0.5, 0xaad7eb, { opacity: 0.28 }), 0, 1.14, 0);
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(0.9, 0.42, 0.5)), new THREE.LineBasicMaterial({ color: 0x7aa7c1 }));
  edges.position.copy(hood.position);
  g.add(part('hood', hood));
  g.add(edges);
  // ช่องสอดมือและยางขอบ
  const ports = []; const gaskets = [];
  for (const x of [-0.22, 0.22]) {
    const c = at(new THREE.Mesh(new THREE.CircleGeometry(0.06, 20), mat(0xffffff, { opacity: 0.55 })), x, 1.13, 0.253);
    ports.push(c);
    gaskets.push(at(new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.012, 8, 24), mat(0x6e7f84)), x, 1.13, 0.252));
  }
  g.add(part('porthole', ...ports));
  g.add(part('gasket', ...gaskets));
  // หัววัดอุณหภูมิผิว
  g.add(part('skinprobe', at(cyl(0.02, 0.02, 0.008, 0x2f6f9b, 14), 0.04, 0.975, 0.03), tube([V(0.04, 0.975, 0.03), V(0.25, 0.99, -0.05), V(0.43, 1.0, -0.15), V(0.55, 1.15, -0.18)], 0.004, 0x2f3b40)));
  // แผงควบคุมบนเสาด้านขวา
  g.add(at(cyl(0.015, 0.015, 0.4, 0xb8c6ca), 0.56, 1.1, -0.18));
  g.add(part('panel', at(box(0.2, 0.22, 0.07, 0x24434c), 0.62, 1.32, -0.1), at(box(0.14, 0.07, 0.004, 0x7ff0c4, { emissive: 0x2f8f6a }), 0.62, 1.37, -0.063),
    at(box(0.03, 0.02, 0.006, 0xdfe8ea), 0.57, 1.28, -0.063), at(box(0.03, 0.02, 0.006, 0xdfe8ea), 0.62, 1.28, -0.063), at(box(0.03, 0.02, 0.006, 0xdfe8ea), 0.67, 1.28, -0.063)));
  // ฮีตเตอร์ด้านหน้าฐาน (มองผ่านตะแกรง)
  const pts = [];
  for (let i = 0; i <= 12; i++) pts.push(V(-0.42 + i * 0.03, 0.66 + (i % 2 ? 0.035 : -0.035), 0.282));
  g.add(at(box(0.42, 0.12, 0.01, 0x3b4b50, { opacity: 0.35 }), -0.24, 0.66, 0.278));
  g.add(part('heater', tube(pts, 0.008, 0xe07a3f)));
  const fan = at(cyl(0.065, 0.065, 0.015, 0xe6ecee, 20), 0.18, 0.7, 0.282); fan.rotation.x = Math.PI / 2;
  const blades = [0, 1, 2].map((i) => { const b = at(box(0.012, 0.1, 0.004, 0x3d5a62), 0.18, 0.7, 0.292); b.rotation.z = (i * Math.PI) / 3; return b; });
  g.add(part('fan', fan, ...blades));
  g.add(part('filter', at(box(0.012, 0.18, 0.3, 0xeef2e4), 0.506, 0.72, 0), at(box(0.004, 0.16, 0.004, 0xb9c49b), 0.513, 0.72, -0.06), at(box(0.004, 0.16, 0.004, 0xb9c49b), 0.513, 0.72, 0.06)));
  g.add(part('watertray', at(box(0.3, 0.05, 0.02, 0xcfe3ee), -0.24, 0.84, 0.282), at(box(0.08, 0.012, 0.012, 0x6f93a8), -0.24, 0.84, 0.296)));
  g.add(part('powercord', tube([V(-0.4, 0.7, -0.278), V(-0.5, 0.6, -0.35), V(-0.55, 0.25, -0.45), V(-0.6, 0.03, -0.55)], 0.008, 0x2f3b40), at(box(0.04, 0.03, 0.05, 0x2f3b40), -0.6, 0.045, -0.55)));
  // ทารก (ไม่ใช่ชิ้นส่วนที่ตรวจ)
  const babyG = new THREE.Group();
  babyG.add(at(cyl(0.06, 0.06, 0.22, 0xfbe3d0, 12), -0.06, 1.0, 0));
  babyG.children[0].rotation.z = Math.PI / 2;
  babyG.add(at(sph(0.06, 0xf1c7a1), 0.1, 1.01, 0));
  babyG.add(at(box(0.2, 0.05, 0.15, 0xffd6e5), -0.07, 1.0, 0));
  babyG.visible = baby;
  g.add(babyG);
  return result(g, null, { center: V(0, 0.95, 0.05), radius: 0.8, kind: 'incubator', baby: babyG });
}


// ---------------- เครื่องกระตุกหัวใจ ----------------
// ในแผนกวางบนรถฉุกเฉิน ในห้องช่างวางบนโต๊ะ
export function buildDefib({ onBench = false } = {}) {
  const g = new THREE.Group();
  const base = onBench ? 0 : 0.92;
  if (!onBench) {
    // รถฉุกเฉินสีแดง มีลิ้นชัก
    g.add(at(box(0.62, 0.86, 0.46, 0xc62f37), 0, 0.49, 0));
    for (let i = 0; i < 4; i++) g.add(at(box(0.56, 0.17, 0.01, 0xe5484d), 0, 0.2 + i * 0.2, 0.235));
    for (let i = 0; i < 4; i++) g.add(at(box(0.12, 0.02, 0.02, 0xdfe8ea), 0, 0.24 + i * 0.2, 0.245));
    for (const x of [-0.26, 0.26]) for (const z of [-0.18, 0.18]) g.add(at(sph(0.035, 0x3b4b50), x, 0.035, z));
    g.add(at(box(0.64, 0.02, 0.48, 0x8fa1a6), 0, 0.92, 0));
  }
  const Y = base + 0.12;
  g.add(at(box(0.34, 0.22, 0.24, 0xf2f5f6), 0, Y, 0));
  g.add(at(box(0.35, 0.025, 0.25, 0xf2b01e), 0, Y + 0.115, 0));
  g.add(at(box(0.08, 0.04, 0.06, 0x3b4b50), 0, Y + 0.15, -0.02)); // ที่จับ
  g.add(part('screen', at(box(0.15, 0.11, 0.006, 0x12303a, { emissive: 0x061a18 }), -0.07, Y + 0.03, 0.122),
    at(box(0.12, 0.006, 0.002, 0x7ff0c4, { emissive: 0x3fbf8a }), -0.07, Y + 0.04, 0.126)));
  const knob = at(cyl(0.032, 0.032, 0.022, 0xdfe8ea, 18), 0.1, Y + 0.05, 0.123); knob.rotation.x = Math.PI / 2;
  g.add(part('energyknob', knob, at(box(0.005, 0.024, 0.004, 0x3d5a62), 0.1, Y + 0.062, 0.136)));
  g.add(part('chargebtn', at(box(0.04, 0.025, 0.012, 0xf2c94c), 0.08, Y - 0.04, 0.124), at(box(0.04, 0.025, 0.012, 0xe5484d), 0.135, Y - 0.04, 0.124)));
  g.add(part('readylight', at(sph(0.014, 0x46a758, { emissive: 0x0f3d1c }), 0.14, Y + 0.09, 0.11)));
  g.add(part('printer', at(box(0.14, 0.03, 0.014, 0x5b6f75), -0.07, Y - 0.07, 0.124), at(box(0.1, 0.004, 0.03, 0xffffff), -0.07, Y - 0.085, 0.14)));
  // แผ่นติดหน้าอกวางด้านข้าง และสายต่อ
  const px = 0.32, pz = 0.05;
  g.add(part('pads', at(box(0.13, 0.015, 0.16, 0x6c8ebf), px, base + 0.01, pz - 0.05), at(box(0.13, 0.015, 0.16, 0x6c8ebf), px, base + 0.03, pz + 0.07)));
  g.add(part('padcable', tube([V(0.17, Y - 0.04, 0.05), V(0.22, Y - 0.08, 0.08), V(px - 0.05, base + 0.04, pz)], 0.006, 0x2f3b40)));
  g.add(part('battery', at(box(0.16, 0.1, 0.012, 0x7fbf72), 0, Y - 0.01, -0.124)));
  const cordEnd = onBench ? V(-0.4, 0.0, -0.3) : V(-0.3, 0.03, -0.45);
  g.add(part('powercord', tube([V(-0.1, Y - 0.06, -0.122), V(-0.18, Y - 0.1, -0.18), V(cordEnd.x, Math.max(cordEnd.y, Y - 0.4), -0.3), cordEnd], 0.007, 0x2f3b40), at(box(0.04, 0.03, 0.05, 0x2f3b40), cordEnd.x, cordEnd.y + 0.015, cordEnd.z)));
  return result(g, null, { center: V(0.06, Y - 0.02, 0.05), radius: 0.36, kind: 'defib' });
}

// ---------------- เครื่องดูดเสมหะ ----------------
export function buildSuction({ onBench = false } = {}) {
  const g = new THREE.Group();
  const base = onBench ? 0 : 0.5;
  if (!onBench) {
    g.add(at(box(0.44, 0.04, 0.36, 0x8fa1a6), 0, 0.08, 0));
    for (const x of [-0.18, 0.18]) for (const z of [-0.14, 0.14]) g.add(at(sph(0.035, 0x3b4b50), x, 0.035, z));
    g.add(at(cyl(0.02, 0.02, 0.42, 0xb8c6ca), -0.15, 0.3, -0.1));
    g.add(at(cyl(0.02, 0.02, 0.42, 0xb8c6ca), 0.15, 0.3, -0.1));
  }
  const bY = base + 0.09;
  g.add(part('motor', at(box(0.36, 0.18, 0.26, 0xeef3f4), 0.04, bY, 0)));
  const gauge = at(cyl(0.05, 0.05, 0.015, 0xffffff, 20), 0.0, bY + 0.02, 0.135); gauge.rotation.x = Math.PI / 2;
  g.add(part('gauge', gauge, at(box(0.004, 0.04, 0.004, 0xc62f37), 0.01, bY + 0.035, 0.145)));
  const reg = at(cyl(0.025, 0.025, 0.025, 0x3b4b50, 14), 0.13, bY + 0.02, 0.138); reg.rotation.x = Math.PI / 2;
  g.add(part('regulator', reg));
  // ขวดรองรับ ฝา และตัวกรอง
  const cx = -0.24;
  g.add(part('canister', at(cyl(0.075, 0.075, 0.24, 0xd6ecff, 18, { opacity: 0.55 }), cx, base + 0.12, 0.02), at(cyl(0.07, 0.07, 0.08, 0xe8d38a, 18, { opacity: 0.8 }), cx, base + 0.04, 0.02)));
  g.add(part('lid', at(cyl(0.08, 0.08, 0.025, 0x5b6f75, 18), cx, base + 0.25, 0.02)));
  g.add(part('filter', at(cyl(0.02, 0.02, 0.06, 0xeef2e4, 12), -0.12, bY + 0.12, 0.02)));
  g.add(tube([V(cx + 0.03, base + 0.26, 0.02), V(-0.17, bY + 0.17, 0.02), V(-0.12, bY + 0.15, 0.02)], 0.006, 0x8cc8ec));
  g.add(tube([V(-0.12, bY + 0.09, 0.02), V(-0.1, bY + 0.07, 0.04)], 0.006, 0x8cc8ec));
  g.add(part('tubing', tube([V(cx - 0.03, base + 0.26, 0.04), V(cx - 0.08, base + 0.34, 0.12), V(cx - 0.05, base + 0.1, 0.24), V(cx + 0.1, onBench ? 0.01 : base - 0.2, 0.3)], 0.007, 0x8cc8ec)));
  const cordEnd = onBench ? V(0.45, 0.0, -0.3) : V(0.35, 0.03, -0.4);
  g.add(part('powercord', tube([V(0.14, bY - 0.04, -0.13), V(0.22, bY - 0.08, -0.2), V(cordEnd.x, Math.max(cordEnd.y, bY - 0.3), -0.3), cordEnd], 0.007, 0x2f3b40), at(box(0.04, 0.03, 0.05, 0x2f3b40), cordEnd.x, cordEnd.y + 0.015, cordEnd.z)));
  return result(g, null, { center: V(-0.06, base + 0.13, 0.04), radius: 0.38, kind: 'suction' });
}

// ---------------- เครื่องผลิตออกซิเจน (ตั้งพื้น) ----------------
export function buildO2conc() {
  const g = new THREE.Group();
  for (const x of [-0.14, 0.14]) for (const z of [-0.12, 0.12]) g.add(at(sph(0.03, 0x3b4b50), x, 0.03, z));
  g.add(at(box(0.38, 0.62, 0.32, 0xeef3f4), 0, 0.37, 0));
  g.add(at(box(0.39, 0.03, 0.33, 0x0e7c86), 0, 0.69, 0));
  g.add(at(box(0.2, 0.03, 0.06, 0x3b4b50), 0, 0.72, -0.08)); // ที่จับ
  g.add(part('display', at(box(0.14, 0.06, 0.006, 0x12303a, { emissive: 0x061a18 }), -0.06, 0.6, 0.162)));
  g.add(part('switch', at(box(0.05, 0.04, 0.012, 0x46a758), 0.11, 0.6, 0.162)));
  g.add(part('flowmeter', at(cyl(0.018, 0.018, 0.13, 0xd6ecff, 14, { opacity: 0.7 }), -0.1, 0.45, 0.175), at(sph(0.012, 0x2f6f9b), -0.1, 0.45, 0.175)));
  g.add(part('humidifier', at(cyl(0.045, 0.045, 0.12, 0xd6ecff, 16, { opacity: 0.6 }), 0.07, 0.43, 0.21), at(cyl(0.04, 0.04, 0.07, 0x9ad0f0, 16, { opacity: 0.8 }), 0.07, 0.4, 0.21)));
  g.add(part('cannula', tube([V(0.07, 0.5, 0.21), V(0.12, 0.6, 0.3), V(0.25, 0.7, 0.42), V(0.35, 0.62, 0.5), V(0.3, 0.55, 0.55)], 0.005, 0x8cc8ec)));
  // แผ่นกรองอากาศด้านข้าง (+x) และช่องระบายด้านหลัง
  g.add(part('intakefilter', at(box(0.012, 0.22, 0.2, 0xeef2e4), 0.196, 0.3, 0), at(box(0.004, 0.2, 0.004, 0xb9c49b), 0.203, 0.3, -0.05), at(box(0.004, 0.2, 0.004, 0xb9c49b), 0.203, 0.3, 0.05)));
  const slats = []; for (let i = 0; i < 4; i++) slats.push(at(box(0.26, 0.02, 0.01, 0x5b6f75), 0, 0.22 + i * 0.06, -0.165));
  g.add(part('vents', ...slats));
  g.add(part('powercord', tube([V(-0.1, 0.15, -0.162), V(-0.18, 0.1, -0.24), V(-0.3, 0.03, -0.35)], 0.007, 0x2f3b40), at(box(0.04, 0.03, 0.05, 0x2f3b40), -0.3, 0.045, -0.35)));
  return result(g, null, { center: V(0.03, 0.42, 0.06), radius: 0.48, kind: 'o2conc' });
}

// ---------------- เครื่องฉีดยาแบบกระบอก ----------------
export function buildSyringe({ onBench = false } = {}) {
  const g = new THREE.Group();
  const Y = onBench ? 0.06 : 1.15;
  if (!onBench) {
    g.add(at(cyl(0.014, 0.014, 1.95, 0xb8c6ca), 0, 0.975, 0));
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const leg = box(0.28, 0.025, 0.03, 0x8fa1a6); leg.position.set(Math.cos(a) * 0.14, 0.04, Math.sin(a) * 0.14); leg.rotation.y = -a; g.add(leg);
      g.add(at(sph(0.02, 0x3b4b50), Math.cos(a) * 0.27, 0.02, Math.sin(a) * 0.27));
    }
  }
  const bx = 0.19;
  g.add(at(box(0.3, 0.1, 0.16, 0xf3f7f8), bx, Y, 0));
  g.add(part('screen', at(box(0.1, 0.05, 0.006, 0x12303a, { emissive: 0x0a2a24 }), bx - 0.07, Y - 0.005, 0.082)));
  const keys = []; for (let c = 0; c < 3; c++) for (let r = 0; r < 2; r++) keys.push(at(box(0.024, 0.018, 0.008, 0xdfe8ea), bx + 0.03 + c * 0.032, Y + 0.01 - r * 0.026, 0.083));
  g.add(part('keypad', ...keys));
  // กระบอกฉีดยาวางบนเครื่อง
  const syr = at(cyl(0.018, 0.018, 0.16, 0xe8f4ff, 14, { opacity: 0.6 }), bx - 0.02, Y + 0.07, 0.03); syr.rotation.z = Math.PI / 2;
  const tip = at(cyl(0.005, 0.005, 0.03, 0xe8f4ff, 8, { opacity: 0.7 }), bx - 0.115, Y + 0.07, 0.03); tip.rotation.z = Math.PI / 2;
  g.add(part('syringe', syr, tip));
  g.add(part('holder', at(box(0.04, 0.03, 0.05, 0x4fb3a9), bx - 0.03, Y + 0.095, 0.03)));
  g.add(part('plunger', at(box(0.04, 0.05, 0.05, 0xc9d4d7), bx + 0.09, Y + 0.07, 0.03), at(box(0.06, 0.008, 0.008, 0xc9d4d7), bx + 0.05, Y + 0.07, 0.03)));
  const lineEnd = onBench ? V(-0.12, 0.01, 0.18) : V(0.5, 0.72, 0.62);
  g.add(part('line', tube([V(bx - 0.13, Y + 0.07, 0.03), V(bx - 0.2, Y + 0.02, 0.08), V((bx + lineEnd.x) / 2 - 0.1, (Y + lineEnd.y) / 2, (lineEnd.z) / 2 + 0.1), lineEnd], 0.004, 0x8cc8ec)));
  if (!onBench) {
    g.add(part('poleclamp', at(box(0.06, 0.07, 0.06, 0xc9d4d7), 0.01, Y, 0), at(cyl(0.015, 0.015, 0.05, 0x6f858c), -0.035, Y, 0)));
    g.children[g.children.length - 1].children[1].rotation.z = Math.PI / 2;
  } else g.add(part('poleclamp', at(box(0.04, 0.06, 0.05, 0xc9d4d7), bx - 0.17, Y, 0)));
  g.add(part('battery', at(box(0.14, 0.06, 0.012, 0x7fbf72), bx, Y, -0.085)));
  const cordEnd = onBench ? V(0.55, 0.0, -0.25) : V(0.4, 0.03, -0.35);
  g.add(part('powercord', tube([V(bx + 0.08, Y - 0.03, -0.082), V(bx + 0.14, Y - 0.08, -0.12), V((bx + cordEnd.x) / 2, Math.max(cordEnd.y, Y - 0.3), -0.2), cordEnd], 0.007, 0x2f3b40), at(box(0.04, 0.03, 0.05, 0x2f3b40), cordEnd.x, cordEnd.y + 0.015, cordEnd.z)));
  return result(g, null, { center: V(bx - 0.02, Y + 0.02, 0.03), radius: onBench ? 0.3 : 0.26, kind: 'syringe' });
}

// ---------------- เครื่องส่องไฟรักษาทารก (ตั้งพื้น) ----------------
export function buildPhoto() {
  const g = new THREE.Group();
  g.add(part('stand', at(box(0.5, 0.05, 0.5, 0x8fa1a6), 0, 0.07, 0), ...[[-0.22, -0.22], [0.22, -0.22], [-0.22, 0.22], [0.22, 0.22]].map(([x, z]) => at(sph(0.035, 0x3b4b50), x, 0.035, z))));
  g.add(part('arm', at(cyl(0.025, 0.025, 1.4, 0xb8c6ca), 0, 0.8, -0.1), at(box(0.05, 0.05, 0.4, 0xb8c6ca), 0, 1.48, 0.08)));
  g.add(part('hourmeter', at(box(0.1, 0.06, 0.03, 0x24434c), 0, 0.95, -0.07), at(box(0.07, 0.03, 0.004, 0x7ff0c4, { emissive: 0x2f8f6a }), 0, 0.955, -0.053)));
  g.add(part('switch', at(box(0.1, 0.06, 0.03, 0xdfe8ea), 0, 0.85, -0.07), at(sph(0.012, 0x46a758, { emissive: 0x0f3d1c }), 0.03, 0.86, -0.05)));
  g.add(part('lamphead', at(box(0.6, 0.09, 0.32, 0xf3f7f8), 0, 1.5, 0.35), at(box(0.61, 0.02, 0.33, 0x0e7c86), 0, 1.55, 0.35)));
  const leds = []; for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) leds.push(at(sph(0.022, 0x79c6ff, { emissive: 0x1d4f8a }), -0.24 + i * 0.096, 1.45, 0.28 + j * 0.13));
  g.add(part('leds', ...leds));
  const fan = at(cyl(0.05, 0.05, 0.015, 0xe6ecee, 18), 0.18, 1.565, 0.35);
  g.add(part('fan', fan, at(box(0.09, 0.004, 0.012, 0x3d5a62), 0.18, 1.575, 0.35)));
  g.add(part('powercord', tube([V(0, 0.75, -0.13), V(-0.05, 0.4, -0.2), V(-0.15, 0.1, -0.3), V(-0.3, 0.03, -0.4)], 0.007, 0x2f3b40), at(box(0.04, 0.03, 0.05, 0x2f3b40), -0.3, 0.045, -0.4)));
  return result(g, null, { center: V(0, 1.05, 0.15), radius: 0.8, kind: 'photo', viewPhi: 1.5 });
}

export function buildDevice(id, opts = {}) {
  if (id === 'pump') return buildPump(opts);
  if (id === 'monitor') return buildMonitor(opts);
  if (id === 'defib') return buildDefib(opts);
  if (id === 'suction') return buildSuction(opts);
  if (id === 'o2conc') return buildO2conc(opts);
  if (id === 'syringe') return buildSyringe(opts);
  if (id === 'photo') return buildPhoto(opts);
  return buildIncubator(opts);
}

// กล่องเครื่องใหม่ที่เปิดแล้ว วางบนโต๊ะช่าง (ใช้ในแบบฝึกแกะกล่อง)
export function buildCarton() {
  const g = new THREE.Group();
  const c = 0xc9a77c, w = 0.5, d = 0.4, h = 0.26;
  g.add(at(box(w, 0.01, d, 0xb8935f), 0, 0.005, 0));
  g.add(at(box(w, h, 0.012, c), 0, h / 2, -d / 2)); g.add(at(box(w, h, 0.012, c), 0, h / 2, d / 2));
  g.add(at(box(0.012, h, d, c), -w / 2, h / 2, 0)); g.add(at(box(0.012, h, d, c), w / 2, h / 2, 0));
  // ฝากล่องพับเปิด
  const f1 = at(box(w, 0.01, 0.2, 0xd8b88c), 0, h + 0.07, -d / 2 - 0.07); f1.rotation.x = -0.9; g.add(f1);
  const f2 = at(box(w, 0.01, 0.2, 0xd8b88c), 0, h + 0.07, d / 2 + 0.07); f2.rotation.x = 0.9; g.add(f2);
  // ของในกล่อง
  g.add(at(box(0.18, 0.04, 0.14, 0x6c8ebf), -0.1, 0.05, -0.08));
  g.add(at(box(0.16, 0.08, 0.06, 0x7fbf72), 0.12, 0.06, -0.1));
  g.add(at(box(0.2, 0.02, 0.26, 0xffffff), 0.1, 0.11, 0.06)); // คู่มือ
  g.add(at(cyl(0.05, 0.05, 0.05, 0x2f3b40, 14), -0.12, 0.05, 0.1));
  return g;
}

// ---------------- เครื่องวัด ----------------
export function buildInstrument(type) {
  const g = new THREE.Group();
  const dmm = type === 'dmm';
  const W = dmm ? 0.16 : 0.34, H = dmm ? 0.05 : 0.12, D = dmm ? 0.26 : 0.24;
  g.add(at(box(W, H, D, dmm ? 0xffd166 : 0xe2e9eb), 0, H / 2, 0));
  // จอเอียงหน้าเครื่อง ใช้แสดงค่า (world.js ใส่ภาพตัวเลขลงไป)
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(dmm ? 0.13 : 0.26, dmm ? 0.08 : 0.1), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  scr.rotation.x = -Math.PI / 2 + 0.35;
  scr.position.set(0, H + 0.002 + 0.02, dmm ? -0.04 : -0.02);
  const bez = at(box(dmm ? 0.15 : 0.3, 0.012, dmm ? 0.11 : 0.13, 0x3b4b50), 0, H + 0.006, dmm ? -0.04 : -0.02);
  bez.rotation.x = 0.35;
  scr.position.y = H + 0.03;
  g.add(bez); g.add(scr);
  if (!dmm) for (let i = 0; i < 4; i++) g.add(at(box(0.045, 0.012, 0.03, i === 3 ? 0x7fd1a1 : 0xdfe8ea), -0.11 + i * 0.07, H + 0.006, 0.08));
  else g.add(at(cyl(0.035, 0.035, 0.015, 0xdfe8ea, 16), 0, H + 0.008, 0.07));
  // สายวัดสีดำแดง
  g.add(tube([V(-W / 2 + 0.03, H / 2, D / 2), V(-W / 2, 0.02, D / 2 + 0.12), V(-W / 2 - 0.1, 0.01, D / 2 + 0.2)], 0.005, 0x2f3b40));
  g.add(tube([V(W / 2 - 0.03, H / 2, D / 2), V(W / 2, 0.02, D / 2 + 0.12), V(W / 2 + 0.1, 0.01, D / 2 + 0.2)], 0.005, 0xc62f37));
  return { group: g, screen: scr };
}

// ---------------- คน ----------------
export function buildPerson({ shirt = 0x0e7c86, pants = 0x24434c, skin = 0xf1c7a1, hat = null, hair = 0x3b2a20 } = {}) {
  const g = new THREE.Group();
  const legL = new THREE.Group(); const legR = new THREE.Group();
  legL.add(at(box(0.13, 0.78, 0.15, pants), 0, -0.39, 0)); legL.add(at(box(0.14, 0.07, 0.24, 0x2f3b40), 0, -0.78, 0.04));
  legR.add(at(box(0.13, 0.78, 0.15, pants), 0, -0.39, 0)); legR.add(at(box(0.14, 0.07, 0.24, 0x2f3b40), 0, -0.78, 0.04));
  legL.position.set(-0.09, 0.82, 0); legR.position.set(0.09, 0.82, 0);
  g.add(legL, legR);
  g.add(at(box(0.38, 0.55, 0.22, shirt), 0, 1.1, 0));
  const armL = new THREE.Group(); const armR = new THREE.Group();
  armL.add(at(box(0.1, 0.5, 0.11, shirt), 0, -0.25, 0)); armL.add(at(sph(0.055, skin), 0, -0.52, 0));
  armR.add(at(box(0.1, 0.5, 0.11, shirt), 0, -0.25, 0)); armR.add(at(sph(0.055, skin), 0, -0.52, 0));
  armL.position.set(-0.25, 1.36, 0); armR.position.set(0.25, 1.36, 0);
  g.add(armL, armR);
  g.add(at(sph(0.15, skin), 0, 1.55, 0));
  g.add(at(sph(0.152, hair), 0, 1.6, -0.03));
  if (hat) g.add(at(cyl(0.16, 0.16, 0.08, hat, 16), 0, 1.68, 0));
  g.userData.limbs = { legL, legR, armL, armR };
  return g;
}

export function buildTech() {
  const t = buildPerson({ shirt: 0x0e7c86, pants: 0x24434c, hat: 0x0a5f67 });
  t.add(at(box(0.12, 0.08, 0.02, 0xffffff), 0.1, 1.22, 0.115)); // ป้ายชื่อ
  t.add(at(box(0.3, 0.06, 0.08, 0xffd166), 0, 0.84, 0.0)); // เข็มขัดเครื่องมือ
  return t;
}
export function buildNurse() { return buildPerson({ shirt: 0xffffff, pants: 0xffffff, hat: 0xf7d6e0, hair: 0x2b1d16 }); }

// ---------------- เฟอร์นิเจอร์ ----------------
export function buildBed(patient = true) {
  const g = new THREE.Group();
  g.add(at(box(2.0, 0.08, 0.95, 0x9db1b6), 0, 0.42, 0));
  for (const x of [-0.9, 0.9]) for (const z of [-0.4, 0.4]) g.add(at(cyl(0.025, 0.025, 0.4, 0x8fa1a6), x, 0.2, z));
  g.add(at(box(1.95, 0.14, 0.9, 0xf4f8f9), 0, 0.53, 0));
  g.add(at(box(0.06, 0.6, 0.95, 0x6f93a8), 1.0, 0.7, 0)); // หัวเตียง
  g.add(at(box(0.05, 0.35, 0.95, 0x6f93a8), -1.0, 0.58, 0));
  g.add(at(box(0.4, 0.08, 0.6, 0xffffff), 0.72, 0.64, 0)); // หมอน
  if (patient) {
    g.add(at(sph(0.14, 0xf1c7a1), 0.72, 0.76, 0));
    g.add(at(box(1.2, 0.18, 0.62, 0x9fc5e8), -0.1, 0.68, 0)); // ผ้าห่ม
  }
  return g;
}

export function buildTable(w = 1.6, d = 0.7, h = BENCH.top, color = 0xc9a77c) {
  const g = new THREE.Group();
  g.add(at(box(w, 0.05, d, color), 0, h - 0.025, 0));
  for (const x of [-w / 2 + 0.05, w / 2 - 0.05]) for (const z of [-d / 2 + 0.05, d / 2 - 0.05]) g.add(at(box(0.05, h - 0.05, 0.05, 0x8fa1a6), x, (h - 0.05) / 2, z));
  return g;
}

function buildShelf() {
  const g = new THREE.Group();
  for (let i = 0; i < 4; i++) g.add(at(box(1.6, 0.04, 0.45, 0x9db1b6), 0, 0.3 + i * 0.5, 0));
  for (const x of [-0.78, 0.78]) g.add(at(box(0.04, 1.9, 0.45, 0x8fa1a6), x, 0.95, 0));
  const colors = [0x6c8ebf, 0xe5484d, 0x46a758, 0xf2b01e, 0x8e4ec6];
  let k = 0;
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    if ((i + j) % 3 === 2) continue;
    g.add(at(box(0.25, 0.2, 0.3, colors[k++ % colors.length]), -0.55 + j * 0.37, 0.42 + i * 0.5, 0));
  }
  return g;
}

// ---------------- อาคาร ----------------
const WALL_H = 1.1;
const WALL_T = 0.12;

function wallSeg(g, x1, z1, x2, z2, color) {
  const len = Math.hypot(x2 - x1, z2 - z1);
  if (len < 0.05) return;
  const w = box(len, WALL_H, WALL_T, color);
  w.position.set((x1 + x2) / 2, WALL_H / 2, (z1 + z2) / 2);
  w.rotation.y = -Math.atan2(z2 - z1, x2 - x1);
  g.add(w);
}

// ผนังด้านเดียว พร้อมช่องประตู [ตำแหน่งกึ่งกลาง, ความกว้าง] ตามแนวผนัง
function wallWithDoor(g, x1, z1, x2, z2, door, color) {
  if (!door) return wallSeg(g, x1, z1, x2, z2, color);
  const horiz = Math.abs(z2 - z1) < 1e-6;
  const [c, w] = door;
  if (horiz) { wallSeg(g, x1, z1, c - w / 2, z2, color); wallSeg(g, c + w / 2, z1, x2, z2, color); }
  else { wallSeg(g, x1, z1, x2, c - w / 2, color); wallSeg(g, x1, c + w / 2, x2, z2, color); }
}

const ROOM_FLOOR = { shop: 0xe9e4d8, ipd: 0xdfeefb, nicu: 0xfbe6f1, er: 0xfde4e4, icu: 0xece3f8, or: 0xdff5f1, lr: 0xfdf0dc };

// เตียงผ่าตัดและโคมไฟผ่าตัด
function buildORTable() {
  const g = new THREE.Group();
  g.add(at(cyl(0.12, 0.2, 0.7, 0x8fa1a6, 16), 0, 0.35, 0));
  g.add(at(box(1.9, 0.1, 0.55, 0x2f6f9b), 0, 0.78, 0));
  g.add(at(box(0.35, 0.06, 0.4, 0x2f6f9b), 0.75, 0.86, 0));
  g.add(at(box(1.2, 0.12, 0.5, 0x7fd1a1), -0.15, 0.89, 0)); // ผ้าคลุมผู้ป่วย
  g.add(at(sph(0.13, 0xf1c7a1), 0.75, 0.96, 0));
  const lamp = new THREE.Group();
  lamp.add(at(cyl(0.025, 0.025, 2.0, 0xb8c6ca), 0, 1.0, 0));
  lamp.add(at(box(0.05, 0.05, 0.7, 0xb8c6ca), 0, 1.98, 0.35));
  lamp.add(at(cyl(0.3, 0.22, 0.1, 0xf3f7f8, 20), 0, 1.92, 0.7));
  lamp.add(at(cyl(0.2, 0.2, 0.01, 0xfff7d6, 20, { emissive: 0x6b5a20 }), 0, 1.865, 0.7));
  lamp.position.set(0, 0, -0.8);
  g.add(lamp);
  return g;
}
function buildWarmer() {
  const g = buildTable(0.8, 0.55, 0.85, 0xdfe8ea);
  g.add(at(box(0.6, 0.04, 0.4, 0xcfe9f3), 0, 0.88, 0));
  g.add(at(cyl(0.02, 0.02, 0.9, 0xb8c6ca), -0.38, 1.3, 0));
  g.add(at(box(0.5, 0.06, 0.3, 0xf3f7f8), -0.15, 1.75, 0));
  return g;
}

export function buildHospital(depts) {
  const g = new THREE.Group();
  const floors = [];
  // พื้นรอบอาคาร
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), mat(0xcfe8d8));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.03; ground.userData.floor = true; g.add(ground);
  const base = new THREE.Mesh(new THREE.PlaneGeometry(SITE.w, SITE.d), mat(0xd9e3e5));
  base.rotation.x = -Math.PI / 2; base.position.set(SITE.x, -0.015, SITE.z); base.userData.floor = true; g.add(base);
  // ห้อง
  for (const [id, r] of Object.entries(ROOMS)) {
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(r.w - 0.05, r.d - 0.05), mat(ROOM_FLOOR[id] || 0xffffff));
    fl.rotation.x = -Math.PI / 2; fl.position.set(r.x, 0.0, r.z);
    fl.userData.room = id;
    floors.push(fl); g.add(fl);
    const x1 = r.x - r.w / 2, x2 = r.x + r.w / 2, z1 = r.z - r.d / 2, z2 = r.z + r.d / 2;
    const wc = 0xf7fbfc;
    if (id === 'shop') {
      wallSeg(g, x1, z1, x2, z1, wc); wallSeg(g, x1, z1, x1, z2, wc); wallSeg(g, x2, z1, x2, z2, wc);
      wallWithDoor(g, x1, z2, x2, z2, [0, 1.8], wc);
    } else {
      const s = Math.sign(r.x);
      const inner = s < 0 ? x2 : x1, outer = s < 0 ? x1 : x2;
      wallSeg(g, x1, z1, x2, z1, wc); wallSeg(g, x1, z2, x2, z2, wc);
      wallSeg(g, outer, z1, outer, z2, wc);
      wallWithDoor(g, inner, z1, inner, z2, [r.z, 1.6], wc);
      // แถบสีประจำแผนกบนผนังด้านนอก
      const stripe = box(WALL_T + 0.02, 0.18, r.d - 0.4, Number.parseInt((depts[id]?.color || '#888888').slice(1), 16));
      stripe.position.set(outer, WALL_H - 0.15, r.z); g.add(stripe);
    }
  }
  // เฟอร์นิเจอร์ในแผนก
  for (const id of WARDS) {
    const sp = roomSpots(id);
    const s = Math.sign(ROOMS[id].x);
    for (const k of ['bed1', 'bed2']) {
      let obj;
      if (id === 'nicu') { obj = buildIncubator({ baby: k === 'bed2' }).group; obj.rotation.y = s > 0 ? -Math.PI / 2 : Math.PI / 2; }
      else if (id === 'or' && k === 'bed1') { obj = buildORTable(); obj.rotation.y = s < 0 ? Math.PI : 0; }
      else if (id === 'or') { obj = buildTable(1.0, 0.5, 0.9, 0xc9d4d7); obj.add(at(box(0.7, 0.02, 0.35, 0x7fd1a1), 0, 0.91, 0)); }
      else if (id === 'lr' && k === 'bed2') { obj = buildWarmer(); obj.rotation.y = s < 0 ? Math.PI : 0; }
      else { obj = buildBed(true); obj.rotation.y = s < 0 ? Math.PI : 0; }
      obj.userData.slot = `${id}:${k}`;
      obj.position.set(sp[k].x, 0, sp[k].z);
      g.add(obj);
    }
    // ตู้ข้างเตียงและเครื่องประดับห้อง
    g.add(at(box(0.45, 0.7, 0.45, 0xdfe8ea), sp.bed2.x + s * 0.8, 0.35, sp.bed2.z + 0.85));
    const plant = new THREE.Group(); plant.add(at(cyl(0.18, 0.14, 0.35, 0xc9a77c), 0, 0.175, 0)); plant.add(at(sph(0.3, 0x46a758), 0, 0.6, 0));
    plant.position.set(ROOMS[id].x - s * 3.4, 0, ROOMS[id].z + 2.4); g.add(plant);
  }
  // ห้องช่าง: โต๊ะช่าง ชั้นวางเครื่องสำรอง โต๊ะใหญ่
  const bench = buildTable(1.8, 0.8); bench.position.set(BENCH.x, 0, BENCH.z); g.add(bench);
  const lamp = new THREE.Group(); lamp.add(at(cyl(0.012, 0.012, 0.5, 0x3b4b50), 0, 0.25, 0)); lamp.add(at(cyl(0.02, 0.09, 0.08, 0xffd166, 12), 0.0, 0.5, 0.05));
  lamp.position.set(BENCH.x - 0.75, BENCH.top, BENCH.z - 0.25); g.add(lamp);
  g.add(at(box(0.3, 0.12, 0.2, 0xe5484d), BENCH.x + 0.6, BENCH.top + 0.06, BENCH.z - 0.22)); // กล่องเครื่องมือ
  const sh1 = buildShelf(); sh1.position.set(-4.5, 0, -11.6); g.add(sh1);
  const sh2 = buildShelf(); sh2.position.set(-2.6, 0, -11.6); g.add(sh2);
  g.add(at(box(1.2, 0.03, 0.8, 0x6f858c), SHOP_BIG.x, 0.015, SHOP_BIG.z)); // แผ่นยางพื้นจุดซ่อมเครื่องใหญ่
  const desk = buildTable(1.4, 0.7, 0.75, 0xdfe8ea); desk.position.set(6.2, 0, -10.8); g.add(desk);
  // ชั้นวางเครื่องสำรองที่พร้อมให้ยืม (โต๊ะเตี้ยมีป้าย)
  const rack = buildTable(2.0, 0.6, RACK.top, 0x9db1b6); rack.position.set(RACK.x, 0, RACK.z); g.add(rack);
  g.add(at(box(1.2, 0.18, 0.02, 0x0e7c86), RACK.x, RACK.top + 0.55, RACK.z - 0.29));
  g.add(at(box(0.5, 0.32, 0.04, 0x24434c), 6.2, 0.95, -11.0)); // จอคอมพิวเตอร์บันทึกงาน
  return { group: g, floors };
}
