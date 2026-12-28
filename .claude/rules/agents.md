# Subagent และ effort

## หลัก
ใช้ subagent เมื่ออ่านเยอะแต่ผลสั้น หรือต้องการมุมมองใหม่ที่ไม่ลำเอียง งานที่ต้องใช้บริบทบทสนทนาหรือแก้ไฟล์ต่อเนื่องให้ session หลักทำ

## ตามเฟส
| เฟส | subagent |
| --- | --- |
| Requirement | ไม่ใช้ |
| Design | ประเมิน: agent Plan เมื่อมีการตัดสินใจเชิงโครงสร้างหรือ ADR, `mockup-builder` สร้างและแก้ mockup ของหน้าจอใหม่ (โหลด skill `int:ui-designer` และ `int:int-ux-writing` เอง), `a11y-reviewer` เมื่อมีหน้าจอใหม่ |
| Plan | S ไม่มี plan, M session หลักเขียนเอง, L ใช้ Explore ค้นก่อน |
| Analyze ก่อน Gate 1 | ทุกงาน M/L ครั้งเดียว: agent Plan (อ่านอย่างเดียว) brief analyze |
| ค้น codebase | ทุกขนาด: Explore เมื่ออ่านเยอะแต่ผลสั้น |
| Build | ไม่ใช้ ยกเว้น build พัง: general-purpose แก้ build (brief: คำสั่งที่พัง + error) |
| Converge | ทุกงาน M/L (M ตอนจบ, L ทุก milestone): agent Plan (อ่านอย่างเดียว) brief converge |
| Review | ทุกงาน M/L: `/code-review` ผู้รีวิวต้องไม่ใช่คนเขียน |
| Reviewer เฉพาะทาง | ตาม diff: `/security-review` (auth, permission/authz, API, ข้อมูลส่วนบุคคล, secret, upload, input จากภายนอก, คอลัมน์ระดับอ่อนไหวหรือความลับ, crypto, key, export ข้อมูลส่วนบุคคล · ใช้ skill `int:owasp-top-10` หมวดที่ตรงกับ diff เป็นเกณฑ์ เรื่องข้อมูลและ crypto ใช้หมวด A04), `db-reviewer` (schema, migration, query: `prisma/`, db-functions, `supabase/migrations/`, SQL), `a11y-reviewer` (UI ที่โต้ตอบได้) |
| Verify ก่อน Gate 2 | ทุกงาน M/L: verifier = general-purpose ใน context ใหม่ (ใน Orca เป็น worker แยก) brief verifier |
| E2E | ประเมิน (งาน L หรือแตะ flow หลัก): subagent รัน e2e แล้วกรอง log เหลือเฉพาะที่ fail |
| Deploy, Docs | ไม่ใช้ |
| Maintain | ประเมิน: วินิจฉัยแบบอ่านอย่างเดียว |
| ดูภาพ | `int:screenshot-verdict` (session หลักห้ามเปิด `.png` เอง) |

## ตามขนาด
- S: ไม่มี (lefthook พอ หรือ git hook ที่บรรทัด `> override: lefthook` ใน `AGENTS.md` ระบุ)
- M: analyze + converge + reviewer + verifier (+ เฉพาะทางเมื่อเข้าเงื่อนไข)
- L: Explore + analyze + converge + reviewer + เฉพาะทาง + verifier + e2e

