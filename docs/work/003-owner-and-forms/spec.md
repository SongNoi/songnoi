# 003 — Owner and forms: spec

Input: [intent.md](intent.md). Roadmap item 003 of ADR 0006 (milestone M2), depends on 001 and 002
(both done). Binding decisions: ADR 0010 (identity), ADR 0009 (versioning), ADR 0012 (Form Schema
v1), ADR 0005 (server actions), ADR 0002 (separate auth worlds), ADR 0003 (en + th).

Intent questions Q1–Q4 (delete, `Answer.formId`, slug, publish UI) were proposed by the worker and
confirmed by the owner (1A 2A 3A 4A, 2026-12-07). The two intent proposals
(Publish disabled when there is nothing to publish; owner signed in right after sign-up) were
accepted. All six, plus the two delete rules settled by `/clarify` (R15, R11), are listed under
`## Clarifications`. The remaining worker decisions are confirmed at plan approval.

Terms: _owner_ = the single admin account of an instance (ADR 0010). _Workspace_ = the one implicit
workspace created with the owner. _Draft_ = a form's editable Form Schema. _Version_ = an immutable,
numbered copy of the draft made by Publish. _Form page_ = the admin page for one form.
_Unpublished changes_ = the parsed draft differs from the parsed latest version.

## How does the form schema change?

**No change to the Form Schema format.** `schemaVersion: 1`, `parseFormSchema`,
`checkVersionHistory`, `generateId` and the issue catalogue are used exactly as 001 left them. This
item is the first to **store** Form Schemas:

