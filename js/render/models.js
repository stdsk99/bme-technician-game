// โมเดล 3 มิติทั้งหมดของเกม ปั้นจากรูปทรงพื้นฐานในโค้ด (ไม่ใช้ไฟล์โมเดลหรือภาพจากที่อื่น)
// ชิ้นส่วนที่กดตรวจได้อยู่ใน Group ที่มี userData.part = รหัสชิ้นส่วน (ต้องตรงกับ js/data/devices.js)
import * as THREE from '../../vendor/three.module.min.js?v=6';
import { ROOMS, WARDS, SITE, roomSpots, BENCH, SHOP_BIG, RACK } from './layout.js?v=6';
import { RoundedBoxGeometry } from '../../vendor/addons/RoundedBoxGeometry.js?v=6';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const cache = new Map();

// คุณภาพภาพ: แบบสวย = วัสดุสะท้อนแสงจริง มุมมน (ตั้งก่อนสร้างโมเดล)
let HQ = false;
export function setQuality(high) { HQ = !!high; cache.clear(); }
export function isHQ() { return HQ; }

// สีที่เป็นโลหะ (เสา ขา โครงเหล็ก) ให้มันวาวเมื่อใช้แบบสวย
const METALS = new Set([0xb8c6ca, 0x8fa1a6, 0xc9d4d7, 0x6f858c, 0x9db1b6, 0x5b6f75]);

// วัสดุใช้ร่วมกัน (ส่วนที่ไม่ต้องเรืองแสงแยกชิ้น)
export function mat(color, o = {}) {
  const k = `${color}|${o.opacity ?? 1}|${o.emissive ?? 0}|${o.rough ?? ''}|${o.map ? o.map.uuid : ''}`;
  if (!cache.has(k)) {
    const op = o.opacity ?? 1;
    const base = { color, transparent: op < 1, opacity: op, emissive: o.emissive ?? 0, depthWrite: op >= 1 };
    if (o.map) base.map = o.map;
    let m;
    if (HQ) {
      const metal = METALS.has(color);
      const glass = op < 1;
      m = new THREE.MeshStandardMaterial({
        ...base,
        roughness: o.rough ?? (glass ? 0.08 : metal ? 0.32 : (o.emissive ? 0.25 : 0.55)),
        metalness: o.metal ?? (metal ? 0.55 : 0.02),
      });
    } else m = new THREE.MeshLambertMaterial(base);
    cache.set(k, m);
  }
  return cache.get(k);
}

function mesh(geo, color, o) { const m = new THREE.Mesh(geo, mat(color, o)); return m; }
// กล่อง: ในแบบสวยจะลบมุมให้มน (ยกเว้นชิ้นบาง เช่น ปุ่ม จอ สติกเกอร์)
export function box(w, h, d, color, o) {
  const t = Math.min(w, h, d);
  const geo = HQ && t >= 0.035 && !(o && o.sharp) ? new RoundedBoxGeometry(w, h, d, 2, Math.min(0.03, t / 3)) : new THREE.BoxGeometry(w, h, d);
  return mesh(geo, color, o);
}
export function cyl(rt, rb, h, color, seg = 14, o) { return mesh(new THREE.CylinderGeometry(rt, rb, h, HQ ? Math.max(seg, 20) : seg), color, o); }
export function sph(r, color, o) { return mesh(new THREE.SphereGeometry(r, HQ ? 20 : 14, HQ ? 14 : 10), color, o); }
function tube(points, r, color, o) {
  return mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), Math.max(16, points.length * 10), r, HQ ? 10 : 7), color, o);
}

