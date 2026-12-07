---
paths:
  - "apps/web/prisma/**"
  - "apps/web/src/modules/**/infrastructure/**"
  - "apps/web/src/modules/**/queries.ts"
---
# การออกแบบตารางใน Prisma
> override: SongNoi-owned copy of int 0.11.0 `stacks/nextjs/.../data-model.md` (stack: none, plan D2 = C): only `paths:` and these override lines differ; copy int updates by hand.

ใช้เฉพาะเมื่อโปรเจกต์ใช้ Prisma โปรเจกต์ที่ใช้อย่างอื่น (เช่น postgres.js, Supabase client, SQL migration ตรง) ข้ามไฟล์นี้ กฎการออกแบบตารางยังใช้ `.claude/rules/data-design.md`

กฎการออกแบบ (3NF, ค่าคำนวณ, JSON, การตั้งชื่อ, data contract, หัวข้อ Data model ใน plan) อยู่ใน `.claude/rules/data-design.md` ไฟล์นี้บอกแค่วิธีทำใน Prisma

## Stack (ห้ามเปลี่ยนโดยไม่มี ADR)
- Prisma 7, schema แยกไฟล์ตามโดเมนใน prisma/schema/
> override: SongNoi keeps one `apps/web/prisma/schema.prisma` file (Prisma 7); splitting it by module needs its own ADR.

## Schema
> override: Existing tables predate these rules (follow-up "Data clean-up" in the int adoption plan); new tables and columns follow them.
- ชื่อตารางผ่าน `@@map("project")` ชื่อคอลัมน์ผ่าน `@map("owner_id")` ฝั่ง TypeScript ใช้ camelCase ได้
- PK `id`, FK มี `@relation` ทุกตัว natural key ใช้ `@unique`, unique คู่ใช้ `@@unique`
- `created_at` / `updated_at`: `@default(now()) @db.Timestamptz` และ `@updatedAt @db.Timestamptz` วันที่ล้วนใช้ `@db.Date`
- เงินใช้ `Decimal @db.Decimal(14, 2)` ห้าม `Float`
- `Json` ใช้ได้เฉพาะตาม "JSON" ใน data-design.md ห้าม `String[]` หรือ scalar list อื่นสำหรับข้อมูลธุรกิจ
- รายการค่าที่ปิดใช้ `enum` รายการที่มีคุณสมบัติเพิ่มใช้ lookup model
- ทุก model และคอลัมน์ที่ความหมายไม่ชัดมี `///` comment และใส่ COMMENT ON TABLE/COLUMN ใน migration ด้วย (Prisma ไม่สร้าง COMMENT ให้)

## Migration
- agent สร้างไฟล์ด้วย `prisma migrate dev --create-only` แล้วแก้ SQL ถ้า Prisma ขอ reset ฐานข้อมูล ให้หยุดแล้วบอกคน
- CHECK constraint, COMMENT, view, materialized view และ GRANT เขียนเองในไฟล์ migration เพราะ Prisma ไม่สร้างให้
- ห้ามรัน `prisma migrate reset`, `migrate deploy` หรือ `db push` เอง (ดู data.md)
> override: `data.md` is not used here (its layout is INT's, ADR 0005 differs); the deny list in `.claude/settings.json` blocks `migrate deploy`.

## View
- SQL ของ view อยู่ใน migration เท่านั้น ห้ามเปิด `previewFeatures = ["views"]` และห้ามประกาศ `view` ใน schema
- แอปอ่าน view ด้วย `$queryRaw` แบบ tagged template เฉพาะใน `src/composition/queries/` ห้าม `$queryRawUnsafe` และห้ามต่อ string
> override: SongNoi has no `src/composition/`: read views only in `src/modules/<feature>/queries.ts` or its `infrastructure/` (ADR 0005).
- parse ผลทุกครั้งด้วย Zod schema ของ view นั้น (ชื่อคอลัมน์ snake_case ตรงกับ view) ก่อนส่งต่อ ถ้า view เปลี่ยนคอลัมน์ ให้แก้ schema ใน commit เดียวกับ migration
- `Decimal` และ `bigint` จาก `$queryRaw` ไม่ใช่ number แปลงใน Zod ให้ชัด

Review: แก้ `prisma/` หรือ view = `db-reviewer` ตรวจตามไฟล์นี้และ data-design.md
บังคับด้วย: ยังไม่มี check (ข้อเสนอ: check:prisma-naming ตรวจ @map/@@map snake_case และห้าม Json/String[] นอกที่ data-design.md อนุญาต)