- A new form's draft is a Form Schema v1 holding the given title, a `meta.language` of `en` or `th`
  (the admin's UI locale), and no fields.
- A version stores the **parsed** draft at publish time. Parsing writes every config default in, so
  a later change of a default never changes what a published version means (ADR 0012 decision 1).
  The draft itself is stored as written and never rewritten.
- Rename writes only `meta.title` of the draft.

New stored records around the schema follow brief §6: a workspace; a form with its workspace, slug
and draft; and versions with their form, version number, schema and publish time. Forms also get
created and updated times for the list. Brief §6 implies the workspace through `workspaceId` but
does not list it (Flag 3).

Impact on later items: 004 edits the draft and calls Publish. 005 adds `Response` and `Answer`,
joins an `Answer` to its form through `Response` → version (no denormalised `formId`, Q2), and
serves the share link by slug. 008 reads versions for the merged column set (ADR 0009). None of this
is built here.

## User stories

### US1 — Become the owner and sign in (P1)

- **Who:** the admin who installs SongNoi.
- **Want:** to create the one owner account on a fresh instance, and then sign in and out.
- **So that:** exactly one person owns the instance and its forms. A visitor or a respondent can
  never make themselves an admin, not even by racing the owner (brief §2 rule 4, ADR 0010).
- **Independent test:** on an empty database, sign up and land on the empty form list, already
  signed in. Sign out, then sign in again. A second sign-up is refused. Concurrent first sign-ups
  leave one owner and one workspace.

### US2 — Manage forms (P1)

- **Who:** the owner.
- **Want:** to list, create, rename and delete forms in Thai or English.
- **So that:** the Builder (004), the respond flow (005) and analytics (008) have a stored form to
  work on, and the owner can tidy up forms they no longer need.
- **Independent test:** signed in with the `th` UI, create a form. It appears in the list as a Thai
  draft with no versions. Rename it, then delete it after the confirm dialog. Deleting a form that
  has a seeded version also needs the typed title.

### US3 — Publish an immutable version (P2)

- **Who:** the owner.
- **Want:** to publish a form's draft as a new numbered version and see the version history.
- **So that:** answers in 005 always point at a version that can never change (brief §6, ADR 0009).
  P2 because Publish is only useful in practice once 004 lets the owner add questions.
- **Independent test:** seed a draft with one question and publish it (v1). Publish is then
  disabled. Rename the form and publish again (v2). Publishing a draft with no questions is refused,
  and so is a draft that changes a question's type. An SQL `UPDATE` on a version is rejected.

## Requirements

Each requirement lists the stories it serves.

**Owner onboarding**

- **R1 — Owner sign-up** (US1). While no admin exists, the admin sign-up page asks for a name, an
  email and a password, and creates the owner. The name must not be blank, the email must be valid,
  and the password must be 8 to 128 characters long, counted in UTF-16 code units as the auth
  library counts them (unlike titles, which count graphemes). No email verification (ADR 0010). The owner is
  signed in right after sign-up and lands on the form list.
- **R2 — Atomic bootstrap** (US1). Creating the owner, their credentials and the workspace succeeds
  or fails as one unit. The database itself ensures that at most one admin and at most one workspace
  exist, so it does not rely on an application count. When sign-ups race on a fresh instance,
  exactly one succeeds. Every other attempt gets the "sign-up closed" answer (R3) and leaves no row
  behind: no user, credentials, session or workspace. The guard stays inside the admin auth world
  and replaces the current count-based check. Phase 3 can lift the one-admin limit without rewriting
  data.
- **R3 — Sign-up closed** (US1). Once an owner exists, the sign-up page is not offered: visiting it
  leads to sign-in. The server refuses any admin sign-up request with a forbidden answer and writes
  nothing. This includes a request sent straight to the admin auth endpoint. The answer is forbidden
  (HTTP 403) whatever the request body holds: a valid, invalid or empty body gets the same 403, never
  a validation error. The refusal text does
  not mention invitations, because MVP has none (Flag 1). Respondent sign-up is not affected.
- **R4 — Existing instances** (US1). On upgrade, if exactly one admin already exists, that admin
  becomes the owner and gets the workspace. If none exists, nothing happens. If more than one
  exists (possible under the old check), the upgrade stops with a clear message and changes nothing,
  and no admin is deleted.
- **R5 — Sign-in, sign-out and the admin area** (US1). The owner signs in with email and password
  and lands on the form list. A wrong email and a wrong password give the same message. Repeated
  failed attempts are rate-limited. Sign-out ends the admin session. Every admin page and action
  needs an admin session. Without one, a page sends the visitor to sign-in, or to sign-up while no
  admin exists, and an action is refused.

**Forms**

- **R6 — Create** (US2). The owner creates a form by giving a title. After trimming, the title must
  not be blank and must be at most 200 characters, counted as graphemes. The stored title is the
  input trimmed and then Unicode NFC-normalised; the length check counts that stored title. The new
  form belongs to
  the workspace. It gets a draft as described in the schema section, with `meta.language` set to the
  current admin UI locale, plus a slug (R7) and no versions. The owner then lands on the new form's
  page. That page shows the title, status, question count, Publish, the version list, Rename and
  Delete.
- **R7 — Slug** (US2). Each form gets a random 12-character URL-safe slug from `generateId` when it
  is created. The slug is unique on the instance, and the database enforces this. A collision is
  retried and never surfaces to the owner. The slug never changes in MVP: no page or action edits
  it. No public page uses it in this item (005 does).
- **R8 — Reading stored schemas** (US2, US3). Every draft and version the app reads goes through
  `parseFormSchema` with the built-in field registry. Raw stored JSON is never used or shown. If a
  stored schema does not parse (for example, a field type that is no longer installed), the form
  still appears in the list and on its page, marked "cannot be read" with a placeholder title.
  Rename and Publish are refused for that form. Delete still works, with the name rule of R11.
- **R9 — Form list** (US2). The list shows every form in the workspace with its draft title, its
  status and its updated time. Status is one of: "draft only" (never published), "published vN"
  (no unpublished changes), or "published vN, unpublished changes". When the draft cannot be read
  (R8), status is "draft cannot be read" (`th`: "อ่านฉบับร่างไม่ได้") if never published, or
  "published vN, draft cannot be read" (`th`: "เผยแพร่ vN แล้ว, อ่านฉบับร่างไม่ได้"), where N is the
  latest version number. A readable draft is compared with the latest version's stored data as
  usual, even when an earlier version cannot be read. The updated time is the latest
  change to the draft or the latest publish. The most recently updated form comes first. With no
  forms, the list shows an empty state with a create action. There is no pagination in MVP (Flag 6).
- **R10 — Rename** (US2). Rename changes only the draft's `meta.title`, with the same title rules as
  R6, and stores the trimmed, NFC-normalised title. Versions keep their titles until the next publish. Renaming a published form to a new title
  makes its status "unpublished changes". Renaming it back to the published title clears that
  status.
- **R11 — Delete** (US2). Delete asks for confirmation in a dialog that names the form. If the form
  has at least one version, Delete stays disabled until the owner types the name the dialog shows.
  That name is the draft title; if the draft cannot be read (R8), it is the latest readable
  version's title; only if no version can be read either, it is the placeholder title. The typed
  text, after the same trim and NFC normalisation as R6, must equal that shown name exactly. The
  server works out the
  same name and checks the typed text again. Delete removes the form and all of its versions for good. There is
  no trash and no undo (Q1).

**Publish**

- **R12 — Publish checks** (US3). Publish reads the draft (R8) and refuses it, with a clear message,
  if it has no questions. It then runs `checkVersionHistory` against every earlier version of the
  form. If any check fails, nothing is written. The owner sees each problem in the UI language,
  naming the affected question by its label. If any earlier version cannot be read, Publish is
  disabled with the visible reason "An earlier version cannot be read" (`th`:
  "อ่านเวอร์ชันก่อนหน้าไม่ได้"), and the server refuses it too; nothing is written.
- **R13 — Publish creates the next version** (US3). A successful publish creates version n + 1 (the
  first publish creates version 1). It records the parsed draft and the publish time. The draft is
  left unchanged. Version numbers are unique per form and have no gaps. Two publishes running at the
  same time never create the same number. One of them is refused with a "try again" message, or
  finds nothing left to publish (R14).
- **R14 — Nothing to publish** (US3). When a published form has no unpublished changes, Publish is
  disabled and the page says why. The server also refuses such a publish, so no duplicate version
  is ever created.
- **R15 — Published versions are immutable** (US3). The database rejects any update to a stored
  version, to any of its columns, even an update issued directly in SQL that bypasses the app. The
  app offers no way to change or remove one version. The database also rejects deleting a single
  version while its form still exists, even a delete issued directly in SQL. Versions disappear only
  when the whole form is deleted (R11).
- **R16 — Version list** (US3). The form page lists the form's versions, newest first. Each entry
  shows its number, its publish time and the title that version was published with; a version that
  cannot be read shows the placeholder title. A form that was
  never published shows "not published yet". The list is read-only: there is no restore, rollback or
  content view in this item.

**Cross-cutting**

- **R17 — Server-side admin boundary** (US1, US2, US3). Every change made in this item (create,
  rename, delete, publish, sign-out) is a server action declared admin-only, as constitution 10
  requires. The only new HTTP endpoints are the existing admin auth paths. Each action checks its
  input on the server. An unknown or deleted form gives a "form not found" answer that reveals
  nothing else.
- **R18 — English and Thai** (US1, US2, US3). Every new admin text exists in `en` and `th` with
  identical keys. This covers sign-up, sign-in, the list, dialogs, statuses, publish refusals and
  every issue code Publish can report. Times are shown in the viewer's time zone (ADR 0012) and
  formatted for the UI locale. The `th` locale shows Buddhist Era years. Thai titles wrap without
  splitting grapheme clusters.
- **R19 — Accessible UI** (US1, US2, US3). The new pages and dialogs meet WCAG 2.1 AA. Inputs are
  labelled. Field errors are announced and tied to their input. A dialog moves focus in and returns
  it on close. Every flow works by keyboard alone. Each UI change is checked against Nielsen's 10
  heuristics (constitution 15).

## Edge cases

### Empty

- No admin yet: every admin page leads to sign-up (R5).
- No forms: empty state with a create action (R9).
- Never published: status "draft only", version list "not published yet", and Delete needs only the
  confirm dialog (R9, R11, R16).
- Draft with no questions: Publish is refused with a clear message (R12). The form page shows
  "0 questions".
- A blank or whitespace-only title is refused on create and on rename (R6, R10).

### Failure

- Racing first sign-ups: one wins. The others get "sign-up closed" and leave no row behind (R2).
- Publish refused by `checkVersionHistory` (a type, kind or config change): nothing is written and
  each problem is listed (R12).
- Concurrent publishes of one draft: exactly one new version (R13).
- The database fails during sign-up, create or publish: nothing is half-written, and the owner sees
  a generic error (R2, R13).
- A stored schema that does not parse is marked "cannot be read". The app does not crash (R8).
- Deleting a published form whose draft cannot be read: the dialog shows, and the owner types, the
  latest readable version's title; if no version can be read either, the placeholder title (R8,
  R11).
