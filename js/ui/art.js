// ภาพวาด SVG ของเกม (วาดขึ้นใหม่ทั้งหมด) — แต่ละชิ้นส่วนที่กดตรวจได้อยู่ใน <g data-part="...">
// ส่วน hit คือพื้นที่กดที่ใหญ่กว่าภาพ ให้กดง่ายบนมือถือ

const DEVICE_ART = {
  pump: {
    view: '0 0 320 250',
    base: `
      <rect x="44" y="0" width="6" height="250" rx="3" class="pole"/>
      <path d="M96 0 h24 v14 h-24z" class="bag"/>
      <rect x="80" y="22" width="160" height="190" rx="14" class="body"/>
      <text x="160" y="206" class="tiny" text-anchor="middle">INFUSION</text>`,
    parts: {
      poleclamp: { hit: [40, 96, 44, 44], svg: `<rect x="50" y="104" width="30" height="26" rx="4" class="metal"/><circle cx="58" cy="117" r="5" class="knob"/>` },
      door: { hit: [86, 70, 46, 120], svg: `<rect x="88" y="72" width="40" height="114" rx="6" class="glass"/>` },
      tubing: { hit: [96, 0, 214, 250], svg: `<path d="M108 14 V230 Q108 244 130 244 H250 l8 -8 l8 8 l8 -8 l8 8 H312" class="tube"/>` },
      clamp: { hit: [94, 212, 30, 30], svg: `<rect x="98" y="216" width="20" height="22" rx="3" class="clamp"/><circle cx="108" cy="227" r="5" class="clampwheel"/>` },
      sensor: { hit: [94, 186, 28, 22], svg: `<rect x="96" y="190" width="24" height="12" rx="2" class="sensor"/>` },
      screen: { hit: [134, 28, 102, 54], svg: `<rect x="138" y="32" width="94" height="44" rx="5" class="lcd"/><text x="185" y="52" class="lcdt" text-anchor="middle">80</text><text x="185" y="68" class="lcds" text-anchor="middle">mL/h</text>` },
      keypad: { hit: [138, 86, 96, 96], svg: `${[0, 1, 2].map((c) => [0, 1, 2, 3].map((r) => `<rect x="${144 + c * 30}" y="${92 + r * 22}" width="24" height="16" rx="4" class="key"/>`).join('')).join('')}` },
      powercord: { hit: [236, 130, 84, 50], svg: `<path d="M240 160 C270 160 270 140 296 140" class="cord"/><rect x="294" y="132" width="18" height="16" rx="3" class="plug"/>` },
      battery: { hit: [250, 22, 66, 54], svg: `<rect x="252" y="24" width="62" height="48" rx="6" class="inset"/><text x="283" y="38" class="tiny" text-anchor="middle">ด้านหลัง</text><rect x="264" y="44" width="34" height="18" rx="3" class="batt"/><rect x="298" y="49" width="4" height="8" class="batt"/>` },
    },
  },
  monitor: {
    view: '0 0 320 250',
    base: `
      <rect x="30" y="22" width="250" height="160" rx="14" class="body"/>
      <rect x="140" y="182" width="30" height="16" class="metal"/>`,
    parts: {
      alarmlight: { hit: [110, 4, 90, 22], svg: `<rect x="120" y="8" width="70" height="12" rx="6" class="alarm"/>` },
      screen: { hit: [40, 30, 186, 144], svg: `<rect x="42" y="32" width="182" height="140" rx="6" class="lcd"/>
        <path d="M50 70 h30 l6 -16 l6 30 l6 -14 h40 l6 -16 l6 30 l6 -14 h50" class="wave g"/>
        <path d="M50 110 q15 -20 30 0 t30 0 t30 0 t30 0 t30 0" class="wave b"/>
        <text x="60" y="160" class="lcds">NIBP 120/80</text>` },
      knob: { hit: [234, 76, 40, 40], svg: `<circle cx="254" cy="96" r="14" class="knob"/><path d="M254 86 v10" class="knobmark"/>` },
      ecgcable: { hit: [36, 176, 74, 74], svg: `<path d="M60 182 C60 210 50 220 46 236 M60 210 C66 222 70 232 72 240 M60 210 C80 216 92 226 98 238" class="cable ecg"/><circle cx="46" cy="238" r="4" class="lead r"/><circle cx="72" cy="242" r="4" class="lead y"/><circle cx="98" cy="240" r="4" class="lead gr"/>` },
      spo2cable: { hit: [110, 176, 60, 52], svg: `<path d="M130 182 C130 200 150 206 152 222" class="cable"/>` },
      spo2probe: { hit: [140, 214, 46, 36], svg: `<rect x="146" y="220" width="28" height="18" rx="8" class="probe"/><circle cx="168" cy="229" r="3" class="red"/>` },
      nibpcuff: { hit: [190, 176, 120, 74], svg: `<path d="M210 182 C210 204 230 210 236 214" class="hose"/><rect x="232" y="206" width="72" height="30" rx="8" class="cuff"/>` },
      powercord: { hit: [276, 100, 44, 70], svg: `<path d="M280 150 C300 150 300 130 306 120" class="cord"/><rect x="298" y="104" width="16" height="16" rx="3" class="plug"/>` },
      battery: { hit: [254, 120, 34, 40], svg: `<rect x="256" y="126" width="28" height="30" rx="4" class="inset"/><rect x="262" y="134" width="16" height="14" rx="2" class="batt"/>` },
    },
  },
  incubator: {
    view: '0 0 320 250',
    base: `
      <rect x="60" y="150" width="200" height="56" rx="8" class="body"/>
      <rect x="80" y="206" width="10" height="30" class="metal"/><rect x="230" y="206" width="10" height="30" class="metal"/>
      <rect x="64" y="236" width="40" height="6" rx="3" class="metal"/><rect x="216" y="236" width="40" height="6" rx="3" class="metal"/>
      <rect x="92" y="134" width="136" height="14" rx="6" class="mattress"/>
      <rect x="262" y="60" width="6" height="150" class="pole"/>`,
    parts: {
      hood: { hit: [70, 50, 180, 84], svg: `<path d="M70 150 L92 60 H228 L250 150 Z" class="hoodglass"/>` },
      porthole: { hit: [96, 102, 128, 26], svg: `<circle cx="112" cy="115" r="11" class="port"/><circle cx="208" cy="115" r="11" class="port"/>` },
      gasket: { hit: [92, 92, 40, 8], svg: `<circle cx="112" cy="115" r="16" class="gasket"/><circle cx="208" cy="115" r="16" class="gasket"/>`, ring: true },
      skinprobe: { hit: [140, 116, 46, 26], svg: `<path d="M160 132 C170 140 200 140 228 146" class="cable"/><circle cx="158" cy="130" r="6" class="probe"/>` },
      panel: { hit: [250, 64, 70, 70], svg: `<rect x="252" y="66" width="64" height="62" rx="6" class="panel"/><text x="284" y="90" class="lcds" text-anchor="middle">36.5°</text><rect x="262" y="104" width="12" height="10" rx="2" class="key"/><rect x="278" y="104" width="12" height="10" rx="2" class="key"/><rect x="294" y="104" width="12" height="10" rx="2" class="key"/>` },
      heater: { hit: [70, 154, 82, 28], svg: `<path d="M76 168 q6 -10 12 0 t12 0 t12 0 t12 0 t12 0 t10 0" class="coil"/>` },
      fan: { hit: [158, 154, 40, 44], svg: `<circle cx="178" cy="176" r="15" class="fan"/><path d="M178 176 l0 -12 M178 176 l10 7 M178 176 l-10 7" class="blade"/>` },
      filter: { hit: [204, 154, 46, 46], svg: `<rect x="210" y="158" width="34" height="38" rx="3" class="filter"/><path d="M214 166 h26 M214 174 h26 M214 182 h26 M214 190 h26" class="mesh"/>` },
      watertray: { hit: [72, 184, 84, 22], svg: `<rect x="76" y="188" width="76" height="14" rx="3" class="tray"/><rect x="104" y="193" width="20" height="4" rx="2" class="handle"/>` },
      powercord: { hit: [256, 160, 64, 50], svg: `<path d="M260 190 C290 190 290 172 300 170" class="cord"/><rect x="298" y="162" width="16" height="16" rx="3" class="plug"/>` },
    },
  },
  // ---------------- รอบ 2 ----------------
  defib: {
    view: '0 0 320 250',
    base: `
      <rect x="40" y="40" width="230" height="170" rx="16" class="body"/>
      <rect x="40" y="40" width="230" height="14" rx="7" class="alarm" style="opacity:.35"/>
      <text x="155" y="200" class="tiny" text-anchor="middle">DEFIBRILLATOR</text>`,
    parts: {
      screen: { hit: [50, 60, 120, 80], svg: `<rect x="54" y="64" width="112" height="72" rx="6" class="lcd"/><path d="M60 104 h20 l6 -22 l8 40 l6 -18 h20 l6 -22 l8 40 l6 -18 h16" class="wave g"/>` },
      energyknob: { hit: [178, 60, 50, 50], svg: `<circle cx="203" cy="85" r="20" class="knob"/><path d="M203 70 v14" class="knobmark"/><text x="203" y="120" class="tiny" text-anchor="middle">J</text>` },
      chargebtn: { hit: [232, 60, 34, 80], svg: `<rect x="236" y="66" width="26" height="22" rx="6" class="key" style="fill:#f2c94c"/><rect x="236" y="98" width="26" height="22" rx="6" class="key" style="fill:#e5484d"/>` },
      readylight: { hit: [180, 118, 46, 24], svg: `<circle cx="203" cy="130" r="7" class="red" style="fill:#46a758"/>` },
      printer: { hit: [54, 144, 112, 30], svg: `<rect x="58" y="150" width="104" height="10" rx="3" class="inset"/><rect x="70" y="158" width="80" height="14" class="tray"/>` },
      padcable: { hit: [16, 120, 40, 90], svg: `<path d="M44 160 C20 170 20 200 30 222" class="cable"/>` },
      pads: { hit: [0, 210, 120, 40], svg: `<rect x="8" y="218" width="44" height="28" rx="8" class="cuff"/><rect x="62" y="218" width="44" height="28" rx="8" class="cuff"/><path d="M30 222 C40 214 70 214 84 218" class="cable"/>` },
      battery: { hit: [250, 150, 66, 54], svg: `<rect x="252" y="152" width="62" height="48" rx="6" class="inset"/><text x="283" y="166" class="tiny" text-anchor="middle">ด้านหลัง</text><rect x="264" y="172" width="34" height="18" rx="3" class="batt"/>` },
      powercord: { hit: [266, 90, 54, 50], svg: `<path d="M270 120 C292 120 292 104 302 100" class="cord"/><rect x="298" y="92" width="16" height="16" rx="3" class="plug"/>` },
    },
  },
  suction: {
    view: '0 0 320 250',
    base: `
      <rect x="120" y="120" width="160" height="90" rx="12" class="body"/>
      <rect x="132" y="210" width="10" height="26" class="metal"/><rect x="258" y="210" width="10" height="26" class="metal"/>
      <rect x="120" y="236" width="160" height="6" rx="3" class="metal"/>`,
    parts: {
      gauge: { hit: [130, 40, 70, 70], svg: `<circle cx="165" cy="75" r="30" class="knob" style="fill:#fff"/><path d="M165 75 L182 58" class="knobmark"/><text x="165" y="98" class="tiny" text-anchor="middle">mmHg</text>` },
      regulator: { hit: [210, 50, 56, 50], svg: `<circle cx="238" cy="75" r="16" class="knob"/><path d="M238 62 v12" class="knobmark"/>` },
      canister: { hit: [20, 90, 80, 130], svg: `<rect x="26" y="100" width="68" height="114" rx="10" class="glass"/><rect x="30" y="160" width="60" height="50" rx="6" class="bag" style="opacity:.6"/>` },
      lid: { hit: [20, 76, 80, 22], svg: `<rect x="22" y="82" width="76" height="14" rx="4" class="metal"/>` },
      filter: { hit: [96, 60, 30, 50], svg: `<rect x="102" y="66" width="18" height="34" rx="6" class="filter"/>` },
      tubing: { hit: [40, 20, 90, 60], svg: `<path d="M60 82 C60 30 110 30 111 66 M50 82 C40 50 20 40 10 30" class="tube"/>` },
      motor: { hit: [130, 130, 140, 76], svg: `<rect x="140" y="140" width="120" height="56" rx="8" class="inset"/><circle cx="200" cy="168" r="18" class="fan"/>` },
      powercord: { hit: [272, 150, 48, 50], svg: `<path d="M278 180 C300 180 300 164 306 160" class="cord"/><rect x="298" y="152" width="16" height="16" rx="3" class="plug"/>` },
    },
  },
  o2conc: {
    view: '0 0 320 250',
    base: `
      <rect x="90" y="30" width="150" height="196" rx="18" class="body"/>
      <circle cx="110" cy="234" r="8" class="metal"/><circle cx="220" cy="234" r="8" class="metal"/>`,
    parts: {
      display: { hit: [104, 40, 80, 40], svg: `<rect x="108" y="44" width="72" height="30" rx="5" class="lcd"/><text x="144" y="64" class="lcds" text-anchor="middle">O₂ 93%</text>` },
      switch: { hit: [190, 40, 44, 40], svg: `<rect x="198" y="48" width="28" height="22" rx="6" class="key g"/>` },
      flowmeter: { hit: [104, 84, 40, 80], svg: `<rect x="114" y="88" width="20" height="70" rx="8" class="glass"/><circle cx="124" cy="120" r="5" class="probe"/>` },
      humidifier: { hit: [150, 90, 60, 70], svg: `<rect x="156" y="96" width="46" height="58" rx="8" class="glass"/><rect x="160" y="124" width="38" height="26" rx="5" class="bag" style="opacity:.7"/>` },
      cannula: { hit: [200, 90, 120, 90], svg: `<path d="M200 110 C260 110 280 140 300 170 M300 170 C310 150 290 140 286 150" class="tube"/>` },
      intakefilter: { hit: [96, 166, 70, 50], svg: `<rect x="102" y="172" width="58" height="40" rx="4" class="filter"/><path d="M106 182 h50 M106 192 h50 M106 202 h50" class="mesh"/>` },
      vents: { hit: [244, 30, 76, 54], svg: `<rect x="246" y="32" width="70" height="48" rx="6" class="inset"/><text x="281" y="46" class="tiny" text-anchor="middle">ด้านหลัง</text><path d="M256 56 h50 M256 64 h50 M256 72 h50" class="mesh"/>` },
      powercord: { hit: [236, 180, 84, 50], svg: `<path d="M240 200 C270 200 280 186 300 184" class="cord"/><rect x="296" y="176" width="16" height="16" rx="3" class="plug"/>` },
    },
  },
  syringe: {
    view: '0 0 320 250',
    base: `
      <rect x="44" y="0" width="6" height="250" rx="3" class="pole"/>
      <rect x="80" y="70" width="200" height="120" rx="14" class="body"/>`,
    parts: {
      poleclamp: { hit: [40, 110, 44, 44], svg: `<rect x="50" y="118" width="30" height="26" rx="4" class="metal"/><circle cx="58" cy="131" r="5" class="knob"/>` },
      syringe: { hit: [96, 74, 130, 30], svg: `<rect x="104" y="80" width="100" height="18" rx="4" class="glass"/><rect x="204" y="85" width="12" height="8" class="glass"/>` },
      holder: { hit: [96, 102, 40, 18], svg: `<rect x="100" y="104" width="30" height="10" rx="3" class="clamp"/>` },
      plunger: { hit: [226, 74, 52, 36], svg: `<rect x="228" y="80" width="44" height="22" rx="4" class="metal"/><rect x="206" y="86" width="24" height="6" class="metal"/>` },
      line: { hit: [0, 60, 104, 40], svg: `<path d="M104 89 C80 89 70 70 10 66" class="tube"/>` },
      screen: { hit: [100, 120, 90, 50], svg: `<rect x="104" y="124" width="82" height="40" rx="5" class="lcd"/><text x="145" y="149" class="lcds" text-anchor="middle">2.0 mL/h</text>` },
      keypad: { hit: [194, 118, 82, 66], svg: `${[0, 1, 2].map((c) => [0, 1].map((r) => `<rect x="${200 + c * 24}" y="${126 + r * 22}" width="18" height="14" rx="4" class="key"/>`).join('')).join('')}` },
      battery: { hit: [250, 10, 66, 54], svg: `<rect x="252" y="12" width="62" height="48" rx="6" class="inset"/><text x="283" y="26" class="tiny" text-anchor="middle">ด้านหลัง</text><rect x="264" y="32" width="34" height="18" rx="3" class="batt"/>` },
      powercord: { hit: [236, 186, 84, 50], svg: `<path d="M240 190 C270 200 280 214 300 214" class="cord"/><rect x="296" y="206" width="16" height="16" rx="3" class="plug"/>` },
    },
  },
  photo: {
    view: '0 0 320 250',
    base: `
      <rect x="96" y="232" width="140" height="8" rx="4" class="metal"/>
      <circle cx="100" cy="242" r="6" class="metal"/><circle cx="232" cy="242" r="6" class="metal"/>`,
    parts: {
      lamphead: { hit: [60, 10, 200, 46], svg: `<rect x="64" y="14" width="192" height="36" rx="12" class="body"/>` },
      leds: { hit: [70, 50, 180, 20], svg: `${[...Array(12).keys()].map((i) => `<circle cx="${82 + i * 15}" cy="58" r="5" class="lead b" style="fill:#79c6ff"/>`).join('')}` },
      fan: { hit: [220, 16, 34, 32], svg: `<circle cx="237" cy="32" r="12" class="fan"/><path d="M237 32 l0 -9 M237 32 l8 5 M237 32 l-8 5" class="blade"/>` },
      arm: { hit: [150, 50, 30, 150], svg: `<rect x="160" y="50" width="10" height="160" class="pole"/>` },
      hourmeter: { hit: [176, 120, 60, 36], svg: `<rect x="180" y="124" width="52" height="26" rx="4" class="lcd"/><text x="206" y="141" class="lcds" text-anchor="middle">h</text>` },
      switch: { hit: [176, 160, 60, 32], svg: `<rect x="184" y="164" width="22" height="20" rx="5" class="key g"/><circle cx="222" cy="174" r="5" class="red" style="fill:#46a758"/>` },
      stand: { hit: [92, 200, 150, 50], svg: `<rect x="140" y="206" width="50" height="26" rx="4" class="metal"/>` },
      powercord: { hit: [240, 190, 80, 50], svg: `<path d="M190 220 C240 220 270 214 296 206" class="cord"/><rect x="292" y="198" width="16" height="16" rx="3" class="plug"/>` },
    },
  },
};