// ---------------- ภาพบนพื้นผิว (วาดด้วยโค้ด ไม่ใช้ไฟล์ภาพ) ----------------
const canDraw = () => typeof document !== 'undefined' && (() => { try { return !!document.createElement('canvas').getContext('2d'); } catch (e) { return false; } })();
const texCache = new Map();
function canvasTex(key, w, h, draw, repeat) {
  if (!canDraw()) return null;
  if (!texCache.has(key)) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    texCache.set(key, t);
  }
  const t = texCache.get(key);
  if (!repeat) return t;
  const r = t.clone(); r.wrapS = r.wrapT = THREE.RepeatWrapping; r.repeat.set(repeat[0], repeat[1]); r.needsUpdate = true;
  return r;
}
const hex = (c) => `#${c.toString(16).padStart(6, '0')}`;
function shade(c, f) { const r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255; const k = (v) => Math.max(0, Math.min(255, Math.round(v * f))); return (k(r) << 16) | (k(g) << 8) | k(b); }
function noise(x, w, h, amt) {
  const img = x.getImageData(0, 0, w, h); const d = img.data;
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < d.length; i += 4) { const n = (rnd() - 0.5) * amt; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
  x.putImageData(img, 0, 0);
}
// พื้นกระเบื้องยาง แผ่นละ 0.5 เมตร
export function floorTex(color, w, d) {
  return canvasTex(`floor${color}`, 256, 256, (x, W, H) => {
    x.fillStyle = hex(color); x.fillRect(0, 0, W, H);
    noise(x, W, H, 10);
    x.strokeStyle = hex(shade(color, 0.86)); x.lineWidth = 3;
    x.strokeRect(1.5, 1.5, W - 3, H - 3);
    x.fillStyle = hex(shade(color, 0.95));
    for (let i = 0; i < 18; i++) x.fillRect((i * 53) % W, (i * 97) % H, 3, 2);
  }, [w * 2, d * 2]);
}
// หญ้ารอบอาคาร และพื้นทางเดิน
function grassTex() {
  return canvasTex('grass', 256, 256, (x, W, H) => {
    x.fillStyle = '#b9dcc3'; x.fillRect(0, 0, W, H); noise(x, W, H, 26);
    x.fillStyle = '#a7d0b2'; for (let i = 0; i < 300; i++) x.fillRect((i * 37) % W, (i * 71) % H, 2, 4);
  }, [20, 20]);
}
function hallTex() {
  return canvasTex('hall', 256, 256, (x, W, H) => {
    x.fillStyle = '#dfe6e8'; x.fillRect(0, 0, W, H); noise(x, W, H, 8);
    x.strokeStyle = '#cbd5d8'; x.lineWidth = 2;
    for (let i = 0; i <= 4; i++) { x.beginPath(); x.moveTo(i * 64, 0); x.lineTo(i * 64, H); x.stroke(); x.beginPath(); x.moveTo(0, i * 64); x.lineTo(W, i * 64); x.stroke(); }
  }, [SITE.w / 2, SITE.d / 2]);
}
// ผนังทาสี มีบัวเชิงผนังด้านล่าง
function wallTex() {
  return canvasTex('wall', 64, 128, (x, W, H) => {
    const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#fbfdfd'); g.addColorStop(1, '#eef3f4');
    x.fillStyle = g; x.fillRect(0, 0, W, H); noise(x, W, H, 6);
    x.fillStyle = '#9fb2b8'; x.fillRect(0, H - 16, W, 16);
    x.fillStyle = '#d4dfe2'; x.fillRect(0, H - 20, W, 4);
  });
}
// ผ้า (ผ้าห่ม ม่าน) ลายทอเบา ๆ
function fabricTex(color) {
  return canvasTex(`fab${color}`, 64, 64, (x, W, H) => {
    x.fillStyle = hex(color); x.fillRect(0, 0, W, H);
    x.strokeStyle = hex(shade(color, 0.9)); x.lineWidth = 1;
    for (let i = 0; i < W; i += 4) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, H); x.stroke(); }
    noise(x, W, H, 8);
  }, [3, 3]);
}
// ป้ายข้อความ (ป้ายแผนก)
function signTex(text, color) {
  return canvasTex(`sign${text}${color}`, 256, 96, (x, W, H) => {
    x.fillStyle = color; x.fillRect(0, 0, W, H);
    x.fillStyle = '#ffffff'; x.font = '700 58px "IBM Plex Sans Thai", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(text, W / 2, H / 2 + 3);
  });
}

