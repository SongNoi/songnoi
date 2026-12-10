---
paths:
  - "**/prisma/**"
  - "**/migrations/**"
  - "**/*.sql"
  - "**/*schema*.php"
  - "**/docs/adr/**"
  - "**/.claude/plans/**"
  - "**/*crypto*"
  - "**/*secret*"
  - "**/.env.example"
---
# การปกป้องและเข้ารหัสข้อมูล

ใช้กับทุก stack วิธีทำเฉพาะ stack อยู่ใน `.claude/rules/stack/` เกณฑ์ตรวจคือ skill `int:owasp-top-10` หมวด A04 Cryptographic Failures (`references/04-cryptographic-failures.md`) และ OWASP ASVS 5.0 ตามรหัสที่อ้างในแต่ละข้อ ข้อที่เขียนว่า "มาตรฐาน INT" ไม่มีข้อตรงตัวใน OWASP

PDPA ม.37(1) ให้ผู้ควบคุมข้อมูลมี "มาตรการรักษาความมั่นคงปลอดภัยที่เหมาะสม" ตามมาตรฐานขั้นต่ำของคณะกรรมการ กฎหมายไม่ได้กำหนดอัลกอริทึม ไฟล์นี้คือมาตรการของ INT

## ระดับข้อมูล (ASVS 14.1.1, 14.1.2)

| ระดับ | ตัวอย่าง | ต้องทำ |
| --- | --- | --- |
| ทั่วไป | id, สถานะ, ชื่อหน่วยงาน, ข้อมูลที่เผยแพร่ได้ | ไม่มีข้อบังคับเพิ่ม |
| ส่วนบุคคล | ชื่อ-นามสกุล, อีเมล, เบอร์โทร, ที่อยู่, IP, รหัสนักศึกษา/พนักงาน | ห้ามลง log (log แค่ id), mask เมื่อแสดงหรือ export ให้คนที่ไม่จำเป็นต้องเห็นเต็ม, ไม่อยู่ใน URL |
| อ่อนไหว | หมวดข้อมูลอ่อนไหวตาม PDPA ม.26 ทั้งหมด (เชื้อชาติ, ความคิดเห็นทางการเมือง, ความเชื่อ/ศาสนา, พฤติกรรมทางเพศ, ประวัติอาชญากรรม, สุขภาพ, ความพิการ, สหภาพแรงงาน, พันธุกรรม, ชีวภาพ) **และ** เลขบัตรประชาชน, passport, เลขบัญชีธนาคาร, เลขบัตรเครดิต | ทุกข้อของ "ส่วนบุคคล" + เข้ารหัสรายคอลัมน์ในแอป (หัวข้อ At rest) + `/security-review` |
| ความลับ | รหัสผ่าน, token, API key, กุญแจเข้ารหัส, secret ของระบบ, secret ที่แอปต้องอ่านกลับ (OAuth token ของบริการภายนอก, API key ของ tenant, webhook secret) | รหัสผ่านและ token ที่ระบบออกเองเก็บเป็น hash · secret ที่แอปต้องอ่านกลับเข้ารหัสด้วย helper กลางแบบเดียวกับ "อ่อนไหว" · key และ secret ของระบบอยู่ใน secret store (หัวข้อ รหัสผ่านและ token, กุญแจ) + `/security-review` |

- ระดับ "อ่อนไหว" ของ INT **กว้างกว่า ม.26** เพราะเลขบัตรและบัญชีทำให้สวมรอยหรือเสียหายทางการเงินได้ ถ้าเก็บผ่านความยินยอมตาม ม.26 ยังต้องเข้ารหัสด้วย
- คอลัมน์ที่รวมหลายระดับ (เช่น JSON หรือข้อความอิสระที่ผู้ใช้อาจพิมพ์เลขบัตร) ใช้ระดับสูงสุดที่เป็นไปได้
- เก็บเท่าที่จำเป็น ไม่ต้องใช้ก็ไม่เก็บ (A04 "Don't store sensitive data unnecessarily") และลบตามรอบที่กำหนด (ASVS 14.2.7)
- plan ทุกฉบับมีหัวข้อ `## ระดับข้อมูล`: ทุกคอลัมน์ใหม่หรือที่เปลี่ยนความหมายมีระดับและวิธีป้องกัน คอลัมน์ "ทั่วไป" ของตารางเดียวกันรวมเป็นบรรทัดเดียวได้ ไม่มีคอลัมน์ใหม่เขียน "ไม่มี"
- โปรเจกต์ที่มีข้อมูลอ่อนไหวเป็น plaintext อยู่แล้ว: กฎนี้ใช้กับคอลัมน์ใหม่และคอลัมน์ที่แก้ ของเดิมจดเป็นหนี้แล้วทำ plan แยก (ย้ายข้อมูลพร้อมเข้ารหัส)

