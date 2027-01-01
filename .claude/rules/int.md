# กฎของ INT

กฎการทำงานของ INT และข้อตรวจของ `/code-review`

## 5 ขั้น
Plan (story + Check, รอ Gate 1) → Build (โค้ด, Check, Build, commit ทีละ story มี story id ใน subject) → Test (เจ้าของอ่านโค้ดและลองบนเครื่องก่อน แล้วเขียนและรัน test เมื่อเจ้าของสั่ง test ไม่ผ่านให้แก้โค้ด ห้ามแก้ test ให้ผ่าน) → Review (`/code-review` แก้ Important) → Verify (verifier รัน Check, Test, Build ยกผลจริงมา)

## เครื่องมือตามเฟส
| เฟส | command | เครื่องมือ |
| --- | --- | --- |
| Requirement | `/int:intent`, `/int:clarify` | `.claude/prds/<name>.prd.md` ตาม `.claude/prds/TEMPLATE.md` (L หรือกำกวม) หรือ `## Intent` ใน plan |
| Design | `/int:plan` | ADR ใน `docs/adr/`, agent Plan, `a11y-reviewer` เมื่อมีหน้าจอใหม่ |
| Plan | `/int:plan`, `/int:analyze` | `.claude/plans/` ตาม `.claude/plans/TEMPLATE.md` |
| Build | `/int:build` | เขียนโค้ด, หา root cause ก่อนแก้, เจ้าของตรวจก่อนเขียน test, `modern-web-guidance` (งาน HTML/CSS/JS ฝั่ง client) |
| Review, Verify | `/int:verify` | `/code-review`, `/security-review` (เกณฑ์ `int:owasp-top-10`), `db-reviewer`, `a11y-reviewer`, verifier ตาม `.claude/rules/agents.md` |
| Deploy | `/int:pr`, `/int:release` | `git push -u` branch งาน + `gh pr create` คนเป็นผู้ merge · release: version, `CHANGELOG.md`, e2e, tag |

- `modern-web-guidance@googlechrome` (Google Chrome) เปิดทุก repo และล็อก commit ของ marketplace ไว้ใน `.claude/settings.json` ทำตาม SKILL.md ของ skill (รัน `modern-web-guidance@latest` ผ่าน `npx -y` หรือ `pnpx` ที่ allow ไว้) ไม่มีเน็ตหรือ Node ต่ำกว่า 22 ให้ทำงานต่อโดยไม่ใช้ guide และบอกในสรุป repo ที่ไม่มีหน้าเว็บตั้ง `"modern-web-guidance@googlechrome": false` ได้ `/int:init` ไม่เปลี่ยนกลับ ได้ skill `chrome-extensions` มาด้วยเพราะอยู่ใน plugin เดียวกัน
- ไม่ใช้ skill ภายนอกที่แย่งขั้นของ INT: `using-git-worktrees`, `subagent-driven-development`, `dispatching-parallel-agents`, `requesting-code-review`, `finishing-a-development-branch`, `executing-plans`

## Slash command ตามขั้น
`<base>` ในคำสั่ง git ของทุก skill คือ branch ที่งานจะ merge เข้า: `git config branch.<branch งาน>.base` ถ้าตั้งไว้ (โปรเจกต์ที่มีหลาย release line เช่น `git config branch.fix/x.base self-host`) ไม่ตั้งคือ `main`

