// ช่วงวงจรชีวิตเครื่องมือแพทย์ (ตามแผน หัวข้อ 4) — รอบ 1 ใช้ช่วง 5 ถึง 8
export const STAGES = {
  plan:       { n: 1, name: 'วางแผนและประเมินความต้องการ', round: 3 },
  procure:    { n: 2, name: 'จัดหาและคัดเลือก', round: 3 },
  accept:     { n: 3, name: 'ตรวจรับและลงทะเบียน', round: 2 },
  install:    { n: 4, name: 'ติดตั้งและอบรมผู้ใช้', round: 2 },
  operate:    { n: 5, name: 'ใช้งานและสนับสนุนแผนก', round: 1 },
  pm:         { n: 6, name: 'บำรุงรักษาเชิงป้องกัน (PM)', round: 1 },
  cm:         { n: 7, name: 'ซ่อมแก้ไข (CM)', round: 1 },
  qc:         { n: 8, name: 'ควบคุมคุณภาพ', round: 1 },
  safety:     { n: 9, name: 'ติดตามความปลอดภัย', round: 3 },
  retire:     { n: 10, name: 'ทดแทนและปลดระวาง', round: 3 },
};
