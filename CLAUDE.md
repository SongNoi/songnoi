@AGENTS.md

# Claude Code only

## Subagents

- เรียกเฉพาะ subagent ใน .claude/rules/agents.md และเฉพาะเมื่อมีเหตุตามตารางนั้น
- ทุกครั้งที่ส่งงาน กำหนดรูปแบบผลลัพธ์: รายการไม่เกิน 10 ข้อ มี file:line ห้ามแปะโค้ด log หรือเนื้อไฟล์

## Session

- plan คือสิ่งที่ส่งต่อระหว่าง session เริ่มจาก story แรกที่ยังไม่ติ๊ก
- ตอน compact ให้เก็บ path ของ plan, story id ที่กำลังทำ, ไฟล์ที่แก้, คำสั่ง check และผลล่าสุด
- คำสั่งถูก deny ให้เขียน BLOCKED: <เหตุผล> แล้วหยุด ห้ามลองซ้ำ