คนหรือ coordinator ใน Orca สั่งทีละขั้น (worker เรียกผ่าน Skill tool ได้) Claude ไม่เรียก skill ของขั้นเองถ้าไม่ได้ถูกสั่ง (skill how-to ของ stack เช่น `int:nextjs-prisma`, `int:nextjs-better-auth`, `int:nextjs-rbac` และ skill ออกแบบ `int:ui-designer`, `int:int-ux-writing` เรียกเองได้เมื่องานตรงกับ description) และไม่เรียก command ถัดไปต่อเอง ทุกตัวตรวจเงื่อนไขก่อนเริ่มจากไฟล์ ไม่ผ่านให้บอก command ที่ควรเรียกแทนแล้วหยุด `/int:flow` บอกขั้นปัจจุบันแบบอ่านอย่างเดียว งานหน้าจอเรียก `/int:ui-brief` ก่อนหรือหลัง intent ได้ (ไม่บังคับ) เพื่อเก็บความต้องการเป็น `docs/mockups/<slug>/brief.md` skill ที่ไม่มี `int:` นำหน้า (เช่น `intent`, `analyze`) คือ skill ของโปรเจกต์ ไม่ใช่ `/int:intent`
- S: `/int:intent` → `/int:build` → เจ้าของตรวจ → `/int:build` (รอบ test) → `/int:verify` (แค่ Check, Test, Build) → Gate 2 → `/int:pr`
- M/L: `/int:intent` → `/int:clarify` → `/int:plan` → `/int:analyze` → Gate 1 → `/int:build` → เจ้าของตรวจ → `/int:build` (รอบ test) → `/int:verify` → Gate 2 → `/int:pr` (L: build ถึง Gate 2 ทุก milestone PO เลือกว่าจะเปิด PR ทุก milestone หรือ PR เดียวตอนจบ `/int:pr` บันทึกเป็นบรรทัด `PR ของ L:` ใต้ `### คำตอบ Gate 1`)
- release (ไม่ใช่ขั้นของงานหนึ่ง): PO สั่ง → `/int:release` → PO ยืนยันเลขและผล → PO merge → ติด tag
- รู้ขั้นจากไฟล์ (ข้อแรกที่ตรง): อยู่บน main ไม่มี plan → intent · branch `release/*` → release · branch งานที่ไม่มี plan ของ branch นี้ แต่แก้ไฟล์ `.md` ที่ชื่อมี plan/spec/prd นอก `.claude/plans/` → เตือน ไม่เดา · branch งานที่ไม่มี plan ของ branch นี้ (งาน S): ยังไม่มี commit → build · มี commit แต่ไม่มี commit ที่ subject ขึ้นต้น `test:` → รอเจ้าของตรวจ (สั่ง test แล้ว → build, ตรวจแล้วและไม่มี test ให้เขียน → verify) · มี commit `test:` → verify แล้วรอ Gate 2 → pr · plan มีแค่ Intent หรือยังไม่มี Requirements แต่มีป้าย `[NEEDS CLARIFICATION: …]` ค้าง → clarify · มี `## Clarify` (คำถามที่ตอบแล้ว หรือ "ไม่มี") แต่ไม่มี Requirements → plan · `draft` ไม่มีบรรทัด `Analyze: สะอาด` → analyze · `draft` มีบรรทัดนั้น → รอ Gate 1 · `approved` + story (`S<n>`, `C<n>`) ค้าง `- [ ]` → build · story ค้างมีแต่ `- [!]` → รอเจ้าของปลด BLOCKED · story ของ milestone ครบ แต่ `T-M<n>` ไม่ติ๊กหรือยังไม่มี → รอเจ้าของตรวจ (สั่ง test แล้ว → build) · `T-M<n>` ติ๊กและ `G2-M<n>` ไม่ติ๊ก (ไม่ว่ามี `## Converge` เดิมหรือไม่) → verify แล้วรอ Gate 2 · `G2-M<n>` ติ๊ก ยังไม่มี PR → pr · PR ที่มี milestone สุดท้าย merged → done