- A form deleted in another tab, then renamed or published: "form not found" (R17).
- Slug collision: retried, never a duplicate (R7).
- Upgrade with more than one existing admin: stops with a message and changes nothing (R4).

### Permission (two worlds)

- No admin session: pages redirect and actions are refused (R5, R17).
- A respondent session never passes the admin guard. Separate secrets and cookies already prove
  this, and it stays true (ADR 0002).
- The same email may exist as a respondent and as the owner. Neither blocks the other, and
  respondent accounts never count as admins (R2, R3).
- A second admin sign-up sent straight to the admin auth endpoint gets a forbidden answer (R3).
- Drafts, versions and slugs are visible only in the admin world. No public page serves a form in
  this item (R7). The respondent world sees nothing new.

### i18n (en/th)

- A form created with the `th` UI gets `meta.language` `th`, and one created with the `en` UI gets
  `en`. Switching the UI locale later does not change existing forms (R6).
- A Thai title passes the typed-title check when it is typed as stored. Trimming and NFC remove
  surrounding spaces and differences in mark encoding (R11).
- Publish refusals name the question by its label, in the form's own language, inside a message in
  the UI language (R12, R18).
- Times use Buddhist Era years in `th` and the viewer's time zone (R18).
- The "sign-up closed" and rate-limit answers are shown in the UI language (R3, R5, R18).

