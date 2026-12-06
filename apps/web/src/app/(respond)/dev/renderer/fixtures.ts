// Fixture forms for the renderer dev page: every built-in once, with counters, "Other", checkbox
// limits, `includeTime` and `maxFiles: 3`. Plain data; the page parses it with the real core.
const options = (...labels: string[]) => labels.map((label, i) => ({ id: `opt${i + 1}`, label }))

export const fixtures = {
  en: {
    schemaVersion: 1,
    meta: { title: "Renderer dev form", language: "en" },
    fields: [
      {
        fieldId: "name",
        type: "text",
        label: "Your name",
        help: "As on your ID.",
        required: true,
        config: { minLength: 5, maxLength: 40 },
      },
      {
        fieldId: "story",
        type: "textarea",
        label: "Tell us more",
        config: { maxLength: 200 },
      },
      {
        fieldId: "age",
        type: "number",
        label: "How many people are coming?",
        required: true,
        config: { min: 1, max: 10, integer: true },
      },
      {
        fieldId: "score",
        type: "rating",
        label: "How was it?",
        config: { max: 5 },
      },
      {
        fieldId: "meal",
        type: "choice",
        label: "Pick a meal",
        required: true,
        config: {
          options: options("Rice", "Noodles", "Salad"),
          allowOther: true,
          otherLabel: "Other",
        },
      },
      {
        fieldId: "city",
        type: "dropdown",
        label: "Where do you live?",
        required: true,
        config: { options: options("Bangkok", "Chiang Mai", "Phuket") },
      },
      {
        fieldId: "drinks",
        type: "checkbox",
        label: "Which drinks do you like?",
        required: true,
        help: "Choose up to 3.",
        config: {
          options: options("Tea", "Coffee", "Water"),
          allowOther: true,
          otherLabel: "Other",
          minSelections: 1,
          maxSelections: 3,
        },
      },
      {
        fieldId: "when",
        type: "date",
        label: "When can you come?",
        config: { includeTime: true },
      },
      {
        fieldId: "files",
        type: "file",
        label: "Attach photos",
        required: true,
        config: { maxFiles: 3 },
      },
    ],
  },
  th: {
    schemaVersion: 1,
    meta: { title: "แบบฟอร์มทดสอบตัวเรนเดอร์", language: "th" },
    fields: [
      {
        fieldId: "name",
        type: "text",
        label:
          "ผู้ที่ตั้งใจมาร่วมงานครั้งนี้ ขอทราบชื่อ-นามสกุลของคุณเพื่อใช้ในการลงทะเบียนเข้างานและออกบัตรประจำตัวผู้เข้าร่วม",
        help: "ตามบัตรประชาชน",
        required: true,
        config: { minLength: 5, maxLength: 40 },
      },
      {
        fieldId: "story",
        type: "textarea",
        label: "เล่าให้ฟังเพิ่มเติม",
        config: { maxLength: 200 },
      },
      {
        fieldId: "age",
        type: "number",
        label: "จำนวนผู้เข้าร่วม",
        required: true,
        config: { min: 1, max: 10, integer: true },
      },
      {
        fieldId: "score",
        type: "rating",
        label: "ให้คะแนนความประทับใจ",
        config: { max: 5 },
      },
      {
        fieldId: "meal",
        type: "choice",
        label: "เลือกอาหาร",
        required: true,
        config: {
          options: options("ข้าว", "ก๋วยเตี๋ยว", "สลัด"),
          allowOther: true,
          otherLabel: "อื่น ๆ",
        },
      },
      {
        fieldId: "city",
        type: "dropdown",
        label: "คุณอาศัยอยู่ที่ไหน",
        required: true,
        config: { options: options("กรุงเทพฯ", "เชียงใหม่", "ภูเก็ต") },
      },
      {
        fieldId: "drinks",
        type: "checkbox",
        label: "เครื่องดื่มที่ชอบ",
        required: true,
        help: "เลือกได้ไม่เกิน 3 อย่าง",
        config: {
          options: options("ชา", "กาแฟ", "น้ำเปล่า"),
          allowOther: true,
          otherLabel: "อื่น ๆ",
          minSelections: 1,
          maxSelections: 3,
        },
      },
      {
        fieldId: "when",
        type: "date",
        label: "สะดวกวันไหน",
        config: { includeTime: true },
      },
      {
        fieldId: "files",
        type: "file",
        label: "แนบรูปภาพ",
        required: true,
        config: { maxFiles: 3 },
      },
    ],
  },
} as const