## Gate
- Gate 1: Product Owner (PO) อนุมัติ plan ไม่มีโค้ดก่อน Gate 1 (ยกเว้นงาน S) งาน M/L ขอ Gate 1 ได้เมื่อ `plan-check.sh` ไม่มี `FAIL`, แก้ข้อ CRITICAL/HIGH จาก analyze agent และรันสคริปต์ซ้ำผ่านแล้ว พร้อมบรรทัด `Analyze: สะอาด <วันที่>` และตาราง `### สิ่งที่แก้หลัง analyze` ใต้ `## Gate 1 questions` PO ตอบแล้ว Claude แก้หัวเป็น `approved` ใส่ `อนุมัติโดย: <ชื่อ> <วันที่>` และบันทึกคำตอบใน plan
- เจ้าของตรวจ (ไม่ใช่ Gate): โค้ดครบแล้ว (L: ครบของ milestone) `/int:build` เปิดระบบด้วยคำสั่งในบรรทัด `- Local:` ของ `AGENTS.md` ส่งข้อความสามบรรทัด `เปลี่ยน:` (เพิ่มหรือแก้อะไร) `ไฟล์:` (อยู่ไหน) `ลองที่:` (ลิงก์หรือหน้าจอ) แล้วหยุด ห้ามเขียน test จนกว่าเจ้าของอ่านโค้ด ลองระบบ และสั่ง test งานที่ไม่มีระบบให้เปิดส่งแค่ข้อความ เจ้าของขอแก้หรือมีการแก้เพิ่มภายหลัง แจ้งด้วยข้อความแบบเดียวกัน requirement ใหม่กลับ Gate 1
- Gate 2: PO อ่าน findings ของ reviewer, สิ่งที่แก้หลังเจ้าของตรวจ และผลรันจริง ไม่ใช่คำสรุป PO บอกว่าผ่านแล้ว `/int:pr` ติ๊ก `- [ ] **G2-M<n>**` ท้าย milestone ก่อน push
- ผล test ของ Gate 2 (`ผลตรวจ: <คำสั่ง> → <ยอดรวม> (<commit>)` ใต้ `G2-M<n>`, งาน S อยู่ในรายงานของ `/int:verify`) ต้องมาจากการรัน Check, Test, Build และ `- Gate 2:` ครบทุกคำสั่งและผ่านหมดบน commit เดียวกันนั้น โดยไม่มีโค้ดค้าง commit แก้ไฟล์นอก `.claude/plans/` (รวมการแก้หลัง test ล้ม) แล้วผลเดิมใช้ไม่ได้ ต้องรันครบทุกคำสั่งใหม่บน commit ใหม่ การรันเฉพาะตัวที่ล้มใช้ระหว่างแก้เท่านั้น `/int:pr` ไม่ push จนกว่าผลตรงกับโค้ด โค้ดเปลี่ยนหลังติ๊ก `G2-M<n>` โดยยังไม่เริ่ม milestone ถัดไปและยังไม่ merge: กลับ `G2-M<n>` เป็น `- [ ]` ลบ `ผลตรวจ:` ใต้มัน แล้ว `/int:verify` และขอ Gate 2 ใหม่
- Merge: เข้า main เมื่อ PO พูดว่า "merge" เท่านั้น
- Release: เมื่อ PO สั่งเท่านั้น รวมทุก PR ที่ merge แล้วเป็นหนึ่ง version `MAJOR.MINOR.PATCH` บันทึกใน `CHANGELOG.md` และ tag `v<เลข>` `/int:release` รัน Check, Build, Test, Gate 2 และ `- E2E:` e2e รันที่ขั้นนี้เท่านั้น บรรทัด Check, Test และ Gate 2 ห้ามมี e2e
- Production: Agent เตรียม release ได้ คนอนุมัติและกดเอง ถ้า PO เป็นผู้พัฒนาด้วย ต้องมีผู้อนุมัติอีกคน
- Requirements เปลี่ยนหลัง Gate 1 ให้แก้ plan แล้วขอ Gate 1 ใหม่ ทำต่างจาก plan ให้แก้ plan ใน commit เดียวกัน

## ขนาดงาน
ตัดสินก่อนเริ่ม ไม่แน่ใจระหว่างสองขนาดให้ถามเจ้าของหนึ่งข้อตาม "รูปแบบการถาม" (A/B พร้อมข้อที่แนะนำ) ก่อนเขียน plan ไม่เผื่อขนาดใหญ่เอง เขียนเหตุผลหนึ่งบรรทัดใน plan