### Limits

- Title: 200 graphemes. A Thai base letter with its vowel and tone marks counts as one, so 200 is
  accepted and 201 is refused (R6, R10). The Form Schema has no title maximum (Flag 7).
- Password: 8 to 128 UTF-16 code units, not graphemes (R1).
- Slug: 12 characters, 72 random bits (R7).
- Form list and version list: not paginated in MVP (Flag 6).
- One admin and one workspace per instance in MVP (R2).

## Roadmap phase

**MVP.** Brief §10 MVP item 3 ("Publish → link → collect answers, tied to FormVersion") needs a
stored form and an immutable version, and ADR 0006 schedules 003 in milestone M2. Roles,
invitations and multiple workspaces stay in Phase 3.

## Acceptance criteria

- [ ] **AC1** _Exit check_, integration test on real Postgres. Concurrent first sign-ups, issued
      together (at least 2, and a run with 10), produce exactly one success, one admin, one set of
      credentials and one workspace. Every other attempt gets the forbidden "sign-up closed" answer,
      with no orphan rows. (R2)
- [ ] **AC2** _Exit check_, integration test. With an owner present, a sign-up sent straight to the
      admin auth endpoint gets a forbidden (403) answer, with a valid body and with an invalid one
      alike, and the admin, credential, session and workspace
      counts stay the same. The refusal text does not mention invitations. Respondent sign-up still
      succeeds. (R3)
- [ ] **AC3** _Exit check_, integration test. After a publish, a raw SQL `UPDATE` on the version row
      is rejected by the database for each column (id, schema, version number, publish time, form). The
      row is unchanged. The test bypasses all app code. (R15)
- [ ] **AC4** E2E test on a fresh instance: sign-up lands signed in on the empty form list. A blank
      name, an invalid email and a 7-character password are each refused with a message. Afterwards,
      visiting the sign-up page leads to sign-in. (R1, R3, R9)
- [ ] **AC5** Integration test of the upgrade with 0, 1 and 2 existing admins: no change; owner plus
      workspace; stop with a message and no change. (R4)
- [ ] **AC6** Integration test: a wrong password and an unknown email give the same message.
      Repeated failures are rate-limited, tested with the limiter on. After sign-out, an admin page
      redirects to sign-in. (R5)
- [ ] **AC7** Integration test: each new action called with no session, or with only a respondent
      session, is refused and writes nothing. The route allow-list test passes unchanged. Lint
      passes. An unknown form ID gets "form not found". (R5, R17)
- [ ] **AC8** Create in the `th` UI: the stored draft parses, with `meta.language` `th`, no fields,
      the workspace, and no versions. A Thai title given with surrounding spaces and decomposed
      (NFD) marks is stored trimmed and in NFC. The slug matches 12 URL-safe characters.
      Blank titles and titles of 201 graphemes are refused, and 200 Thai graphemes are accepted.
      (R6, R7)
- [ ] **AC9** The database rejects a second form with an existing slug. Rename and publish leave the
      slug unchanged. (R7)