export const PART_IDS = Object.fromEntries(Object.entries(DEVICE_ART).map(([k, v]) => [k, Object.keys(v.parts)]));

// marks: { partId: 'fault' | 'ok' }
export function deviceSVG(id, marks = {}) {
  const a = DEVICE_ART[id];
  const parts = Object.entries(a.parts).map(([pid, p]) => {
    const [x, y, w, h] = p.hit;
    const m = marks[pid] ? ` ${marks[pid]}` : '';
    return `<g class="part${m}" data-part="${pid}" tabindex="0" role="button">
      ${p.svg}
      <rect x="${x}" y="${y}" width="${w}" height="${h}" class="hit" rx="6"/>
    </g>`;
  }).join('');
  return `<svg viewBox="${a.view}" class="device dev-${id}" xmlns="http://www.w3.org/2000/svg">${a.base}${parts}</svg>`;
}

// ภาพเล็กสำหรับใบงาน
export function deviceIcon(id) {
  const a = DEVICE_ART[id];
  const parts = Object.values(a.parts).map((p) => p.svg).join('');
  return `<svg viewBox="${a.view}" class="device icon" aria-hidden="true">${a.base}${parts}</svg>`;
}

const INSTRUMENT_NAMES = {
  esa: 'เครื่องทดสอบความปลอดภัยไฟฟ้า',
  dmm: 'มัลติมิเตอร์',
  flow: 'เครื่องวิเคราะห์อัตราการไหล',
  thermo: 'เครื่องวัดอุณหภูมิอ้างอิง',
  sim: 'เครื่องจำลองสัญญาณผู้ป่วย',
  alarm: 'การทดสอบสัญญาณเตือน',
  defib: 'เครื่องวิเคราะห์เครื่องกระตุกหัวใจ',
  vac: 'มาตรวัดแรงดูดอ้างอิง',
  o2: 'เครื่องวิเคราะห์ออกซิเจน',
  lux: 'เครื่องวัดความเข้มแสงรักษาทารก',
};
export function instrumentName(id) { return INSTRUMENT_NAMES[id] || 'เครื่องวัด'; }

