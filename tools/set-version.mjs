// ใส่เลขรุ่นต่อท้ายชื่อไฟล์ที่ import กัน (?v=รุ่น) เพื่อให้เบราว์เซอร์โหลดไฟล์ใหม่ทันทีหลังอัปเดต
// ใช้: node tools/set-version.mjs 4
import fs from 'node:fs';
import path from 'node:path';

const v = process.argv[2];
if (!v) { console.error('ระบุเลขรุ่น เช่น node tools/set-version.mjs 4'); process.exit(1); }
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const files = [];
(function walk(d) {
  for (const f of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, f.name);
    if (f.isDirectory()) walk(p); else if (p.endsWith('.js')) files.push(p);
  }
})(path.join(root, 'js'));
// ไฟล์เสริมของ Three.js ที่ import ตัวหลักด้วยเลขรุ่น ต้องใช้เลขเดียวกัน ไม่เช่นนั้นจะโหลด Three.js สองชุด
for (const f of fs.readdirSync(path.join(root, 'vendor', 'addons'))) if (f.endsWith('.js')) files.push(path.join(root, 'vendor', 'addons', f));
const fix = (s) => s.replace(/((?:from|import)\s*\(?\s*['"])(\.{1,2}\/[^'"?]+\.js)(\?v=[^'"]*)?(['"])/g, `$1$2?v=${v}$4`);
for (const f of files) fs.writeFileSync(f, fix(fs.readFileSync(f, 'utf8')));
const html = path.join(root, 'index.html');
fs.writeFileSync(html, fs.readFileSync(html, 'utf8')
  .replace(/(src="js\/main\.js)(\?v=[^"]*)?"/, `$1?v=${v}"`)
  .replace(/(href="css\/style\.css)(\?v=[^"]*)?"/, `$1?v=${v}"`));
console.log(`ตั้งรุ่น ${v} ใน ${files.length} ไฟล์`);