- [ ] **AC10** A seeded form whose draft does not parse (an unknown field type) is listed as "cannot
      be read" with no raw JSON shown; its list status is "draft cannot be read", or "published vN,
      draft cannot be read" when it has versions, in `en` and `th`. Its rename and publish are refused, and its delete succeeds.
      With a readable seeded version, delete needs that version's title typed; with no readable
      version, it needs the placeholder title. (R8, R11)
- [ ] **AC11** List with seeded forms: one never published, one at v2 with no changes, one at v1
      with a renamed draft. They show "draft only", "published v2" and "published v1, unpublished
      changes", ordered by updated time. The empty state shows with no forms. (R9)
- [ ] **AC12** Rename changes only the draft title, stored trimmed and in NFC, and version titles are
      unchanged. A published form becomes "unpublished changes", and renaming it back clears the
      status, including when the new input differs from the published title only by surrounding
      spaces or mark encoding. (R10)
- [ ] **AC13** Delete: a never-published form is removed after the confirm dialog. For a published
      form, the server refuses a missing or wrong typed title. It accepts typed text that equals the
      shown name after trim and NFC, including a Thai title typed with surrounding spaces and
      decomposed (NFD) marks, and then removes the form and every version. (R11)
- [ ] **AC14** Publish refusals: a draft with no questions is refused. A draft that changes a v1
      question's type is refused with `field_type_changed`, shown in `en` and `th` with the question
      label. No version is written in either case. A readable draft whose form has an unreadable
      earlier version shows its normal list status and the placeholder title for that version in
      the version list; Publish is disabled with "An earlier version cannot be read" (`en` and
      `th`), and a forced publish is refused by the server. (R9, R12, R16, R18)
- [ ] **AC15** Publish creates v1, then v2 after a change. Each has a publish time, its schema
      equals the parsed draft, and the draft is unchanged. Two concurrent publishes of one changed
      draft create exactly one new version. (R13)
- [ ] **AC16** With no unpublished changes, Publish is disabled with a reason. A forced publish is
      refused by the server, and no version is created. (R14)
- [ ] **AC17** Integration test on real Postgres. A raw SQL `DELETE` of one version row, while its
      form exists, is rejected by the database and the row is unchanged; the test bypasses all app
      code. The app offers no action that removes a single version. Deleting the form removes it and
      all of its versions. (R11, R15)
- [ ] **AC18** The version list shows versions newest first, with number, publish time in the
      viewer's zone and title. A never-published form shows "not published yet". (R16, R18)
- [ ] **AC19** The message parity test passes with the new keys. A test checks that every issue code
      Publish can report has an `en` and a `th` text. The main flow runs in `th`, and a date shows a
      Buddhist Era year. (R18)
- [ ] **AC20** An axe check passes in `en` and `th` on the sign-up page, sign-in page, form list,
      form page and delete dialog. Create, rename, delete and publish each work by keyboard alone,
      and dialog focus returns to its trigger. (R19)

## Flags

1. **ADR 0002 is superseded in part.** Its count-based hook, its "known gap" note and "inviting
   further admins is a later work item" no longer hold (R2, R3; ADR 0010 already decides this). The
   plan amends ADR 0002 through its change log. The current refusal text tells people to "ask an
   existing admin to invite you". MVP has no invitations, so the text changes and moves into
   `en`/`th`.
2. **Brief §7 roles.** Owner, Editor and Viewer are Phase 3. MVP has one owner (ADR 0010). This is
   consistent with the brief, not a conflict.
3. **Brief §6 does not list `Workspace`, or created and updated times.** `workspaceId` implies
   the workspace, and the timestamps serve the list. No brief change is needed, but the owner may
   want brief §6 to show `Workspace` (proposal only; Claude does not edit the brief).
4. **ADR 0009 open point closed.** `Answer` gets no denormalised `formId`. 005 and 008 join through
   `Response` → version (Q2). The plan records this in the ADR 0009 change log. No brief change.
5. **Real delete versus response integrity (constitution 8).** Deleting a form removes its versions,
   and from 005 on it would also remove their responses. Constitution 8 is read as "a version never
   changes while it exists", not "it can never be removed with its form". 005 must decide whether a
   form with responses can still be deleted or needs more protection. The typed-title check is the
   only guard until then.
