# Subagent และ effort

## หลัก
ใช้ subagent เมื่ออ่านเยอะแต่ผลสั้น หรือต้องการมุมมองใหม่ที่ไม่ลำเอียง งานที่ต้องใช้บริบทบทสนทนาหรือแก้ไฟล์ต่อเนื่องให้ session หลักทำ

## ตามเฟส
| เฟส | subagent |
| --- | --- |
| Requirement | ไม่ใช้ |
| Design | ประเมิน: agent Plan เมื่อมีการตัดสินใจเชิงโครงสร้างหรือ ADR, `mockup-builder` สร้างและแก้ mockup ของหน้าจอใหม่ (โหลด skill `int:ui-designer` และ `int:int-ux-writing` เอง), `a11y-reviewer` เมื่อมีหน้าจอใหม่ |
| Plan | S ไม่มี plan, M session หลักเขียนเอง, L ใช้ Explore ค้นก่อน |
| Analyze ก่อน Gate 1 | ทุกงาน M/L: รัน `plan-check.sh` ตรวจรูปแบบก่อน แล้วเรียก agent Plan (อ่านอย่างเดียว) หนึ่งครั้งด้วย brief analyze (ไม่เรียกซ้ำหลังแก้ เรียกซ้ำได้เฉพาะเมื่อเจ้าของเปลี่ยน requirement หรือ data model) |
| ค้น codebase | ทุกขนาด: Explore เมื่ออ่านเยอะแต่ผลสั้น |
| Build | ไม่ใช้ ยกเว้น build พัง: general-purpose แก้ build (brief: คำสั่งที่พัง + error) |
| Review | ทุกงาน M/L: `/code-review` ผู้รีวิวต้องไม่ใช่คนเขียน |
| Reviewer เฉพาะทาง | ตาม diff: `/security-review` (auth, permission/authz, API, ข้อมูลส่วนบุคคล, secret, upload, input จากภายนอก, คอลัมน์ระดับอ่อนไหวหรือความลับ, crypto, key, export ข้อมูลส่วนบุคคล · ใช้ skill `int:owasp-top-10` หมวดที่ตรงกับ diff เป็นเกณฑ์ เรื่องข้อมูลและ crypto ใช้หมวด A04), `db-reviewer` (schema, migration, query: `prisma/`, db-functions, `supabase/migrations/`, SQL), `a11y-reviewer` (UI ที่โต้ตอบได้) |
| Verify ก่อน Gate 2 | ทุกงาน M/L: verifier = general-purpose ใน context ใหม่ (ใน Orca เป็น worker แยก) brief verifier เทียบทุก story และ R# ของ milestone ก่อนรันคำสั่งตรวจ |
| E2E | เฉพาะตอน release (`/int:release`): subagent รัน `- E2E:` แล้วกรอง log เหลือเฉพาะที่ fail |
| Deploy, Docs | ไม่ใช้ |
| Maintain | ประเมิน: วินิจฉัยแบบอ่านอย่างเดียว |
| ดูภาพ | `int:screenshot-verdict` (session หลักห้ามเปิด `.png` เอง) |

## ตามขนาด
- S: ไม่มี (lefthook พอ หรือ git hook ที่บรรทัด `> override: lefthook` ใน `AGENTS.md` ระบุ)
- M: analyze + reviewer + verifier (+ เฉพาะทางเมื่อเข้าเงื่อนไข)
- L: Explore + analyze + reviewer + เฉพาะทาง + verifier

