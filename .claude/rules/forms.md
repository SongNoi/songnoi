---
paths:
  - "apps/web/src/**/*-form.tsx"
  - "apps/web/src/**/*-form-dialog.tsx"
  - "apps/web/test/**/*form*.test.tsx"
  - "apps/web/src/**/application/validation/**"
---
# ฟอร์ม: React Hook Form + Zod + Server Action
> override: SongNoi-owned copy of int 0.11.0 `stacks/nextjs/.../react-hook-form.md` (stack: none, plan D2 = C): only `paths:` and these override lines differ; copy int updates by hand.

ใช้กับทุกฟอร์มใน `src/` ฟอร์มที่ไม่ใช้ RHF ทำตามหัวข้อ "ฟอร์มธรรมดา", "error จาก server" (ส่วนที่ไม่ใช่ `setError`), "Accessibility" และ "ทดสอบ" (ข้อที่ใช้กับฟอร์มนั้นได้)

## เมื่อไรใช้ RHF
- ใช้ RHF เมื่อฟอร์มมีอย่างน้อยหนึ่งข้อ: field array, หลายขั้นตอน, ช่องที่ขึ้นกับค่าช่องอื่น, controlled component (date picker, combobox, select ของ shadcn/ui) หรือต้องตรวจทันทีระหว่างกรอก
- นอกนั้นใช้ฟอร์มธรรมดา ห้ามใช้ RHF กับฟอร์มสั้นที่ไม่เข้าข้อใด
- `package.json` ยังไม่มี `react-hook-form` และ `@hookform/resolvers`: ฟอร์มที่เข้าเงื่อนไขต้องเสนอเพิ่ม dependency เป็นคำถาม Gate 1 ก่อน (dependency ใหม่เป็นการตัดสินใจ architecture) ระหว่างรอหรือถ้าไม่อนุมัติ ใช้ฟอร์มธรรมดา
> override: React Hook Form and `@hookform/resolvers` are in `apps/web` (ADR 0016, D5 = C): admin forms use RHF whatever their size, new ones too. Sign-in and sign-up stay plain until moved separately; respondent forms are rendered by `packages/renderer` from the Form Schema and are outside this rule.
- component ฟอร์มที่ใช้ RHF ชื่อไฟล์ `<ชื่อ>-form.tsx` (เช่น `project-form.tsx`) test วางตามนโยบายเทสต์ของโปรเจกต์ (ไม่มีนโยบาย: `<ชื่อ>-form.test.tsx` ข้างไฟล์)

## ฟอร์มธรรมดา
- `<form action={formAction}>` + `useActionState(action, initialState)` ทำงานได้แม้ JS ยังไม่โหลด action ของฟอร์มแบบนี้มี signature `(prevState, formData: FormData)` แปลงด้วย `Object.fromEntries(formData)` ก่อนส่งให้ use-case (ช่องตัวเลขหรือวันที่ใช้ `z.coerce` ใน schema) แล้วคืน Result เป็น state ห้ามส่ง action แบบ `(input: unknown)` ให้ `useActionState` ตรงๆ
- ปุ่ม submit ใช้ `isPending` จาก `useActionState` ค่าที่กรอกต้องไม่หายเมื่อ server ตอบ error (ส่งค่ากลับใน state หรือใช้ `defaultValue` จาก state)

## Schema
- `useForm({ resolver: zodResolver(schema), defaultValues })` import `schema` จาก `application/validation/` ตัวเดียวกับ use-case ห้ามเขียน schema หรือกฎตรวจใน component
> override: ADR 0005 keeps `src/app/` from importing a module's `application/`, so the client schema (a UX check only, message keys not text) lives next to the form that uses it; the domain and use case keep the real rules (ADR 0016).
- schema ที่มี `coerce`/`transform` ใช้ `useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>`
- การตรวจฝั่ง client เป็น UX เท่านั้น server เป็นแหล่งความจริง: action validate ได้ และ use-case `safeParse` ซ้ำทุกครั้ง ห้ามเชื่อค่าของช่อง `disabled` หรือ hidden ห้ามส่ง field ที่ผู้ใช้ไม่มีสิทธิ์แก้แล้วหวังว่า UI จะซ่อนไว้