6. **No pagination** for the form list or the version list. This fits a single-owner MVP. Revisit
   if lists grow large.
7. **The 200-grapheme title limit is enforced by the app only.** The Form Schema has no title
   maximum. 004 must apply the same limit when it edits `meta.title`. A schema-level limit would be
   a Form Schema change and its own item.
8. **No password recovery until 009.** ADR 0010 delivers it as a CLI or Compose command. A locked-out
   owner has no way back in before then.
9. **Worker additions not in intent:** rate-limited admin sign-in (R5), the same message for a wrong
   email and a wrong password (R5), the upgrade rule (R4), the title limit (R6) and the question
   count on the form page (R6). Each is small and testable. The owner may drop any of them.
10. **BI creep:** none.

## Clarifications

### Session 2026-12-07

Intent Q1–Q4 were confirmed by the owner (1A 2A 3A 4A). The other answers are worker-decided; the
owner confirms them at plan approval.

- Q: Intent Q1 — how is a form deleted? → A: Real delete after a confirm dialog; a form that was ever
  published also needs its title typed. No trash, no undo. (R11, AC13, Flag 5)
- Q: Intent Q2 — does `Answer` get a denormalised `formId`? → A: No. 005 and 008 join through
  `Response` → version. No brief change. (Schema section, Flag 4)
- Q: Intent Q3 — what slug does a form get? → A: A random 12-character URL-safe slug, set at
  creation and immutable in MVP. Custom slugs wait. (R7, AC9)
- Q: Intent Q4 — does the Publish UI ship before the Builder? → A: Yes, the Publish button and the
  version list ship now. A form with no questions is refused; tests seed questions until 004. (R12,
  R16, AC14, AC18)
- Q: Intent proposal — what happens on Publish with no unpublished changes? → A: Accepted: Publish
  is disabled with a reason and the server refuses it. (R14, AC16)
- Q: Intent proposal — is the owner signed in right after sign-up? → A: Accepted: yes, with no email
  verification. (R1, AC4)
- Q: Should the database also refuse deleting a single version while its form still exists? → A:
  Yes. The database rejects it, even in direct SQL; versions disappear only when the whole form is
  deleted. (R15, AC17)
- Q: What does the owner type to delete a published form whose draft cannot be read? → A: The name
  the delete dialog shows: the draft title normally; the latest readable version's title if the
  draft cannot be read; the placeholder title only if no version can be read. The server checks the
  same name. (R8, R11, AC10, Edge cases)

The answers below resolve `/analyze` findings. They are worker-decided under the owner's
2026-12-07 instruction to resolve analyze findings.

- Q: F2 — what title is stored, and what does the delete check compare? → A: Create and rename
  store the input trimmed and then NFC-normalised; the grapheme limit counts that stored title. The
  delete check applies the same trim and NFC to the typed text and compares it exactly with the name
  the dialog shows. (R6, R10, R11, AC8, AC12, AC13)
- Q: F3 — what list status does a form show when its draft cannot be read? → A: "draft cannot be
  read" (`th` "อ่านฉบับร่างไม่ได้") if never published; "published vN, draft cannot be read" (`th`
  "เผยแพร่ vN แล้ว, อ่านฉบับร่างไม่ได้") otherwise, N being the latest version number. (R9, AC10)
- Q: F15 — which version columns must the immutability test cover? → A: All of them, `id`
  included: id, schema, version number, publish time, form. (R15, AC3)
- Q: F1 — once an owner exists, does an invalid sign-up body get a validation error or 403? → A:
  Always 403 forbidden, whatever the body holds, and nothing is written. (R3, AC2)
- Q: N1 — a readable draft whose form has an unreadable earlier version? → A: List status is
  computed as usual (draft vs the latest version's stored data); the version list shows the
  placeholder title for that version; Publish is disabled with "An earlier version cannot be read"
  (`th` "อ่านเวอร์ชันก่อนหน้าไม่ได้") and the server refuses it. (R9, R12, R16, AC14)
- Q: N9 — how are password length limits counted? → A: In UTF-16 code units, as the auth library
  does, unlike titles (graphemes). (R1, Limits)
- Q: R9 — what does "the latest version's stored data" mean? → A: The raw stored JSON of the
  latest version, compared with the readable draft by recursive JSON equality. Whether the latest
  version itself can be read does not matter for the list status (worker-decided). (R9, AC11)