## Brief ตายตัว
ส่งพร้อม path ของ plan ทุกครั้ง ผลไม่เกิน 10 ข้อ (ยกเว้นตาราง story และ R# ของ verifier) ห้ามแก้ไฟล์ (ยกเว้น `mockup-builder` เขียนได้เฉพาะไฟล์ mockup)
- analyze (agent Plan): อ่าน prd (ถ้ามี), plan และ `int.md` ตาม path ที่ได้ (ปกติ `.claude/rules/int.md`) สคริปต์ `plan-check.sh` ตรวจโครงสร้าง, รหัส, ป้ายค้าง และ story ขนาด L ไปแล้ว (ใน Antigravity รัน `bash .agents/scripts/plan-check.sh <path ของ plan>` ก่อนเรียก agent) ตรวจเฉพาะเนื้อหา: ทุก AC# ของ prd มี R# ที่ตรงความหมาย, story ทำให้ R# ครบจริงไม่ใช่แค่อ้างรหัส, วิธีทดสอบแยกพิสูจน์ R# นั้นได้และรันได้โดยไม่รอ story อื่น, มีเรื่องกำกวมที่ไม่ได้ติดป้ายหรือไม่, เหตุผลของ ❌ ฟังขึ้นและ Constitution check ไม่ตกกฎที่เกี่ยว, milestone ของงาน L ไม่แบ่งตามชั้น, ไม่มีงานนอก Intent และไม่ขัดกับ PRD หรือกฎใน `int.md` ตอบเป็นตาราง ID, ระดับ, ตำแหน่ง, สรุป, วิธีแก้ ระดับ CRITICAL = ขัดกฎ `int.md` หรือ story ไม่ทำให้ R# ครบจริง, HIGH = AC# ของ prd ไม่มี R# ที่ตรงความหมาย, วิธีทดสอบไม่พิสูจน์ R# หรือรอ story อื่น, ขัดกับ prd/Intent, มีเรื่องกำกวมที่ไม่ได้ติดป้าย หรือเหตุผลของ ❌ ไม่ฟังขึ้น, MEDIUM/LOW = ที่เหลือ
- verifier (general-purpose): อ่าน plan ส่วนของ milestone นี้และ `git diff <base>...HEAD` ก่อนรันคำสั่งตรวจให้ตอบตารางทุก story และ R# ของ milestone ว่า `มี` หรือ `ขาด` พร้อม `file:line` (ตารางนี้ไม่อยู่ในเพดาน 10 ข้อ) มีข้อ `ขาด` ให้เสนอ `C<n> <ชื่อ> (R#) ทดสอบแยก: ...` และส่งผลกลับทันทีโดยไม่รันคำสั่งตรวจ ครบแล้วจึงรัน Check, Test, Build และบรรทัด `- Gate 2:` ของ `AGENTS.md` (ถ้ามีและไม่ใช่ `ไม่มี`) ครบทุกคำสั่ง ไม่รัน `- E2E:` ยกผลจริงพร้อม commit ที่รัน (`git rev-parse --short HEAD` และบอกถ้า `git status` มีไฟล์ค้างนอก `.claude/plans/`)
- mockup-builder: หน้าจอที่ทำ, path ของ mockup (ปกติ `docs/mockups/<slug>/<หน้าจอ>.html`) path ของ UI brief (ถ้ามี) และคำติของ Product Owner ตรงตัว (รอบแก้) ผลมี `ต้อง clarify:` เมื่อหน้าจอต้องมี user journey, สิทธิ์, ช่องข้อมูล หรือ state ที่ Clarify หรือ UI brief ไม่ได้บอก ให้ใส่ป้าย `[NEEDS CLARIFICATION: …]` ใน plan แล้วกลับ `/int:clarify` ห้าม session หลักเดาแทนหรือทำ mockup ส่วนนั้นเอง

## กติกา
- ห้ามส่งต่อเป็นทอด subagent ไม่เรียก subagent อื่น
- ผลไม่เกิน 10 ข้อ (ยกเว้นตาราง story และ R# ของ verifier) ทุกข้อมี file:line แยก Important กับ Nit ห้ามแปะโค้ดหรือ log
- brief ส่งแค่โค้ดกับ prd/plan ไม่ส่งข้อสรุปที่อยากให้ยืนยัน
- reviewer ไม่เจอปัญหา ไม่ต้องเรียกตัวที่สองมาตรวจซ้ำ
- agent ที่เขียนเองมีแค่ `db-reviewer`, `a11y-reviewer`, `mockup-builder` ใน `.claude/agents/` reviewer เพิ่มของ stack ต้องประกาศในไฟล์นี้
> override: SongNoi's former role agents (planner, requirements-analyst, solution-architect, developer, test-engineer, artifact-analyzer, convergence-auditor, spec-reviewer) are retired and removed in M3 of the int adoption plan; do not call them. spec-reviewer's product checks live in `REVIEW.md` through the review override in `int.md`.
- model ของ subagent อยู่ใน frontmatter ห้ามเรียก subagent นอกไฟล์นี้

## Effort ของ session หลัก
- ค่าเริ่มต้นตามขนาดงาน: S low, M medium, L high
- บังคับ opus/high: clarify, plan, design (ตีโจทย์และตัดสิน design ส่วนการสร้างและแก้ mockup HTML ส่งให้ `mockup-builder` ที่เป็น sonnet เพราะโจทย์ชัดแล้วและแก้หลายรอบ), schema/migration, auth/security, ข้อมูลส่วนบุคคล, integration ภายนอก, refactor หลายชั้น, release
- ห้าม `xhigh`/`max` เป็นค่าเริ่มต้น ยกขึ้นหนึ่งขั้นเมื่อ Important แก้ไม่ได้หรือวนซ้ำ ห้ามลดกลาง story บันทึกใน plan