function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

export function instrumentSVG(id, value, unit) {
  const long = String(value).length > 6;
  const probes = {
    esa: `<path d="M60 150 C60 190 120 200 160 210" class="cable"/><path d="M260 150 C260 190 200 200 170 210" class="cable red"/>`,
    dmm: `<path d="M120 172 C110 210 80 220 60 230" class="cable"/><path d="M200 172 C210 210 240 220 260 230" class="cable red"/><rect x="50" y="224" width="16" height="22" rx="3" class="probetip"/><rect x="254" y="224" width="16" height="22" rx="3" class="probetip red"/>`,
    flow: `<path d="M20 120 H50 M270 120 H300" class="tube"/>`,
    thermo: `<path d="M160 172 V220" class="cable"/><circle cx="160" cy="226" r="7" class="probe"/>`,
    sim: `<path d="M70 172 C70 210 40 220 30 236 M160 172 V234 M250 172 C250 210 280 220 290 236" class="cable"/>`,
    alarm: `<circle cx="160" cy="214" r="18" class="bell"/>`,
  }[id] || '';
  const body = id === 'dmm'
    ? `<rect x="100" y="14" width="120" height="160" rx="16" class="inst y"/><rect x="112" y="28" width="96" height="50" rx="5" class="lcd"/><circle cx="160" cy="124" r="24" class="knob"/>`
    : `<rect x="40" y="20" width="240" height="140" rx="14" class="inst"/><rect x="58" y="36" width="204" height="70" rx="6" class="lcd"/><rect x="70" y="120" width="34" height="22" rx="5" class="key"/><rect x="114" y="120" width="34" height="22" rx="5" class="key"/><rect x="158" y="120" width="34" height="22" rx="5" class="key"/><rect x="216" y="120" width="34" height="22" rx="10" class="key g"/>`;
  const tx = 160; const ty = id === 'dmm' ? 62 : 80;
  return `<svg viewBox="0 0 320 250" class="instrument" xmlns="http://www.w3.org/2000/svg">
    ${probes}${body}
    <text x="${tx}" y="${ty}" class="${long ? 'lcdm' : 'lcdbig'}" text-anchor="middle">${esc(value)}<tspan class="lcdu"> ${esc(unit || '')}</tspan></text>
  </svg>`;
}

