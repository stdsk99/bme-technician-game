// ชนิดอาการที่แสดงในฉาก 3 มิติ (ใช้ใน jobs.js: cues และ decoy.look)
// sound = เสียงประกอบเมื่อเริ่มขั้นตรวจและเมื่อแตะชิ้นนั้น
export const CUE_KINDS = {
  pinch: { name: 'ตัวหนีบปิดไว้ครึ่งหนึ่ง สายตรงนั้นแบน' },
  kink: { name: 'สายพับเป็นมุมแหลม', screen: 'occlusion' },
  crack: { name: 'ฉนวนแตกเห็นสายทองแดง' },
  swell: { name: 'แบตเตอรี่บวมนูน' },
  cuffleak: { name: 'ผ้าพันแขนพองแล้วยุบ มีลมพุ่งออก', sound: 'hiss' },
  dangle: { name: 'หัววัดหลุดห้อยอยู่' },
  kinkspo2: { name: 'สายหักงอ ค่าออกซิเจนบนจอขาดหาย', screen: 'spo2drop' },
  kinkecg: { name: 'ข้อต่อสายบิดงอ คลื่นหัวใจขาดเป็นช่วง', screen: 'ecgdrop' },
  wet: { name: 'หยดน้ำและคราบเปียกที่ช่องเสียบ' },
  cold: { name: 'ขดลวดเป็นสีเทา ไม่เรืองแสง' },
  sun: { name: 'แดดส่องผ่านหน้าต่างลงบนฝาครอบ' },
  tearleak: { name: 'ยางขอบฉีก มีไอลมอุ่นลอยออก', sound: 'hiss' },
  dirty: { name: 'มีฝุ่นหนาสีคล้ำ' },
  lowbatt: { name: 'ไฟเตือนและรูปแบตเตอรี่สีแดงบนจอ', screen: 'lowbatt', sound: 'beep' },
  suckleak: { name: 'ขอบฝารั่ว ลมถูกดูดเข้า มีเสียงหวีด', sound: 'hiss' },
  wetfilter: { name: 'ตัวกรองเปียกสีเหลืองขุ่น ของเหลวเต็มขวด' },
  ledsout: { name: 'หลอดบางดวงดับ แสงบนพื้นเป็นหย่อม' },
  hourshigh: { name: 'ตัวเลขชั่วโมงสูงและเป็นสีแดง', screen: 'hours' },
  smallsyringe: { name: 'กระบอกเล็กกว่าที่จับกระบอก' },
  syringe50: { name: 'จอตั้งขนาดกระบอก 50 mL', screen: 'syr50' },
  hotvents: { name: 'ฝุ่นจับช่องระบาย มีไอร้อนลอยออก' },
  dirtyfluid: { name: 'ของเหลวขุ่นค้างในขวด' },
  missing: { name: 'สายหายไป เหลือแต่ข้อต่อ' },
  expired: { name: 'ฉลากวันหมดอายุสีแดงบนซองแผ่น' },
  redblink: { name: 'ไฟพร้อมใช้กะพริบสีแดง', sound: 'beep' },
};

// อาการหลอกบนชิ้นที่ปกติ (ดูคล้ายเสีย แต่ไม่ใช่สาเหตุ)
export const DECOY_LOOKS = {
  scuff: 'รอยถลอก',
  dust: 'ฝุ่นบาง ๆ',
  sticker: 'สติกเกอร์ลอก',
};
