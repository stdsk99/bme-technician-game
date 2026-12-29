// ผังโรงพยาบาล 3 มิติ (หน่วยเป็นเมตร): ห้องช่างด้านบน ทางเดินแนวนอนและแนวตั้ง แผนกสองฝั่ง 3 แถว
// ไฟล์นี้ไม่ใช้ Three.js จึงทดสอบแยกได้

export const ROOMS = {
  shop: { x: 0, z: -9, w: 14, d: 6 },
  ipd:  { x: -5, z: 0, w: 8, d: 6 },
  nicu: { x: 5, z: 0, w: 8, d: 6 },
  er:   { x: -5, z: 8, w: 8, d: 6 },
  icu:  { x: 5, z: 8, w: 8, d: 6 },
  or:   { x: -5, z: 16, w: 8, d: 6 },
  lr:   { x: 5, z: 16, w: 8, d: 6 },
};

export const WARDS = Object.keys(ROOMS).filter((k) => k !== 'shop');

// ขอบเขตของอาคารทั้งหมด (ใช้วางพื้นและตั้งกล้องมุมกว้าง)
export const SITE = { x: 0, z: 3.5, w: 19, d: 33 };

// เครื่องแต่ละชนิดวางอย่างไร: bench = วางบนโต๊ะช่างได้, bed = ตั้งแทนเตียง (ตู้อบเด็ก)
// เครื่องที่ไม่ใช่ bench เป็นเครื่องตั้งพื้น ต้องเข็นไปมา
export const DEVICE_PLACE = {
  pump: { bench: true }, monitor: { bench: true }, syringe: { bench: true }, defib: { bench: true }, suction: { bench: true },
  incubator: { bench: false, bed: true }, o2conc: { bench: false }, photo: { bench: false },
};
export const isFloorDevice = (id) => !(DEVICE_PLACE[id] || { bench: true }).bench;
export const isBedDevice = (id) => !!(DEVICE_PLACE[id] || {}).bed;

export const CORRIDOR_Z = -4.5; // ทางเดินแนวนอนหน้าห้องช่าง
export const SHOP_DOOR = { x: 0, z: -6 };

// ฝั่งของห้อง: -1 = ซ้าย (ER, IPD), +1 = ขวา (ICU, NICU)
export function side(dept) { return Math.sign(ROOMS[dept].x) || 1; }

// ตำแหน่งต่าง ๆ ในห้องแผนก
export function roomSpots(dept) {
  const r = ROOMS[dept];
  const s = side(dept);
  return {
    // เตียงวางตามแนวแกน x หัวเตียงชิดผนังด้านนอก
    bed1: { x: r.x + s * 2.6, z: r.z - 1.2 },
    bed2: { x: r.x + s * 2.6, z: r.z + 1.6 },
    device: { x: r.x + s * 2.9, z: r.z - 2.35 },   // เครื่องข้างหัวเตียง 1
    tech: { x: r.x + s * 1.5, z: r.z - 2.35 },     // ช่างยืนหน้าเครื่อง
    techBed: { x: r.x + s * 1.0, z: r.z - 1.2 },   // ช่างยืนข้างตู้อบ (เมื่อเครื่องอยู่ที่ตำแหน่งเตียง)
    nurse: { x: r.x + s * 0.9, z: r.z + 0.2 },
    door: { x: s * 1.0, z: r.z },
  };
}

// โต๊ะช่างในห้องช่าง
export const BENCH = { x: 3, z: -10.6, top: 0.92 };
export const SHOP_STAND = { x: 3, z: -9.4 }; // ช่างยืนหน้าโต๊ะ
export const SHOP_IDLE = { x: -2.5, z: -8.6 };
export const SHOP_BIG = { x: -0.6, z: -10.6 };      // จุดวางเครื่องใหญ่ (ตู้อบ) ในห้องช่าง
export const SHOP_BIG_STAND = { x: -0.6, z: -9.4 };
// ชั้นวางเครื่องสำรองที่พร้อมให้ยืม (ใช้ในแบบฝึกเลือกเครื่องสำรอง)
export const RACK = { x: -4.4, z: -8.2, top: 0.8 };
export const RACK_STAND = { x: -4.4, z: -7.1 };

// เส้นทางเดินจากจุด a ไป b ผ่านทางเดิน (คืนรายการจุด)
export function pathBetween(from, to) {
  const pts = [];
  const go = (p) => pts.push({ x: p.x, z: p.z });
  const shopSide = (p) => p.z < -6.01;
  const exitTo = (p) => {
    // จากตำแหน่ง p ออกมาที่ทางเดินแนวตั้ง x = 0
    if (shopSide(p)) { go({ x: SHOP_DOOR.x, z: -6.6 }); go({ x: 0, z: CORRIDOR_Z }); return; }
    const dept = Object.keys(ROOMS).find((k) => k !== 'shop' && inRoom(k, p));
    if (dept) { const d = roomSpots(dept).door; go({ x: d.x * 1.6, z: d.z }); go({ x: 0, z: d.z }); }
  };
  const enter = (p) => {
    if (shopSide(p)) { go({ x: 0, z: CORRIDOR_Z }); go({ x: SHOP_DOOR.x, z: -6.6 }); return; }
    const dept = Object.keys(ROOMS).find((k) => k !== 'shop' && inRoom(k, p));
    if (dept) { const d = roomSpots(dept).door; go({ x: 0, z: d.z }); go({ x: d.x * 1.6, z: d.z }); }
  };
  go(from);
  if (!sameRoom(from, to)) { exitTo(from); enter(to); }
  go(to);
  // ตัดจุดซ้ำที่ติดกัน
  return pts.filter((p, i) => i === 0 || Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z) > 0.01);
}

export function inRoom(dept, p) {
  const r = ROOMS[dept];
  return Math.abs(p.x - r.x) <= r.w / 2 + 0.01 && Math.abs(p.z - r.z) <= r.d / 2 + 0.01;
}
function roomOf(p) { return Object.keys(ROOMS).find((k) => inRoom(k, p)) || 'hall'; }
function sameRoom(a, b) { const ra = roomOf(a); return ra !== 'hall' && ra === roomOf(b); }

export function pathLength(pts) {
  let L = 0;
  for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
  return L;
}