| ขนาด | ตัวอย่าง | Plan | Review |
| --- | --- | --- | --- |
| S | แก้คำผิด, ไฟล์เดียว, ปรับ style, อัปเกรดมาตรฐาน int-dev ที่คัด template ตรงตัว | ไม่มี | ไม่มี เจ้าของตรวจ แล้วทำแค่ Verify |
| M | ฟีเจอร์เล็กในโดเมนเดียว, อัปเกรดมาตรฐานที่ต้องตัดสิน dependency หรือ process | ไฟล์ + Gate 1 | ครั้งเดียวตอนจบ (มี `C<n>` เพิ่มหลัง review ให้ review เฉพาะส่วนที่เพิ่ม) |
| L | ข้ามโดเมน, migration, auth, หน้าจอใหม่, รับ INT ครั้งแรกในโปรเจกต์ที่มีกระบวนการเดิมอยู่แล้ว (แตะ CI, git hook และวิธีทำงานของทั้งทีม) | ไฟล์ แบ่ง milestone + Gate 1 | ครั้งเดียวต่อ milestone, 1 milestone = 1 session (มี `C<n>` เพิ่มหลัง review ให้ review เฉพาะส่วนที่เพิ่ม) |

- requirement กำกวม (มีป้าย `[NEEDS CLARIFICATION: …]` ตอน intent) ไม่ใช่ S ข้อที่เจ้าของยังตอบไม่ได้หลัง clarify (ไม่รู้ หรือรอคนอื่นตัดสิน) ทำให้งานต้องมี PRD แม้เป็น M เพราะขนาดในตารางวัดจากโค้ดที่แตะ ไม่ได้วัดความไม่แน่นอน
- ทบทวนขนาดหนึ่งครั้งตอนจบ clarify (M/L) จากคำตอบ: ต้องใหญ่ขึ้นให้แก้ `ขนาด:` ในบรรทัดหัวเอง ต้องเล็กลงให้ถาม PO แบบ A/B ก่อน แก้เมื่อ PO เห็นด้วยเท่านั้น ทั้งสองแบบเขียนบรรทัดเหตุผลใหม่ว่า `ปรับจาก <เดิม> เป็น <ใหม่> หลัง clarify: <เหตุผล>`
- ตอนเปิด PR บันทึกผลจริงหนึ่งบรรทัด `ผลจริง: ขนาด <ตอน intent>→<ตอนนี้> · story <จำนวน> · commit <จำนวน> · clarify <จำนวนรอบ> รอบ` (M/L ใต้ `G2-M<n>` ของ milestone นั้น, S ใน body ของ PR) ไว้ใช้ทบทวนตารางนี้จากงานจริง

