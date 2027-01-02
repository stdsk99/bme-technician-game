// ทดสอบโมเดล 3 มิติและผังโรงพยาบาล (สร้างโมเดลได้โดยไม่ต้องมีการ์ดจอ)
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildDevice, buildHospital, buildInstrument, buildTech } from '../js/render/models.js';
import { ROOMS, WARDS, roomSpots, pathBetween, inRoom, SHOP_IDLE, SHOP_STAND, SHOP_BIG_STAND, RACK_STAND, isFloorDevice } from '../js/render/layout.js';
import { DEVICES } from '../js/data/devices.js';
import { DEPARTMENTS } from '../js/data/departments.js';
import { JOBS } from '../js/data/jobs.js';

test('โมเดล 3 มิติของเครื่องมีชิ้นส่วนครบตามข้อมูล ทั้งในแผนกและบนโต๊ะช่าง', () => {
  for (const id of Object.keys(DEVICES)) {
    for (const onBench of [false, true]) {
      const m = buildDevice(id, { onBench });
      assert.deepEqual(Object.keys(m.parts).sort(), Object.keys(DEVICES[id].parts).sort(), `${id} onBench=${onBench}`);
      assert.ok(m.radius > 0 && m.center);
    }
  }
});

test('ชิ้นส่วนที่งานให้ตรวจ มองเห็นได้ในตำแหน่งที่ทำงานนั้น', () => {
  for (const job of JOBS) {
    job.steps.forEach((st, i) => {
      if (st.type !== 'inspect') return;
      const onBench = job.shopFrom != null && i >= job.shopFrom && !isFloorDevice(job.device);
      const m = buildDevice(job.device, { onBench });
      for (const p of st.need) assert.ok(m.parts[p].children.length > 0, `${job.id} ${p} ต้องมีรูปในโมเดล`);
    });
  }
});

test('สร้างอาคาร เครื่องวัด และตัวช่างได้', () => {
  const h = buildHospital(DEPARTMENTS);
  assert.equal(h.floors.length, Object.keys(ROOMS).length);
  for (const t of new Set(JOBS.flatMap((j) => j.steps.filter((x) => x.type === 'measure').map((x) => x.instrument)))) assert.ok(buildInstrument(t).screen);
  assert.ok(buildTech().userData.limbs.legL);
});

test('เส้นทางเดินจากห้องช่างไปทุกแผนกและกลับ เดินผ่านประตูและทางเดิน', () => {
  assert.deepEqual(WARDS.sort(), Object.keys(DEPARTMENTS).sort());
  assert.ok(inRoom('shop', RACK_STAND));
  for (const id of WARDS) {
    const sp = roomSpots(id);
    for (const target of [sp.tech, sp.techBed]) {
      assert.ok(inRoom(id, target), `${id} จุดยืนต้องอยู่ในห้อง`);
      const go = pathBetween(SHOP_IDLE, target);
      assert.deepEqual(go[0], SHOP_IDLE);
      assert.deepEqual(go[go.length - 1], target);
      // ทุกช่วงของเส้นทางต้องเป็นแนวตรงหรือเดินภายในห้องเดียว ไม่ทะลุผนังระหว่างห้อง
      for (let i = 1; i < go.length; i++) {
        const a = go[i - 1], b = go[i];
        const mid = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
        const rooms = Object.keys(ROOMS).filter((k) => inRoom(k, mid));
        assert.ok(rooms.length <= 1);
      }
      const back = pathBetween(target, SHOP_STAND);
      assert.deepEqual(back[back.length - 1], SHOP_STAND);
      assert.ok(pathBetween(target, SHOP_BIG_STAND).length >= 4);
    }
  }
});

test('ทุกจุดเสียและอาการหลอกแสดงในฉากได้ และเอาออกแล้วกลับเป็นเหมือนเดิม', async () => {
  const { makeCue } = await import('../js/render/cues.js');
  const world = { emit() {} };
  JOBS.forEach((job) => job.steps.forEach((st, i) => {
    if (st.type !== 'inspect') return;
    const onBench = job.shopFrom != null && i >= job.shopFrom && !isFloorDevice(job.device);
    const m = buildDevice(job.device, { onBench });
    const count = () => { let n = 0; m.group.traverse(() => { n++; }); return n; };
    const n0 = count();
    const list = [...Object.entries(st.cues).map(([p, k]) => [p, k, false]), ...(st.decoy ? [[st.decoy.part, st.decoy.look, true]] : [])];
    const fxs = list.map(([p, k, d]) => { const fx = makeCue(world, m, p, k, d); assert.ok(fx, `${job.id} ${p} ${k}`); return fx; });
    for (let t = 0; t < 30; t++) for (const fx of fxs) fx.tick(0.1);
    fxs.forEach((fx) => { fx.level = 2; fx.tick(0.1); });
    // อาการที่แตะได้ต้องเป็นของชิ้นนั้น
    m.group.traverse((o) => { if (o.userData.cue && o.isMesh) assert.ok(o.userData.part, `${job.id} อาการต้องระบุชิ้นส่วน`); });
    for (const fx of fxs) fx.dispose();
    assert.equal(count(), n0, `${job.id} เอาอาการออกแล้วต้องเหลือเท่าเดิม`);
  }));
});