// แผนผังโรงพยาบาล
export function mapSVG(depts, workshop, counts) {
  const blocks = Object.values(depts).map((d) => {
    const c = counts[d.id] || { open: 0, total: 0 };
    const has = c.total > 0;
    return `<g class="dept${has ? '' : ' empty'}" data-dept="${d.id}" tabindex="0" role="button" aria-label="${d.name}">
      <rect x="${d.x}" y="${d.y}" width="${d.w}" height="${d.h}" rx="12" class="room" style="--dc:${d.color}"/>
      <rect x="${d.x}" y="${d.y}" width="${d.w}" height="8" rx="4" style="fill:${d.color}"/>
      <text x="${d.x + 12}" y="${d.y + 34}" class="dshort">${d.short}</text>
      <text x="${d.x + 12}" y="${d.y + 54}" class="dname">${d.name}</text>
      ${has ? `<g class="badge"><circle cx="${d.x + d.w - 22}" cy="${d.y + 30}" r="15" style="fill:${d.color}"/><text x="${d.x + d.w - 22}" y="${d.y + 35}" text-anchor="middle" class="bnum">${c.open}</text></g>
      <text x="${d.x + 12}" y="${d.y + d.h - 14}" class="dsub">งานรอ ${c.open} จาก ${c.total}</text>` : `<text x="${d.x + 12}" y="${d.y + d.h - 14}" class="dsub">ไม่มีงานในด่านนี้</text>`}
    </g>`;
  }).join('');
  return `<svg viewBox="0 0 360 550" class="map" xmlns="http://www.w3.org/2000/svg">
    <rect x="0" y="0" width="360" height="550" rx="18" class="ground"/>
    <rect x="172" y="130" width="16" height="410" class="corridor"/>
    <rect x="10" y="405" width="340" height="12" class="corridor"/>
    <rect x="10" y="135" width="340" height="12" class="corridor"/>
    <rect x="10" y="275" width="340" height="12" class="corridor"/>
    <g class="shop"><rect x="${workshop.x}" y="${workshop.y}" width="${workshop.w}" height="${workshop.h}" rx="12" class="room ws"/>
      <text x="${workshop.x + 16}" y="${workshop.y + 36}" class="dshort">ห้องช่าง</text>
      <text x="${workshop.x + 16}" y="${workshop.y + 58}" class="dname">${workshop.name}</text>
      <text x="${workshop.x + 16}" y="${workshop.y + 84}" class="dsub">จุดเริ่มเวร คลังอะไหล่ และเครื่องสำรอง</text>
      ${techSVG(workshop.x + workshop.w - 70, workshop.y + 18, 0.75)}
    </g>
    ${blocks}
  </svg>`;
}

// ตัวช่าง (ใช้ในแผนผังและหน้าแรก)
export function techSVG(x = 0, y = 0, s = 1) {
  return `<g transform="translate(${x} ${y}) scale(${s})" class="tech">
    <rect x="18" y="44" width="44" height="46" rx="12" class="shirt"/>
    <circle cx="40" cy="28" r="18" class="skin"/>
    <path d="M22 24 Q40 2 58 24 Z" class="cap"/>
    <rect x="30" y="56" width="20" height="14" rx="3" class="badge2"/>
    <path d="M62 62 l12 -6 l4 8 l-12 6 z" class="tool"/>
  </g>`;
}

export function logoSVG() {
  return `<svg viewBox="0 0 120 120" class="logo" aria-hidden="true">
    <circle cx="60" cy="60" r="56" class="lg-bg"/>
    <path d="M50 26 h20 v24 h24 v20 h-24 v24 h-20 v-24 h-24 v-20 h24 z" class="lg-cross"/>
    <path d="M30 82 l14 -14 l8 8 l-14 14 z" class="lg-tool"/>
    <circle cx="86" cy="36" r="9" class="lg-gear"/>
  </svg>`;
}