## Plan
- ที่เก็บ: `.claude/plans/<YYYY-MM-DD>-<slug>.plan.md` ที่เดียว (เครื่องมือไม่อ่าน plan ที่อื่น โปรเจกต์ที่มีโฟลเดอร์ spec เดิมให้เขียน plan ใหม่ที่นี่) 1 change = 1 ไฟล์ โครงตาม `.claude/plans/TEMPLATE.md` ทุกหัวข้อ ไม่เกี่ยวให้เขียน "ไม่มี"
- Clarify (M/L): ก่อนเขียน plan ถามไม่เกิน 5 ข้อ เรื่อง scope, requirement, data model บันทึกใต้ `## Clarify` ไม่มีจุดกำกวมเขียน "ไม่มี"
- Constitution check: ไฟล์นี้คือ constitution หนึ่งบรรทัดต่อกฎที่เกี่ยวกับงาน ✅/❌ + เหตุผล กฎที่นับคือทุกบรรทัดในหัวข้อ Gate, ขนาดงาน, Plan, คนเขียนทีละคน, ข้อตรวจตอน review, Corporate Identity, ห้าม ❌ ต้องแก้หรือมีเหตุผล
> override: Constitution check also covers the product principles 1-15 in `docs/constitution.md`, one line per principle that applies; a ❌ on a MUST principle needs a fix or a reason, like an int rule.
- Complexity Tracking (ในหัวข้อ Constitution check): ไม่เพิ่ม abstraction, layer หรือ dependency ที่ไม่จำเป็น · ไม่เพิ่มตารางเกินจำเป็นตาม `.claude/rules/data-design.md` · ทดสอบแบบ integration ก่อน ข้อที่ไม่ผ่านเขียนในตาราง Complexity Tracking: ข้อ, เหตุผล, ทางที่ง่ายกว่าและเหตุที่ไม่เลือก
- ไม่แน่ใจให้ใส่ป้าย `[NEEDS CLARIFICATION: <คำถาม>]` ใน PRD หรือ plan แทนการเดา clarify ตั้งคำถามจากป้ายแล้วลบป้ายเมื่อได้คำตอบ ป้ายค้างตอน analyze เป็น `FAIL` ของสคริปต์ตรวจรูปแบบ ต้องถามเจ้าของก่อนแก้
- ทุก requirement มีรหัส R1… ทุก story ระบุ R# และวิธีทดสอบแยก ทุก R# มี story story ขนาด L ใหญ่เกินหนึ่ง commit ให้หั่นเป็นหลาย story ที่ละชิ้นทดสอบได้เอง PRD เฉพาะงาน L หรือกำกวม งาน M ใช้ `## Intent`
> override: Before writing a PRD or plan, read `docs/project-brief.md` (never edit it). The Intent states the roadmap phase (MVP / Phase 2 / Phase 3, ADR 0006) and no story builds work from a later phase.
- บรรทัดหัว (ขึ้นต้นด้วย `สถานะ:` ตรงตัว ห้ามใช้แบบอื่นเช่น `**Status**:` เพราะ `/int:doctor` อ่านบรรทัดนี้ marker ที่เครื่องมืออ่าน ได้แก่ `สถานะ:`, `draft`/`approved`/`done`, `Analyze: สะอาด`, `## Intent`, `## Clarify`, `## Requirements`, `## Converge` ให้คัดตรงตัว ห้ามแปลแม้ repo ใช้ภาษาอังกฤษ): `สถานะ: draft | approved | done · ขนาด: S | M | L · อนุมัติโดย: <PO> <วันที่> · ผู้ขอยืนยัน: <ชื่อ> · Task: <ลิงก์>`
> override: Plan and PRD bodies are written in English (SongNoi is open source); the Thai template headings and the markers listed above stay verbatim.
- ผลกระทบต่อ data model: มีทุก plan ไม่มีให้เขียน "ไม่มี" งานที่เพิ่มหรือแก้ตารางเขียนตาม `.claude/rules/data-design.md` (หรือ ADR เมื่อเป็นการตัดสินใจเชิงโครงสร้าง) ก่อนเขียน migration
- บรรทัด story: `- [ ] **S1 <ชื่อ>** (R1) ทดสอบแยก: <...>` ใต้บรรทัดมีบรรทัดย่อย `ไฟล์:`, `ตาม:`, `ไม่ทำ:` (ไม่ใช่ checkbox, plan เก่าไม่มีก็ใช้ต่อได้) ติ๊กเป็น `- [x]` ได้หลัง commit ของ story และเมื่อมีบรรทัดย่อย `ผลตรวจ: <คำสั่ง Check, Build> → <ยอดรวมจากการรันจริง>` ของ story นั้น (คำว่า "เสร็จแล้ว" จาก agent หรือ worker ไม่นับ) ไม่รัน test ต่อ story ไม่ติ๊กก่อน ไม่รวมติ๊กตอนจบ ไปต่อไม่ได้: เปลี่ยนเป็น `- [!]` เพิ่มบรรทัดย่อย `BLOCKED: <เหตุผลบรรทัดเดียว และสิ่งที่ต้องได้เพื่อไปต่อ>` ปลดแล้วกลับเป็น `- [ ]` และลบบรรทัด BLOCKED `- [!]` นับเป็น story ค้าง (ยังไม่ครบ) story ที่ติ๊กไปแล้วไม่ต้องย้อนเติม
- ท้ายทุก milestone มีสองบรรทัดตามลำดับ: `- [ ] **T-M<n>** เจ้าของตรวจแล้ว เขียน test` แล้ว `- [ ] **G2-M<n>** Gate 2` ติ๊ก `T-M<n>` เมื่อเจ้าของตรวจและสั่ง test แล้ว เขียน test ตาม "ทดสอบแยก:" ครบ และไฟล์ test ที่เขียนรันผ่าน (ไม่รวม e2e) มีบรรทัดย่อย `ตรวจโดย: <ชื่อ> <วันที่>` และ `ผลตรวจ:` ไม่มี test ให้เขียนใส่ `ผลตรวจ: ไม่ได้วัด (<เหตุผล>)` story `C<n>` ใต้ `## Converge` ที่ทำโค้ดแล้ว เปิด `T-M<n>` ของ milestone นั้นกลับเป็น `- [ ]`
- plan เก่า: ไม่มี `T-M<n>` ให้ `/int:build` เติมก่อน `G2-M<n>` story ที่ค้าง `ผลตรวจ: รอ test` นับว่าโค้ดเสร็จ รัน Check, Build แล้วติ๊ก
- งาน L ที่มีมากกว่าหนึ่ง milestone: แบ่งเป็นส่วนที่ลองใช้ได้จริงต้นจนจบ ไม่แบ่งตามชั้น ใต้หัวข้อมี `จบแล้วลองได้:` (กฎเต็มใน `/int:plan`)
- งานที่ขาดตอน verify: verifier เจอ story หรือ R# ขาดให้ session หลักต่อท้ายใต้ `## Converge <n> (M<k>)` เป็น `- [ ] **C<n> …** (R#) ทดสอบแยก: …` พร้อมบรรทัด `review ถึง: <commit>` และ `findings:` (Important ที่แก้แล้วพร้อมไฟล์ และ Nit ที่เหลือ) ไม่เขียนบรรทัด `ครบ` ห้ามแก้บรรทัดเดิม story ที่โยง R# เดิมกลับไป `/int:build` ต้องมี R# ใหม่ให้ขอ Gate 1 ใหม่
- plan เกิน 40 KB: ย้ายเนื้อ story ที่เสร็จไป `.claude/plans/completed/<plan>-history.md` เหลือ `- [x] **<ID> <ชื่อ>** → history` รายละเอียด design ที่ยาว (โครง module, รายชื่อไฟล์, key ของ i18n) ไปอยู่ใน PRD หรือ ADR plan เก็บ requirement และ story