## ระหว่างส่ง (in transit)

- HTTPS ทุกหน้าและทุก API, TLS 1.2 ขึ้นไปเท่านั้น ปิด 1.0/1.1 ใช้เฉพาะ cipher suite ที่มี forward secrecy (ECDHE) ไม่ใช้ static RSA key exchange (A04, ASVS 12.1.1)
- HSTS `Strict-Transport-Security: max-age=63072000; includeSubDomains` ที่ host หรือ app (A04, OWASP HSTS Cheat Sheet) ไม่ใส่ `preload` ถ้าไม่มี ADR เพราะถอนยาก
- connection ฝั่ง server ไป DB, API ภายใน และบริการภายนอกใช้ TLS และตรวจ certificate (ASVS 12.3.1, 12.3.2): PostgreSQL ใช้ `sslmode=verify-full` พร้อม CA ของผู้ให้บริการใน staging และ production · DB ในเครื่อง (docker, `supabase start`) ยกเว้นได้
- ข้อมูลส่วนบุคคลขึ้นไปห้ามอยู่ใน URL หรือ query string (ASVS 14.2.1) และ response ที่มีข้อมูลอ่อนไหวหรือความลับตั้ง `Cache-Control: no-store` (ASVS 14.3.2)

## เมื่อเก็บ (at rest)

- ทุกระดับพึ่ง disk และ backup encryption ของแพลตฟอร์ม (Supabase, cloud DB, host) ตรวจว่าเปิดอยู่และจดใน ADR หรือ README ของโปรเจกต์
- ระดับอ่อนไหว: เข้ารหัสรายคอลัมน์**ในแอป**ด้วย AES-256-GCM ซึ่งเป็น authenticated encryption (A04 "Always use authenticated encryption", ASVS 11.3.2, 11.3.3)
  - IV 12 byte จาก CSPRNG ใหม่ทุกครั้งที่เข้ารหัส (A04) ห้ามใช้ซ้ำกับ key เดียวกัน (ASVS 11.3.4) ตรวจ auth tag ทุกครั้งที่ถอด ถอดไม่ผ่านให้ throw ห้ามคืนค่าว่าง ข้อความ error ไม่บอกสาเหตุหรือค่า ciphertext · key หนึ่งตัวเข้ารหัสไม่เกิน 2^32 ครั้ง (IV สุ่ม) เกินกว่านั้นให้ rotate
  - เก็บ key id คู่กับ ciphertext ในค่าเดียวกัน และผูก ciphertext กับที่อยู่ของมันด้วย AAD = key id + `ตาราง.คอลัมน์` + primary key ของแถว helper บังคับส่ง AAD ทั้งตอนเข้ารหัสและถอด (กันสลับ ciphertext ข้ามแถวหรือข้ามคอลัมน์ มาตรฐาน INT) เพื่อ rotate ได้โดยถอดของเก่าด้วย key เดิม (OWASP Cryptographic Storage "Marking each item with the ID of the key", ASVS 11.2.2)
  - helper เข้ารหัสกลางตัวเดียวต่อโปรเจกต์ ห้ามเรียก crypto API ตรงจากที่อื่น ถอดเฉพาะฝั่ง server ตอนที่ต้องใช้ค่าจริง ห้ามส่ง ciphertext หรือ key ไป client
  - ไม่ใช้ฟังก์ชันเข้ารหัสในฐานข้อมูล (เช่น pgcrypto `pgp_sym_encrypt`) กับข้อมูลอ่อนไหว เพราะ key ต้องส่งเป็นค่าใน SQL จึงอาจตกใน log หรือ `pg_stat_statements` และคนที่เข้า DB ได้ก็ถอดได้ (มาตรฐาน INT)
  - ต้องค้นแบบตรงตัว (เช่น หาด้วยเลขบัตร): เพิ่มคอลัมน์ `<col>_bidx` = HMAC-SHA-256 ของค่าที่ normalize แล้ว ด้วย key แยกจาก key เข้ารหัสและแยกต่อคอลัมน์ (key ต่อคอลัมน์ หรือ derive ด้วย HKDF info = `ตาราง.คอลัมน์`) การ normalize (ตัดช่องว่าง/ขีด, ตัวพิมพ์) อยู่ใน helper กลางและมีเวอร์ชัน unique/index ที่คอลัมน์นี้ ห้ามค้นแบบบางส่วนหรือเรียงลำดับด้วยค่าอ่อนไหว · blind index เปิดเผยว่าค่าไหนซ้ำกันและซ้ำบ่อยแค่ไหน และถ้า key รั่ว ค่าที่เดาง่าย (เลขบัตร 13 หลัก, เบอร์โทร) ถูกไล่หาได้ offline ใช้เฉพาะคอลัมน์ที่ต้องค้นจริง ห้ามใช้กับค่าที่มีไม่กี่แบบ (เช่น ศาสนา, กรุ๊ปเลือด) และห้าม deterministic หรือ order-preserving encryption แบบการค้นอื่นดูตาราง "ค้นหาข้อมูลที่เข้ารหัส" ใน `.claude/rules/stack/data-protection.md` ของ stack nextjs ซึ่งใช้หลักเดียวกันกับทุก stack (มาตรฐาน INT)