## Brief ตายตัว
ส่งพร้อม path ของ plan ทุกครั้ง ผลไม่เกิน 10 ข้อ ห้ามแก้ไฟล์ (ยกเว้น `mockup-builder` เขียนได้เฉพาะไฟล์ mockup)
- analyze (agent Plan): อ่าน prd (ถ้ามี), plan และ `int.md` ตาม path ที่ได้ (ปกติ `.claude/rules/int.md`) ตรวจว่าทุก acceptance criteria (AC#) ของ prd มี R#, ทุก R# มี story, ทุก story โยง R# และมีวิธีทดสอบแยก, constitution check ครบและ ❌ มีเหตุผล, checklist ก่อนออกแบบข้อที่ไม่ผ่านมีแถวใน Complexity Tracking, ไม่มีป้าย `[NEEDS CLARIFICATION: …]` ค้าง, มีหัวข้อผลกระทบต่อ data model, งาน L ที่มีมากกว่าหนึ่ง milestone ไม่แบ่งตามชั้นและทุก milestone มีบรรทัด `จบแล้วลองได้:` (ถ้าเป็น `ไม่มี` ต้องมีเหตุผล), ไม่มี story ขนาด L, ไม่มีงานนอก Intent ตอบเป็นตาราง ID, ระดับ, ตำแหน่ง, สรุป, วิธีแก้ CRITICAL = ขัดกฎ `int.md` หรือ R# ไม่มี story, HIGH = AC# ของ prd ไม่มี R#, story ไม่มีวิธีทดสอบ, ขัดกับ prd/Intent, ป้าย NEEDS CLARIFICATION ค้าง หรือข้อที่ไม่ผ่านไม่มีเหตุผลใน Complexity Tracking, MEDIUM = story ขนาด L (ให้หั่น), MEDIUM/LOW = ที่เหลือ
- converge (agent Plan): เทียบ `git diff <base>...HEAD` กับ story และ R# ของ milestone ใน plan เสนอ story ที่ขาดเป็น `C<n> <ชื่อ> (R#) ทดสอบแยก: ...` หรือตอบว่าครบ
- verifier (general-purpose): อ่าน plan ส่วนของ milestone นี้และ `git diff <base>...HEAD` รัน Check, Test, Build และบรรทัด `- Gate 2:` ของ `AGENTS.md` (ถ้ามีและไม่ใช่ `ไม่มี`) ยกผลจริง ตรวจ Requirements ทีละข้อพร้อม file:line
- mockup-builder: หน้าจอที่ทำ, path ของ mockup (ปกติ `docs/mockups/<slug>/<หน้าจอ>.html`) path ของ UI brief (ถ้ามี) และคำติของ Product Owner ตรงตัว (รอบแก้) ผลมี `ต้อง clarify:` เมื่อหน้าจอต้องมี user journey, สิทธิ์, ช่องข้อมูล หรือ state ที่ Clarify หรือ UI brief ไม่ได้บอก ให้ใส่ป้าย `[NEEDS CLARIFICATION: …]` ใน plan แล้วกลับ `/int:clarify` ห้าม session หลักเดาแทนหรือทำ mockup ส่วนนั้นเอง

## กติกา
- ห้ามส่งต่อเป็นทอด subagent ไม่เรียก subagent อื่น
- ผลไม่เกิน 10 ข้อ ทุกข้อมี file:line แยก Important กับ Nit ห้ามแปะโค้ดหรือ log
- brief ส่งแค่โค้ดกับ prd/plan ไม่ส่งข้อสรุปที่อยากให้ยืนยัน
- reviewer ไม่เจอปัญหา ไม่ต้องเรียกตัวที่สองมาตรวจซ้ำ
- agent ที่เขียนเองมีแค่ `db-reviewer`, `a11y-reviewer`, `mockup-builder` ใน `.claude/agents/` reviewer เพิ่มของ stack ต้องประกาศในไฟล์นี้
> override: SongNoi's former role agents (planner, requirements-analyst, solution-architect, developer, test-engineer, artifact-analyzer, convergence-auditor, spec-reviewer) are retired and removed in M3 of the int adoption plan; do not call them. spec-reviewer's product checks live in `REVIEW.md` through the review override in `int.md`.
- model ของ subagent อยู่ใน frontmatter ห้ามเรียก subagent นอกไฟล์นี้

## Effort ของ session หลัก
- ค่าเริ่มต้นตามขนาดงาน: S low, M medium, L high
- บังคับ opus/high: clarify, plan, design (ตีโจทย์และตัดสิน design ส่วนการสร้างและแก้ mockup HTML ส่งให้ `mockup-builder` ที่เป็น sonnet เพราะโจทย์ชัดแล้วและแก้หลายรอบ), schema/migration, auth/security, ข้อมูลส่วนบุคคล, integration ภายนอก, refactor หลายชั้น, release
- ห้าม `xhigh`/`max` เป็นค่าเริ่มต้น ยกขึ้นหนึ่งขั้นเมื่อ Important แก้ไม่ได้หรือวนซ้ำ ห้ามลดกลาง story บันทึกใน plan