## รูปแบบการถาม (Clarify, Gate 1)
- Clarify ถาม scope, requirement, data model ก่อนเขียน plan Gate 1 ถามเฉพาะ design ที่เกิดตอนเขียน plan ไม่มีก็ขออนุมัติอย่างเดียว
- ข้อเท็จจริงเป็นหน้าที่ของ AI ต้องเปิดไฟล์หรือรันคำสั่งก่อนถาม
- ถามคนเฉพาะ design, scope, data model, content และขนาดงาน (เมื่อไม่แน่ใจ) ส่วน tooling, ชื่อ class, ค่า default ให้ AI ตัดสินเองและบอกในบรรทัดเดียว
- ทุกข้อมีคำตอบที่แนะนำพร้อมเหตุผลสั้น ผลที่ตามมาเป็นภาษาคน และทางเลือก A/B/C ห้ามถามปลายเปิดเชิงเทคนิค
- ผู้ใช้ตอบ "ตามที่แนะนำ" คือยืนยันคำตอบที่แนะนำทั้งชุด บันทึกใน plan ว่าใครตัดสิน

## คนเขียนทีละคน
- เขียนโค้ดได้ worktree ละหนึ่ง session หรือ worker เท่านั้น ใช้ worktree ที่ Orca สร้าง (หรือ branch ในโฟลเดอร์หลักของโปรเจกต์) เงื่อนไขเมื่อทำพร้อมกันหลาย worktree: ห้ามสองงานแก้ไฟล์เดียวกัน (ผู้ประสานงานเทียบบรรทัด `ไฟล์:` ของ plan หรือคำสั่งงาน S ซ้ำกันให้รอคิว), แยก DB ตอนเขียนโค้ดและพอร์ต dev server ต่อ worktree ตามหัวข้อ "เปิดระบบบนเครื่อง", migration ลง DB กลาง (รวม DB ของ compose ที่เปิดให้เจ้าของลอง) ทีละครั้งโดยขอคิวจากผู้ประสานงานก่อน, เปิดระบบให้เจ้าของลองทีละงานด้วย compose ชุดเดิม worker ที่อ่านอย่างเดียว (ค้น, รีวิว) ทำพร้อมกันได้
- ห้ามสร้าง git worktree เองนอก Orca (`git worktree add`, skill `using-git-worktrees`, `EnterWorktree`)
- subagent ที่แก้ไฟล์ได้ทำงานทีละตัว subagent ที่อ่านอย่างเดียว (ค้น, รีวิว) ทำพร้อมกันได้