## ส่งไป Server Action
- `const [isPending, startTransition] = useTransition()` แล้ว `onSubmit={form.handleSubmit((values) => startTransition(async () => { const result = await action(values); ... }))}`
- action รับ `input: unknown` จึงรับ object ได้ ฟอร์มที่มีไฟล์แนบสร้าง `FormData` จาก values แล้วส่งแทน
- ปุ่ม submit `disabled={isPending}` และเปลี่ยนข้อความเป็น "กำลังบันทึก…" ไม่ใช้ `formState.isSubmitting` คู่กับ transition กดซ้ำระหว่างรอต้องไม่ส่งซ้ำ
- สำเร็จ: `redirect` หรือ `revalidatePath` ทำใน action ส่วนฟอร์มที่อยู่หน้าเดิม `reset(ค่าที่บันทึก)` และแจ้งผลตาม `ux-writing.md`

## error จาก server
- `VALIDATION`: `fieldErrors` key เป็น path คั่นจุดตรงกับชื่อ field (`title`, `items.0.qty`) key ที่เป็นชื่อ field ของฟอร์ม เรียก `setError(key, { type: "server", message: messages[0] }, { shouldFocus: i === 0 })` (`shouldFocus` อยู่ใน argument ที่สาม)
- key ที่ไม่ใช่ชื่อ field (รวม key `""`) และรหัสอื่น (`CONFLICT`, `INVARIANT`, `NOT_FOUND`, `FORBIDDEN`, `UNEXPECTED`) → `setError("root.server", { message })` แสดงด้านบนฟอร์มใน element ที่มี `role="alert"`
- ฟอร์มธรรมดาแสดง `fieldErrors` ใต้ช่องและ message ด้านบนเหมือนกัน ห้ามแสดงข้อความดิบจาก exception

## ค่าเริ่มต้นและ reset
- `defaultValues` ครบทุก field ช่องข้อความใช้ `""` ไม่ใช่ `undefined` (ไม่อย่างนั้นช่องจะเปลี่ยนจาก uncontrolled เป็น controlled)
- ฟอร์มแก้ไขรับ DTO ที่ Server Component โหลดเป็น props ห้าม fetch ค่าเริ่มต้นใน `useEffect` ถ้าข้อมูลเปลี่ยนให้ remount ด้วย `key={dto.id + dto.updatedAt}` หรือ `reset(dto)`
- ฟอร์มยาวที่ `formState.isDirty` เตือนก่อนออกจากหน้า (`beforeunload`)

## Field array
- `useFieldArray` ใช้ `key={field.id}` ห้ามใช้ index เป็น key
- จำนวนแถวตรวจใน schema (`z.array(...).min(1, "...").max(...)`) error ระดับ array (`errors.items?.root` หรือ `errors.items?.message`) แสดงเหนือรายการ
- ปุ่มลบมีชื่อที่บอกแถว (`aria-label="ลบรายการที่ 2"`) เพิ่มแถวแล้วโฟกัสช่องแรกของแถวใหม่ (`append(value, { shouldFocus: true })`)

## หลายขั้นตอน
- `useForm` ตัวเดียวทั้งฟอร์ม ก่อนไปขั้นถัดไปเรียก `await trigger([ชื่อ field ของขั้นนี้])` ถ้าต้องใช้ schema ย่อยให้ได้จาก `schema.pick()` ของ schema เดียวกัน
- เรียก Server Action ครั้งเดียวตอนขั้นสุดท้าย ถ้า error จาก server อยู่ในขั้นก่อนหน้า พาผู้ใช้กลับไปขั้นนั้นแล้วโฟกัสช่อง
- บอกขั้นปัจจุบัน ("ขั้นที่ 2 จาก 3") เปลี่ยนขั้นแล้วย้ายโฟกัสไปหัวข้อของขั้น เก็บร่างลง server ระหว่างขั้นเฉพาะเมื่อ story ระบุ