// ---------------- จอแสดงผลของเครื่อง ----------------
const SCREENS = {
  pump: (x, W, H) => { big(x, '80', 20, 70, '#7ff0c4', 64); small(x, 'mL/h', 130, 70, '#7ff0c4', 26); small(x, 'VTBI 500 mL', 20, 110, '#9fd8ff', 20); bar(x, 20, 122, 180, 6, 0.4, '#46a758'); },
  monitor: (x, W, H) => {
    wave(x, 10, 40, 200, 28, 'ecg', '#7ff0c4'); big(x, '78', 214, 52, '#7ff0c4', 40);
    wave(x, 10, 88, 200, 22, 'pleth', '#79c6ff'); big(x, '98', 214, 100, '#79c6ff', 36);
    small(x, 'NIBP 120/80', 12, 140, '#f2c94c', 22); small(x, 'RR 16', 190, 140, '#ffffff', 20);
  },
  incubator: (x) => { small(x, 'AIR', 16, 34, '#9fd8ff', 22); big(x, '36.5', 16, 100, '#7ff0c4', 62); small(x, '°C', 176, 100, '#7ff0c4', 28); },
  defib: (x) => { wave(x, 10, 50, 170, 34, 'ecg', '#7ff0c4'); big(x, '200', 160, 120, '#f2c94c', 40); small(x, 'J', 232, 120, '#f2c94c', 22); small(x, 'HR 72', 12, 120, '#7ff0c4', 22); },
  syringe: (x) => { big(x, '2.0', 16, 84, '#7ff0c4', 58); small(x, 'mL/h', 118, 84, '#7ff0c4', 24); small(x, '50 mL', 180, 40, '#9fd8ff', 20); },
  o2conc: (x) => { small(x, 'O2', 16, 50, '#9fd8ff', 26); big(x, '93%', 70, 60, '#7ff0c4', 50); small(x, '2 L/min', 16, 110, '#ffffff', 24); },
  photo: (x) => { big(x, '1250', 20, 80, '#7ff0c4', 56); small(x, 'h', 180, 80, '#7ff0c4', 26); },
};
function big(x, t, X, Y, c, s) { x.fillStyle = c; x.font = `700 ${s}px "IBM Plex Sans Thai", sans-serif`; x.fillText(t, X, Y); }
function small(x, t, X, Y, c, s) { x.fillStyle = c; x.font = `500 ${s}px "IBM Plex Sans Thai", sans-serif`; x.fillText(t, X, Y); }
function bar(x, X, Y, w, h, k, c) { x.fillStyle = '#244a52'; x.fillRect(X, Y, w, h); x.fillStyle = c; x.fillRect(X, Y, w * k, h); }
function wave(x, X, Y, w, h, kind, c) {
  x.strokeStyle = c; x.lineWidth = 3; x.beginPath();
  for (let i = 0; i <= w; i++) {
    const p = (i % 60) / 60;
    let y = 0;
    if (kind === 'ecg') y = p > 0.3 && p < 0.34 ? -1 : p >= 0.34 && p < 0.38 ? 0.4 : p > 0.55 && p < 0.7 ? -0.18 * Math.sin((p - 0.55) / 0.15 * Math.PI) : 0;
    else y = -0.6 * Math.max(0, Math.sin(p * Math.PI * 2)) + 0.2 * Math.sin(p * Math.PI * 4);
    const yy = Y + y * h;
    if (i === 0) x.moveTo(X + i, yy); else x.lineTo(X + i, yy);
  }
  x.stroke();
}
// แผ่นจอที่วาดตัวเลข วางหน้าจอของเครื่อง (อยู่ในกลุ่มชิ้นส่วนจอ จึงยังแตะตรวจได้)
// จอแบบมีอาการเสีย (ใช้ใน cues.js) phase = 0 หรือ 1 สลับกันเพื่อให้กะพริบ
function battIcon(x, X, Y, c) { x.strokeStyle = c; x.lineWidth = 4; x.strokeRect(X, Y, 44, 22); x.fillStyle = c; x.fillRect(X + 44, Y + 6, 5, 10); x.fillRect(X + 4, Y + 4, 8, 14); }
const SCREEN_VARIANTS = {
  occlusion: (x, ph) => { SCREENS.pump(x); if (ph) { x.fillStyle = '#e5484d'; x.fillRect(0, 124, 256, 36); small(x, 'OCCLUSION', 60, 151, '#ffffff', 26); } },
  spo2drop: (x, ph) => {
    wave(x, 10, 40, 200, 28, 'ecg', '#7ff0c4'); big(x, '78', 214, 52, '#7ff0c4', 40);
    if (ph) { x.strokeStyle = '#79c6ff'; x.lineWidth = 3; x.beginPath(); x.moveTo(10, 88); x.lineTo(210, 88); x.stroke(); big(x, '--', 214, 100, '#79c6ff', 36); }
    else { wave(x, 10, 88, 200, 22, 'pleth', '#79c6ff'); big(x, '97', 214, 100, '#79c6ff', 36); }
    small(x, 'NIBP 120/80', 12, 140, '#f2c94c', 22);
  },
  ecgdrop: (x, ph) => {
    wave(x, 10, 40, ph ? 60 : 200, 28, 'ecg', '#7ff0c4');
    if (ph) { x.strokeStyle = '#7ff0c4'; x.lineWidth = 3; x.beginPath(); x.moveTo(70, 40); x.lineTo(210, 40); x.stroke(); small(x, 'LEADS OFF', 90, 30, '#f2c94c', 18); }
    big(x, ph ? '---' : '78', 214, 52, '#7ff0c4', 40);
    wave(x, 10, 88, 200, 22, 'pleth', '#79c6ff'); big(x, '98', 214, 100, '#79c6ff', 36);
    small(x, 'NIBP 120/80', 12, 140, '#f2c94c', 22);
  },
  lowbatt_defib: (x, ph) => { SCREENS.defib(x); if (ph) battIcon(x, 190, 14, '#e5484d'); small(x, 'LOW BATTERY', 14, 150, ph ? '#e5484d' : '#7a3a3a', 18); },
  lowbatt_syringe: (x, ph) => { SCREENS.syringe(x); battIcon(x, 180, 110, ph ? '#e5484d' : '#7a3a3a'); small(x, '20%', 180, 154, '#e5484d', 20); },
  hours: (x) => { big(x, '9850', 14, 80, '#e5484d', 56); small(x, 'h', 180, 80, '#e5484d', 26); small(x, 'REPLACE', 20, 130, '#f2c94c', 22); },
  syr50: (x, ph) => { SCREENS.syringe(x); x.fillStyle = ph ? '#f2c94c' : '#8a7a2a'; x.fillRect(172, 18, 80, 30); small(x, '50 mL', 180, 40, '#0d2a30', 22); },
};
export function variantTexture(variant, phase = 0) {
  return canvasTex(`var${variant}${phase}`, 256, 160, (x, W, H) => { x.fillStyle = '#0d2a30'; x.fillRect(0, 0, W, H); SCREEN_VARIANTS[variant](x, phase, W, H); });
}
export { canDraw };