## ผลจาก subagent
เลือก subagent, model, effort และรูปแบบผลลัพธ์ตาม `.claude/rules/agents.md` และ CLAUDE.md

## ข้อตรวจตอน review (`/code-review` ใช้หัวข้อนี้)
- ตรงกับ Requirements ของ plan, ไม่มีงานนอกขอบเขต, ไม่มี secret หรือข้อมูลส่วนบุคคลใน log
> override: Also run the product passes in `REVIEW.md` (brief and constitution principles, the two auth worlds, self-host); breaking a MUST principle is Important.
- คอลัมน์ใหม่หรือที่เปลี่ยนความหมายมีระดับใน `## ระดับข้อมูล` ของ plan และป้องกันตาม `.claude/rules/data-protection.md` คอลัมน์ระดับอ่อนไหวหรือความลับ, crypto หรือ key ต้องผ่าน `/security-review` ด้วย `int:owasp-top-10` หมวด A04
- โค้ดทำตาม rule ใน `.claude/rules/stack/` ที่ `paths:` ตรงกับไฟล์ที่แก้ (เช่นฟอร์มตาม `react-hook-form.md`)
> override: `stack: none`: SongNoi's stack rules are `.claude/rules/forms.md` and `.claude/rules/prisma.md` (project-owned, `apps/web/` paths), plus `architecture.md`, `db.md`, `schema.md` and `ui.md`; review against the ones whose `paths:` match.
- Important คือสิ่งที่ทำให้ระบบพัง ข้อมูลรั่ว หรือผิดนโยบาย เรื่องชื่อและสไตล์เป็น Nit
- โค้ดที่แก้มี test ครอบ 80% ขึ้นไป วัดไม่ได้ (เช่น SCSS, ข้อความ) ให้เขียน "ไม่ได้วัด" พร้อมเหตุผล ห้ามเขียน test หลอก

## Corporate Identity
- ลำดับแหล่งอ้างอิง: INT Brand Guidelines → INT System Standard → `.claude/design/DESIGN.md` ถ้าขัดกัน ชั้นบนชนะ
> override: SongNoi is an open-source product, not an INT app: INT Brand Guidelines and INT System Standard do not apply, and `.claude/design/DESIGN.md` is the only design source (`design: client`).
- UI ใช้ token และ component ตาม `DESIGN.md` เท่านั้น ห้ามใส่ค่าสี ฟอนต์ หรือระยะตรงๆ และตรวจกับ Nielsen's 10 Heuristics
- pattern หน้าจอใหม่ที่ยังไม่มีในมาตรฐาน ทำ mockup ให้ PO อนุมัติก่อน ระบบที่จะออกนอก Corporate Identity ต้องมี ADR
- งานของลูกค้าภายนอกใช้ `DESIGN.md` ตามแบรนด์ลูกค้า

## Override กฎ
- ไฟล์ที่คัดจาก template (`.claude/rules/`, `.claude/agents/`, `.claude/plans/TEMPLATE.md`, `.claude/prds/TEMPLATE.md`) แก้ตรงๆ ไม่ได้ เพราะ `/int:init` รอบหน้าจะเสนอทับ ถ้าโปรเจกต์ต้องทำต่างจากกฎข้อไหน ให้เพิ่มบรรทัด `> override: <ทำอะไรแทนและเพราะอะไร>` ใต้กฎข้อนั้น (คำว่า `override:` ตรงตัว ไม่ใช่ชื่อโปรเจกต์ blockquote อื่นเช่น `> หมายเหตุ:` ถือเป็นการแก้ไฟล์ บรรทัดรูปแบบเก่า `> <ชื่อโปรเจกต์>:` ของ 0.10.0 ให้เปลี่ยนเป็นรูปแบบนี้) บรรทัดนี้ชนะกฎข้างบน `/int:doctor` ไม่นับเป็นการแก้ไฟล์ และ `/int:init` ไม่ทับไฟล์ที่มีบรรทัดนี้เงียบๆ บรรทัดเดียวกันใช้เพิ่มกฎได้ด้วย เช่น ไฟล์ constitution ของโปรเจกต์ที่ analyze ต้องตรวจเพิ่ม (ใต้หัวข้อ Plan) หรือ agent ของโปรเจกต์ที่ไม่ใช่ reviewer (ใน `agents.md`)
- โปรเจกต์ที่ไม่ใช้ lefthook: เขียน `> override: lefthook <ใช้อะไรแทนและเพราะอะไร>` ใน `AGENTS.md` แล้วไม่ต้องมี `lefthook.yml` (`/int:doctor` ข้ามข้อ lefthook)