## Controlled component
- input, textarea, select แบบ native ใช้ `register` component ของ shadcn/ui ตาม `.claude/design/DESIGN.md` ที่ไม่ใช่ native input ใช้ `Controller` หรือ component ฟอร์มของ shadcn ที่ DESIGN.md กำหนด
- ส่ง `field.ref` ให้ element ที่โฟกัสได้ (ไม่อย่างนั้นโฟกัสช่องที่ผิดไม่ทำงาน) และส่ง `field.onBlur`
- ห้ามเก็บค่าของช่องใน `useState` คู่กับ RHF ใช้ `watch`/`useWatch` เมื่อช่องอื่นต้องรู้ค่า

## Accessibility
- ทุกช่องมี `<label htmlFor>` ที่ผูกกับ `id` ของช่อง placeholder ไม่ใช่ label ช่องบังคับบอกด้วยข้อความ ไม่ใช่สีหรือ `*` อย่างเดียว
- ช่องที่ผิด `aria-invalid="true"` และ `aria-describedby` ชี้ `id` ของข้อความ error ใต้ช่อง (รวม helper text ถ้ามี)
- submit แล้วผิด โฟกัสไปช่องแรกที่ผิด (`shouldFocusError` ค่าเริ่มต้นของ RHF ห้ามปิด) error จาก server ทำตามหัวข้อ error จาก server
- ข้อความ error ภาษาไทยเขียนใน schema ทุกข้อ บอกว่าผิดอะไรและแก้อย่างไรตาม `.claude/rules/ux-writing.md` ห้ามปล่อยข้อความเริ่มต้นภาษาอังกฤษของ Zod
> override: i18n wins (ADR 0003): schemas return message keys, and the text comes from `apps/web/messages/{en,th}.json`, never Thai or English literals in the schema; tests check the shown text in both locales where it matters.

## ทดสอบ
library, runner และที่วางไฟล์เทสต์ใช้ตามนโยบายเทสต์ของโปรเจกต์ หัวข้อนี้กำหนดแค่ว่าต้องทดสอบกรณีไหน เพิ่ม dependency สำหรับเทสต์ตามกติกา dependency ของโปรเจกต์
- โปรเจกต์ที่ยังไม่มีเครื่องมือเทสต์ฟอร์ม: `@testing-library/react` + `@testing-library/user-event` บน DOM จำลอง ใช้ได้ทั้ง Vitest (`environment: "jsdom"`) และ node:test (`global-jsdom`) assert ด้วย `expect` ของ runner หรือ `node:assert` ไม่ต้องพึ่ง jest-dom
- หา element ด้วย `getByRole`/`getByLabelText` เท่านั้น เพื่อพิสูจน์ว่า label และ role ผูกถูก action ส่งเข้า component เป็น prop หรือ stub ด้วย sinon/`vi.fn`
- ทุกฟอร์มมี test อย่างน้อย: submit ค่าว่างแล้วเห็นข้อความไทย, `aria-invalid` และโฟกัสอยู่ช่องแรกที่ผิด / `VALIDATION` จาก action ไปอยู่ใต้ช่องที่ถูก / รหัสอื่นไปที่ `role="alert"` / ปุ่ม submit `disabled` ระหว่างรอ / ค่าถูกแล้ว action ได้ค่าที่ผ่าน schema
- schema มี unit test ของตัวเอง

ตัวอย่างต้นแบบ: Golden reference ใน AGENTS.md
Review: `/code-review` ตรวจตามไฟล์นี้ `a11y-reviewer` ตรวจหัวข้อ Accessibility
บังคับด้วย: test ของฟอร์มและ review (ยังไม่มี check)