- ห้ามเข้ารหัสด้วยอัลกอริทึมหรือโหมดอื่น (ECB, CBC ที่ไม่มี MAC, DES, RC4) หรือเขียน crypto เอง ใช้ library มาตรฐานของภาษา (ASVS 11.3.2)
- post-quantum (A04) ยังไม่บังคับในมาตรฐานนี้ ระบบที่ข้อมูลต้องเป็นความลับนานหลายสิบปีเขียน ADR

## รหัสผ่านและ token

- ใช้ auth library หรือแพลตฟอร์มที่โปรเจกต์ใช้อยู่ (Better Auth, Supabase Auth, WordPress) และใช้อัลกอริทึมค่าเริ่มของมัน (scrypt, bcrypt) ห้ามเขียนการ hash รหัสผ่านเอง แพลตฟอร์มที่ใช้ bcrypt จำกัดรหัสผ่านไม่เกิน 72 byte (OWASP Password Storage)
- ถ้าแอปต้อง hash รหัสผ่านเอง: Argon2id ขั้นต่ำ m=19 MiB, t=2, p=1 (OWASP Password Storage Cheat Sheet, ASVS 11.4.2) ห้าม MD5, SHA-1, SHA-256 เปล่า
- token ที่ระบบออกให้ (API key, invite, reset link, magic link ที่เขียนเอง) สุ่มจาก CSPRNG อย่างน้อย 128 bit เก็บเฉพาะ SHA-256 ของ token แสดงค่าจริงครั้งเดียวตอนสร้าง มีวันหมดอายุ และใช้ครั้งเดียวเมื่อเป็น reset, invite หรือ magic link (ASVS 6.5.2 ครอบเฉพาะ lookup secret ของ MFA การใช้กับ token อื่นเป็นมาตรฐาน INT) token สุ่มไม่ต้องใช้ KDF แบบรหัสผ่าน
- secret ที่แอปต้องอ่านกลับ (OAuth access/refresh token ที่แอปเก็บเอง, API key ของบริการภายนอกต่อ tenant, webhook secret) hash ไม่ได้ ให้เข้ารหัสด้วย helper กลาง (AES-256-GCM + AAD) แบบเดียวกับระดับอ่อนไหว
- ตารางที่ auth library หรือแพลตฟอร์มสร้างและจัดการเอง (เช่น `session`, `account` ของ Better Auth, schema `auth` ของ Supabase, `wp_users`) ทำตามวิธีของ library ไม่ต้องแก้ให้ตรงข้อข้างบน แต่ห้ามเพิ่มคอลัมน์ secret ของเราเองลงตารางเหล่านั้น