## เปิดระบบบนเครื่อง
- compose ทั้งระบบมีชุดเดียวต่อโปรเจกต์ `name:` เป็นข้อความตายตัว ไม่ใช้ตัวแปร และไม่ตั้ง `COMPOSE_PROJECT_NAME` ทุกงานและทุก worktree ใช้ container ชุดเดิม เปิดระบบให้เจ้าของลองทีละงาน
- ทำงานขนานหลาย worktree: แยกเฉพาะ DB ตอนเขียนโค้ดชื่อ `<app>_<งาน>` ใน Postgres ตัวเดิม (`docker compose exec db createdb`) และแยกพอร์ต dev server ต่อ worktree เจ้าของตั้ง `DATABASE_URL` กับพอร์ตใน `.env` ครั้งหนึ่งต่อ worktree และเป็นคนรัน migration ส่วน `db-test` ใช้ร่วมกัน จึงรัน test ที่แตะ DB ทีละ worktree และเริ่ม `db-test` ใหม่ก่อนรัน repo ที่แยก DB แบบนี้ไม่ได้ (Supabase, WordPress) งานที่แตะ DB รอคิว
- เปิดด้วย `docker compose up -d --build --wait --remove-orphans` (บรรทัด `- Local:` ของ `AGENTS.md`)
- ข้อมูลอยู่ใน named volume และเป็นข้อมูลสมมติ port ผูก `127.0.0.1` ไม่ใส่ secret จริง บริการของ test อยู่ใน `profiles: [test]` ของไฟล์เดียวกัน
- ปิดด้วย `docker compose --profile test down` หรือ `docker compose --profile test stop` ห้ามใส่ `-v` ต้องล้างข้อมูลให้ agent พิมพ์คำสั่งให้ เจ้าของรันเอง
- ก่อนเปิดครั้งแรก agent อ่านไฟล์ compose (ไม่เปิด `.env` และไม่รัน `docker compose config` เพราะพิมพ์ค่าจาก `.env`): DB ที่แอปและ `migrate` ต่อต้องเป็นบริการในชุดเดียวกัน และ port ผูก `127.0.0.1` ค่ามาจาก `env_file` หรือตัวแปรที่ตรวจไม่ได้ให้ถามเจ้าของก่อนเปิด
- DB ของ compose ที่เปิดให้เจ้าของลองนับเป็น DB กลาง: งานที่มี migration ใหม่ต้องขอคิวจากผู้ประสานงานก่อนเปิดระบบ เปิดไม่ขึ้นหรือเจอ migration ของงานอื่นที่ branch นี้ไม่มีให้หยุดถามเจ้าของ
- Supabase ใช้ชุด `docker/supabase/` ที่มีชื่อตายตัวอยู่แล้ว ห้ามแก้

## ผิดซ้ำสองครั้ง
Claude ทำผิดเรื่องเดียวกันครั้งที่สอง ให้เสนอกฎหนึ่งบรรทัดในรายงานท้ายงาน แล้วเพิ่มใต้ `## Things Claude gets wrong` ใน AGENTS.md หลัง PO ตอบโอเคเท่านั้น

## ห้าม
- ห้าม push เข้า main ห้าม force push และห้ามข้าม git hook ด้วย `--no-verify`
- ห้ามอ่านหรือแก้ `.env` และ secret อ่าน `.env.example` แทน
- ห้ามลดความเข้มของ lint, tsconfig, coverage threshold หรือ check เพื่อให้ผ่าน
- อ้าง commit จากผล `git log --oneline` ที่รันจริงเท่านั้น
- คำสั่งถูก deny ให้เขียน `BLOCKED: <เหตุผล>` แล้วหยุด ห้ามลองซ้ำ