function screenFace(kind, w, h) {
  const t = canvasTex(`scr${kind}`, 256, 160, (x, W, H) => { x.fillStyle = '#0d2a30'; x.fillRect(0, 0, W, H); SCREENS[kind](x, W, H); });
  if (!t) return new THREE.Group();
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, toneMapped: false }));
  return m;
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
  g.add(part('screen', at(box(0.12, 0.07, 0.006, 0x12303a, { emissive: 0x0a2a24 }), bx + 0.035, Y + 0.07, 0.072), at(screenFace('pump', 0.115, 0.066), bx + 0.035, Y + 0.07, 0.0755)));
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
  g.add(part('screen', scr, ...(canDraw() ? [at(screenFace('monitor', 0.26, 0.19), -0.04, Y + 0.01, 0.0705)] : [w1, w2, w3])));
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
  g.add(part('panel', at(box(0.2, 0.22, 0.07, 0x24434c), 0.62, 1.32, -0.1), at(box(0.14, 0.07, 0.004, 0x7ff0c4, { emissive: 0x2f8f6a }), 0.62, 1.37, -0.063), at(screenFace('incubator', 0.135, 0.066), 0.62, 1.37, -0.0605),
    at(box(0.03, 0.02, 0.006, 0xdfe8ea), 0.57, 1.28, -0.063), at(box(0.03, 0.02, 0.006, 0xdfe8ea), 0.62, 1.28, -0.063), at(box(0.03, 0.02, 0.006, 0xdfe8ea), 0.67, 1.28, -0.063)));
  // ฮีตเตอร์ด้านหน้าฐาน (มองผ่านตะแกรง)
  const pts = [];
  for (let i = 0; i <= 12; i++) pts.push(V(-0.42 + i * 0.03, 0.66 + (i % 2 ? 0.035 : -0.035), 0.282));
  g.add(at(box(0.42, 0.12, 0.01, 0x3b4b50, { opacity: 0.35 }), -0.24, 0.66, 0.278));
  g.add(part('heater', tube(pts, 0.008, 0xe07a3f, { emissive: 0x7a2a00 }))); // ฮีตเตอร์ที่ทำงานปกติเรืองสีส้ม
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
    ...(canDraw() ? [at(screenFace('defib', 0.145, 0.105), -0.07, Y + 0.03, 0.1255)] : [at(box(0.12, 0.006, 0.002, 0x7ff0c4, { emissive: 0x3fbf8a }), -0.07, Y + 0.04, 0.126)])));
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
  g.add(part('display', at(box(0.14, 0.06, 0.006, 0x12303a, { emissive: 0x061a18 }), -0.06, 0.6, 0.162), at(screenFace('o2conc', 0.135, 0.056), -0.06, 0.6, 0.1655)));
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
  g.add(part('screen', at(box(0.1, 0.05, 0.006, 0x12303a, { emissive: 0x0a2a24 }), bx - 0.07, Y - 0.005, 0.082), at(screenFace('syringe', 0.095, 0.046), bx - 0.07, Y - 0.005, 0.0855)));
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
  g.add(part('hourmeter', at(box(0.1, 0.06, 0.03, 0x24434c), 0, 0.95, -0.07), at(box(0.07, 0.03, 0.004, 0x7ff0c4, { emissive: 0x2f8f6a }), 0, 0.955, -0.053), at(screenFace('photo', 0.068, 0.028), 0, 0.955, -0.0505)));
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
export function buildCarton({ padsOne = false, cordDent = false } = {}) {
  const g = new THREE.Group();
  const c = 0xc9a77c, w = 0.5, d = 0.4, h = 0.26;
  g.add(at(box(w, 0.01, d, 0xb8935f), 0, 0.005, 0));
  g.add(at(box(w, h, 0.012, c), 0, h / 2, -d / 2)); g.add(at(box(w, h, 0.012, c), 0, h / 2, d / 2));
  g.add(at(box(0.012, h, d, c), -w / 2, h / 2, 0)); g.add(at(box(0.012, h, d, c), w / 2, h / 2, 0));
  // ฝากล่องพับเปิด
  const f1 = at(box(w, 0.01, 0.2, 0xd8b88c), 0, h + 0.07, -d / 2 - 0.07); f1.rotation.x = -0.9; g.add(f1);
  const f2 = at(box(w, 0.01, 0.2, 0xd8b88c), 0, h + 0.07, d / 2 + 0.07); f2.rotation.x = 0.9; g.add(f2);
  // ของในกล่อง
  // ถาดกระดาษมีช่องใส่แผ่นติดหน้าอก 2 ช่อง
  g.add(at(box(0.22, 0.02, 0.3, 0xd8b88c, { sharp: true }), -0.1, 0.02, -0.02));
  g.add(at(box(0.18, 0.04, 0.12, 0x6c8ebf), -0.1, 0.05, -0.09));
  if (!padsOne) g.add(at(box(0.18, 0.04, 0.12, 0x6c8ebf), -0.1, 0.05, 0.05));
  else g.add(at(box(0.18, 0.004, 0.12, 0xa8875a, { sharp: true }), -0.1, 0.032, 0.05)); // ช่องว่าง
  g.add(at(box(0.16, 0.08, 0.06, 0x7fbf72), 0.12, 0.06, -0.1));
  g.add(at(box(0.2, 0.02, 0.26, 0xffffff), 0.1, 0.11, 0.06)); // คู่มือ
  g.add(at(cyl(0.05, 0.05, 0.05, 0x2f3b40, 14), 0.14, 0.05, 0.12));
  if (cordDent) {
    // ฉนวนบุบ เห็นสายทองแดง
    g.add(at(box(0.02, 0.012, 0.012, 0xd9822b, { sharp: true }), 0.19, 0.06, 0.12));
    g.add(at(box(0.024, 0.02, 0.016, 0x111111, { sharp: true }), 0.186, 0.045, 0.125));
  }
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
// รูปร่างคน: ลำตัว แขน ขา เป็นแคปซูลมน มีหน้า (ตา คิ้ว ปาก) ผม และหมวกตามหน้าที่
function capsule(r, len, color, o) { return mesh(new THREE.CapsuleGeometry(r, len, HQ ? 6 : 3, HQ ? 14 : 8), color, o); }
export function buildPerson({ shirt = 0x0e7c86, pants = 0x24434c, skin = 0xf1c7a1, hat = null, hair = 0x3b2a20, mask = false, long = false } = {}) {
  const g = new THREE.Group();
  const legL = new THREE.Group(); const legR = new THREE.Group();
  for (const L of [legL, legR]) {
    L.add(at(capsule(0.068, 0.58, pants), 0, -0.38, 0));
    const shoe = at(box(0.13, 0.08, 0.24, 0x2f3b40), 0, -0.79, 0.04); L.add(shoe);
  }
  legL.position.set(-0.095, 0.84, 0); legR.position.set(0.095, 0.84, 0);
  g.add(legL, legR);
  // ลำตัวและสะโพก
  const torso = at(capsule(0.17, 0.3, shirt), 0, 1.13, 0); torso.scale.set(1.05, 1, 0.72); g.add(torso);
  const hip = at(capsule(0.15, 0.06, pants), 0, 0.88, 0); hip.rotation.z = Math.PI / 2; hip.scale.set(1, 1.05, 0.75); g.add(hip);
  // คอเสื้อแบบชุดสครับ
  const v = at(box(0.12, 0.08, 0.02, shade(shirt, 0.82), { sharp: true }), 0, 1.36, 0.115); v.rotation.z = Math.PI / 4; g.add(v);
  const armL = new THREE.Group(); const armR = new THREE.Group();
  for (const A of [armL, armR]) {
    A.add(at(capsule(0.055, 0.22, shirt), 0, -0.13, 0));
    A.add(at(capsule(0.045, 0.2, skin), 0, -0.36, 0));
    A.add(at(sph(0.05, skin), 0, -0.52, 0.0));
  }
  armL.position.set(-0.235, 1.37, 0); armR.position.set(0.235, 1.37, 0);
  armL.rotation.z = 0.06; armR.rotation.z = -0.06;
  g.add(armL, armR);
  g.add(at(cyl(0.05, 0.055, 0.08, skin), 0, 1.44, 0));
  // ศีรษะและหน้า
  const head = new THREE.Group();
  const face = at(sph(0.14, skin), 0, 0, 0); face.scale.set(1, 1.08, 1); head.add(face);
  const hairM = new THREE.Mesh(new THREE.SphereGeometry(0.148, HQ ? 20 : 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), mat(hair));
  hairM.position.set(0, 0.02, -0.012); hairM.rotation.x = -0.35; head.add(hairM);
  if (long) head.add(at(capsule(0.1, 0.12, hair), 0, -0.1, -0.08));
  for (const x of [-0.05, 0.05]) {
    head.add(at(sph(0.016, 0x1f2a30), x, 0.02, 0.128));
    head.add(at(box(0.04, 0.008, 0.01, shade(hair, 0.9), { sharp: true }), x, 0.06, 0.13));
  }
  head.add(at(sph(0.018, shade(skin, 0.9)), 0, -0.02, 0.14)); // จมูก
  if (mask) head.add(at(box(0.17, 0.08, 0.03, 0xbfe3f2, { sharp: true }), 0, -0.05, 0.13));
  else head.add(at(box(0.05, 0.01, 0.01, 0xb5584a, { sharp: true }), 0, -0.065, 0.132));
  for (const x of [-0.14, 0.14]) head.add(at(sph(0.03, skin), x, 0, 0));
  if (hat) { const h = at(sph(0.155, hat), 0, 0.05, -0.005); h.scale.set(1, 0.62, 1); head.add(h); }
  head.position.set(0, 1.6, 0);
  g.add(head);
  g.userData.limbs = { legL, legR, armL, armR };
  g.userData.head = head;
  return g;
}

export function buildTech() {
  const t = buildPerson({ shirt: 0x0e7c86, pants: 0x24434c, hat: 0x0a5f67 });
  t.add(at(box(0.07, 0.09, 0.01, 0xffffff, { sharp: true }), 0.09, 1.2, 0.125)); // บัตรประจำตัว
  t.add(at(box(0.05, 0.015, 0.012, 0x0e7c86, { sharp: true }), 0.09, 1.235, 0.13));
  const belt = at(capsule(0.16, 0.02, 0x3b4b50), 0, 0.92, 0); belt.rotation.z = Math.PI / 2; belt.scale.set(1, 1.06, 0.78); t.add(belt);
  t.add(at(box(0.1, 0.12, 0.07, 0xffd166), 0.17, 0.86, 0.05)); // กระเป๋าเครื่องมือ
  t.add(at(box(0.012, 0.1, 0.012, 0xe5484d, { sharp: true }), 0.15, 0.95, 0.09)); // ไขควง
  return t;
}
export function buildNurse() { return buildPerson({ shirt: 0xf5f8fa, pants: 0xf5f8fa, hat: 0xf7d6e0, hair: 0x2b1d16, long: true }); }
export function buildORNurse() { return buildPerson({ shirt: 0x5fb49c, pants: 0x5fb49c, hat: 0x5fb49c, hair: 0x2b1d16, mask: true }); }

// ---------------- เฟอร์นิเจอร์ ----------------
export function buildBed(patient = true) {
  const g = new THREE.Group();
  g.add(at(box(2.0, 0.08, 0.95, 0x9db1b6), 0, 0.42, 0));
  for (const x of [-0.9, 0.9]) for (const z of [-0.4, 0.4]) g.add(at(cyl(0.025, 0.025, 0.4, 0x8fa1a6), x, 0.2, z));
  g.add(at(box(1.95, 0.14, 0.9, 0xf4f8f9), 0, 0.53, 0));
  g.add(at(box(0.06, 0.6, 0.95, 0x6f93a8), 1.0, 0.7, 0)); // หัวเตียง
  g.add(at(box(0.05, 0.35, 0.95, 0x6f93a8), -1.0, 0.58, 0));
  g.add(at(box(0.4, 0.08, 0.6, 0xffffff), 0.72, 0.64, 0)); // หมอน
  for (const z of [-0.47, 0.47]) { g.add(at(box(0.9, 0.025, 0.025, 0xb8c6ca, { sharp: true }), 0.35, 0.78, z)); for (const x of [0.0, 0.7]) g.add(at(cyl(0.012, 0.012, 0.22, 0xb8c6ca), x, 0.67, z)); }
  if (patient) {
    g.add(at(sph(0.14, 0xf1c7a1), 0.72, 0.76, 0));
    g.add(at(box(1.2, 0.18, 0.62, 0xffffff, { map: fabricTex(0x9fc5e8), rough: 0.95 }), -0.1, 0.68, 0)); // ผ้าห่ม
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
  const w = box(len, WALL_H, WALL_T, color, { map: wallTex() });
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
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), mat(0xffffff, { map: grassTex(), rough: 0.95 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.03; ground.userData.floor = true; g.add(ground);
  const base = new THREE.Mesh(new THREE.PlaneGeometry(SITE.w, SITE.d), mat(0xffffff, { map: hallTex(), rough: 0.7 }));
  base.rotation.x = -Math.PI / 2; base.position.set(SITE.x, -0.015, SITE.z); base.userData.floor = true; g.add(base);
  // ห้อง
  for (const [id, r] of Object.entries(ROOMS)) {
    const fc = ROOM_FLOOR[id] || 0xffffff;
    const ft = floorTex(fc, r.w, r.d);
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(r.w - 0.05, r.d - 0.05), ft ? new THREE.MeshStandardMaterial({ map: ft, roughness: 0.72, metalness: 0 }) : mat(fc));
    if (!isHQ() && ft) fl.material = new THREE.MeshLambertMaterial({ map: ft });
    fl.rotation.x = -Math.PI / 2; fl.position.set(r.x, 0.0, r.z);
    fl.userData.room = id;
    floors.push(fl); g.add(fl);
    const x1 = r.x - r.w / 2, x2 = r.x + r.w / 2, z1 = r.z - r.d / 2, z2 = r.z + r.d / 2;
    const wc = 0xf7fbfc;
    if (id === 'shop') {
      wallSeg(g, x1, z1, x2, z1, wc); wallSeg(g, x1, z1, x1, z2, wc); wallSeg(g, x2, z1, x2, z2, wc);
      wallWithDoor(g, x1, z2, x2, z2, [0, 1.8], wc);
      for (const x of [-0.95, 0.95]) g.add(at(box(0.1, 1.16, 0.18, 0x5b6f75), x, 0.58, z2));
      const sg = signTex('ห้องช่าง', '#0e7c86');
      if (sg) { const p = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.34), new THREE.MeshBasicMaterial({ map: sg })); p.position.set(1.7, 0.82, z2 + 0.07); g.add(p); }
    } else {
      const s = Math.sign(r.x);
      const inner = s < 0 ? x2 : x1, outer = s < 0 ? x1 : x2;
      wallSeg(g, x1, z1, x2, z1, wc); wallSeg(g, x1, z2, x2, z2, wc);
      wallSeg(g, outer, z1, outer, z2, wc);
      wallWithDoor(g, inner, z1, inner, z2, [r.z, 1.6], wc);
      // แถบสีประจำแผนกบนผนังด้านนอก
      const stripe = box(WALL_T + 0.02, 0.18, r.d - 0.4, Number.parseInt((depts[id]?.color || '#888888').slice(1), 16));
      stripe.position.set(outer, WALL_H - 0.15, r.z); g.add(stripe);
      const dc = depts[id]?.color || '#888888';
      // กรอบประตู
      for (const dz of [-0.85, 0.85]) g.add(at(box(0.18, 1.16, 0.1, 0x5b6f75), inner, 0.58, r.z + dz));
      // ป้ายชื่อแผนกข้างประตู หันออกทางเดิน
      const sg = signTex(depts[id]?.short || id.toUpperCase(), dc);
      if (sg) {
        const p = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.24), new THREE.MeshBasicMaterial({ map: sg }));
        p.position.set(inner - s * 0.075, 0.84, r.z + 1.35); p.rotation.y = -s * Math.PI / 2; g.add(p);
      }
      // หน้าต่างบนผนังด้านเหนือ
      const win = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.42), mat(0xbfe3f2, { opacity: 0.85, rough: 0.05, metal: 0.1 }));
      win.position.set(r.x + s * 1.6, 0.6, z1 + 0.07); g.add(win);
      g.add(at(box(1.9, 0.05, 0.1, 0xdfe8ea, { sharp: true }), r.x + s * 1.6, 0.38, z1 + 0.08));
      // อ่างล้างมือใกล้ประตู
      const sink = new THREE.Group();
      sink.add(at(box(0.5, 0.78, 0.4, 0xdfe8ea), 0, 0.39, 0));
      sink.add(at(cyl(0.16, 0.12, 0.06, 0xffffff, 18), 0, 0.81, 0.02));
      sink.add(at(cyl(0.012, 0.012, 0.16, 0xb8c6ca), 0, 0.9, -0.12));
      sink.position.set(inner - s * 0.4, 0, z2 - 0.4); sink.rotation.y = s * Math.PI / 2; g.add(sink);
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
      if (id !== 'nicu' && !(id === 'or' && k === 'bed2') && !(id === 'lr' && k === 'bed2')) {
        // แผงหัวเตียง: ช่องออกซิเจน (เขียว) อากาศ (ขาวดำ) สุญญากาศ (เหลือง) และปลั๊ก
        const hw = new THREE.Group();
        hw.add(at(box(0.05, 0.24, 0.9, 0xe6ecee), 0, 0.85, 0));
        [[0x46a758, -0.25], [0x2f3b40, -0.1], [0xf2c94c, 0.05], [0xffffff, 0.22], [0xffffff, 0.32]].forEach(([c, z]) => hw.add(at(box(0.02, 0.06, 0.06, c, { sharp: true }), -s * 0.035, 0.85, z)));
        hw.position.set(ROOMS[id].x + s * (ROOMS[id].w / 2 - 0.1), 0, sp[k].z);
        g.add(hw);
      }
      obj.position.set(sp[k].x, 0, sp[k].z);
      g.add(obj);
    }
    // ม่านกั้นระหว่างเตียง
    if (['ipd', 'er', 'icu', 'lr'].includes(id)) {
      const cz = (sp.bed1.z + sp.bed2.z) / 2;
      const cur = new THREE.Group();
      cur.add(at(box(1.9, 0.02, 0.02, 0xb8c6ca, { sharp: true }), 0, 1.55, 0));
      const ct = fabricTex(0xcde9e4);
      const cm = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.25, 12, 1), mat(0xffffff, { map: ct, rough: 0.95, opacity: 0.97 }));
      cm.material.side = THREE.DoubleSide;
      const pos = cm.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.sin(pos.getX(i) * 18) * 0.03);
      cm.geometry.computeVertexNormals();
      cm.position.set(0.3, 0.9, 0); cur.add(cm);
      cur.position.set(sp.bed1.x, 0, cz); g.add(cur);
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