## กุญแจ (ASVS 11.1.1, 11.1.2)

- key และ secret อยู่ใน secret store ของ host (Vercel/Docker/CI secrets) ที่ inject เป็น env ตอน runtime หรือใน KMS/vault ที่อยู่นอก DB ของแอป (เช่น cloud KMS, HashiCorp Vault) ห้ามอยู่ใน repo, ไฟล์ `.env` ที่ commit, log หรือ DB เดียวกับข้อมูลที่เข้ารหัส (OWASP Cryptographic Storage "stored in a separate location from encrypted data") `.env.example` มีแค่ชื่อตัวแปร
- Supabase Vault อยู่ใน Postgres ตัวเดียวกับข้อมูล คนที่เข้า DB ได้อ่าน `vault.decrypted_secrets` ได้ จึงใช้เก็บเฉพาะ secret ที่ SQL ต้องใช้เอง (cron, webhook, การเชื่อมระบบ) ห้ามเก็บ key เข้ารหัสหรือ key ของ blind index ของแอป
- OWASP แนะนำ KMS หรือ vault มากกว่า env ถ้าแพลตฟอร์มมีให้ใช้ ให้ย้ายไปใช้
- key แยกต่อ env (dev, staging, production) ห้ามใช้ key ของ production ในเครื่อง dev
- โปรเจกต์ที่มีข้อมูลอ่อนไหวมีเอกสารกุญแจ (README หรือ ADR): key แต่ละตัวใช้ทำอะไร, key id ปัจจุบัน, ใครเข้าถึงได้ และขั้นตอน rotate (สร้าง key id ใหม่ → เข้ารหัสค่าใหม่ด้วย key ใหม่ → job เข้ารหัสของเก่าใหม่ → ถอด key เก่า · เปลี่ยน key ของ blind index ต้องถอดแล้วคำนวณ `_bidx` ใหม่ทุกแถว) และขั้นตอนเมื่อ key รั่ว
- key เข้ารหัสและ key ของ blind index 32 byte สุ่มจาก CSPRNG แยกกัน ห้าม derive ตัวหนึ่งจากอีกตัว ห้ามใช้รหัสผ่านหรือข้อความที่คนตั้งเป็น key

## ไฟล์, export และ backup

- ไฟล์ที่มีข้อมูลส่วนบุคคลขึ้นไปอยู่ใน bucket หรือโฟลเดอร์ที่ไม่เปิดสาธารณะ ดาวน์โหลดผ่าน signed URL อายุไม่เกิน 300 วินาที (ยาวกว่านี้เขียนเหตุผลใน plan) หรือผ่าน route ที่ตรวจสิทธิ์ ออก signed URL หลังตรวจสิทธิ์แล้วเท่านั้น และห้าม log เพราะใครถือ URL ก็โหลดได้
- export (CSV, Excel, รายงาน) และ backup ที่ออกนอกระบบ: ข้อมูลอ่อนไหว mask หรือเข้ารหัส ส่งต่อผ่านช่องทางที่เข้ารหัส และจำกัดคนที่ export ได้ด้วย permission
- ข้อมูลอ่อนไหวไม่อยู่ใน cache ฝั่ง server ที่แชร์, analytics, error tracker หรือ seed/fixture (ใช้ข้อมูลปลอม) (cache ฝั่ง server ตาม ASVS 14.2.2 ที่เหลือเป็นมาตรฐาน INT)

## Review

- diff ที่เพิ่มหรือแก้คอลัมน์ระดับอ่อนไหวหรือความลับ, เรียก crypto, แตะ key/secret หรือ export ข้อมูลส่วนบุคคล → `/security-review` ใช้ `int:owasp-top-10` หมวด A04 เป็นเกณฑ์
- `db-reviewer` ตรวจว่า plan มีหัวข้อ `## ระดับข้อมูล` ครบทุกคอลัมน์ใหม่หรือที่เปลี่ยนความหมาย และคอลัมน์ระดับอ่อนไหวและ secret ที่ต้องอ่านกลับเป็น ciphertext ไม่ใช่ plaintext
