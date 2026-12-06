# 002 — Renderer: spec

Input: [intent.md](intent.md). Roadmap item 002 of ADR 0006 (milestone M1), depends on 001 (done).
Binding shape: ADR 0007. Owner decisions 1–4 of intent.md were confirmed or changed on 2026-12-06
(see `## Clarifications`). The /clarify answers and the small decisions Claude drafted were
confirmed by the owner on 2026-12-06 and are marked as owner decisions.

Terms: _binding_ = one `defineFieldUI(fieldDefinition, { Render, Settings, Chart? })` result;
_UI registry_ = `createFieldUIRegistry([...bindings])`; _host_ = the app that mounts
`<FormRenderer>` or a `Settings` panel (the web app in 004/005, or a third-party site, brief §8);
_form language_ = the parsed schema's `meta.language`; _locale_ = the `locale` prop (`en` | `th`)
that picks the renderer's own texts.

## How does the form schema change?

**No change.** The stored Form Schema format, the answer shapes, the issue catalogue and
`@songnoi/schema` stay exactly as 001 left them. The renderer only reads a schema that
`parseFormSchema` has already parsed. It builds answers that `validateResponse` checks, and its
`Settings` panels emit configs that the core's own config schemas accept. Nothing in this item
writes a new property, code or shape. If a contract bug turns up in `@songnoi/schema`, it becomes
its own bug item with a failing test first (ADR 0006).

Impact on later items: 004 mounts `Settings` and uses `<FormRenderer>` as its live preview. 005
wires `onSubmit` to a Server Action that re-validates and derives `locale` with
`resolveRespondentLocale(meta.language)`. 006 supplies the real `upload` function. 008 adds the
optional `Chart` part. None of this is built here.

## User stories

### US1 — Bind a field UI through the public API (P1)

- **Who:** a developer or plugin author (respondents and admins benefit indirectly).
- **Want:** to bind React parts to a field core with `defineFieldUI` and register them with
  `createFieldUIRegistry`, using exactly the calls the built-ins use.
- **So that:** built-ins have no privileges on the React side either (brief §2). A binding that
  drifts from its core fails to compile instead of failing at run time.
- **Independent test:** a fixture third-party field is defined with `defineField` and
  `defineFieldUI` in a test, registered next to the built-ins, then rendered, validated and
  submitted through `<FormRenderer>`. A mismatched binding fails the type tests.

### US2 — Fill in and submit a form (P1)

- **Who:** a respondent.
- **Want:** to see the form's title, description and questions in order, get clear errors at the
  right time, and submit once everything is valid.
- **So that:** the answers the host receives are already normalised, and no invalid answer set
  leaves the browser.
- **Independent test:** a schema with one `text` field and the fixture field. Submitting it empty,
  then invalid, then valid shows the error timing, the error summary and exactly one `onSubmit`
  call with the normalised answers.

### US3 — Answer every built-in field (P2)

- **Who:** a respondent on a phone or a desktop.
- **Want:** an input that fits each of the 9 built-in types, including Thai digits in numbers,
  Buddhist Era years in Thai forms, "Other" free text and file uploads.
- **So that:** the respondent can answer the way they naturally write, and the answer still
  matches what the server will accept.
- **Independent test:** component tests per field family (text, number and rating, option fields,
  date, file). Each one fills the field and checks the normalised answer or the error shown.

### US4 — Configure each built-in field (P2)

- **Who:** an admin, through the Builder (004). Developers mount the panels in this item.
- **Want:** a `Settings` panel per built-in type that edits only that type's config.
- **So that:** the Builder never produces a config the core refuses, and option IDs stay stable
  while the admin edits.
- **Independent test:** each `Settings` panel is rendered with a parsed default config. Its
  controls are changed, and every emitted config is checked to equal its own parse by the core's
  config schema.

### US5 — Use the form in Thai or English, by keyboard or screen reader (P2)

- **Who:** respondents (and admins for `Settings`) who read Thai or English, use only a keyboard,
  or use a screen reader.
- **Want:** every text in their language, Thai that renders correctly, and controls that are
  labelled, announced and operable without a pointer.
- **So that:** the form meets WCAG 2.1 AA (constitution 13, 15).
- **Independent test:** the axe check and a keyboard-only fill-and-submit run on the dev page in
  `en` and `th`, plus the message parity test.

### US6 — See every field on one dev page (P3)

- **Who:** developers and reviewers.
- **Want:** a dev-only page in the web app that shows every built-in field and its `Settings`
  panel in `en` and `th`.
- **So that:** the ADR 0006 exit check runs against the real app, and it never ships to production.
- **Independent test:** the page renders in development. The production build answers 404 on
  that route.

## Requirements

Each requirement lists the stories it serves.

**Binding and registry**

- **R1 — Typed binding** (US1). `defineFieldUI(fieldDefinition, { Render, Settings, Chart? })`
  returns a binding whose part props are typed from the core's inferred config and answer types:
  - `Render` receives the parsed config, the current value, a change callback, a blur callback,
    the locale, the form `language` (the date era depends on it), `t` (the translator for
    renderer texts), whether the field is required, whether the field is in error,
    what it needs to tie its inputs to the label, help and error text, the `fieldId`, and the
    host's `upload` function (file only; may be absent).
  - `Settings` receives the current draft config (shaped like the config but possibly invalid),
    the config issues to show, a change callback that takes an unparsed candidate of the same
    shape, the locale and `t`. It does not parse. When the host passes a different `config` to
    `<FieldSettings>` (another field, an external reset), the draft and shown issues reset to it.
  - `<FieldSettings>` is the public mount point for `Settings`: it parses each candidate with the
    core's config schema, maps issues (R6) back to `Settings`, and emits only parse output (R14).
    Hosts such as 004 mount `<FieldSettings>`, never `binding.Settings` directly.
  - `Chart` is optional and has no built-in implementation in this item (008).

  A binding whose parts expect a different config or answer type than its core fails
  type-checking.

- **R2 — Public UI registry** (US1). `createFieldUIRegistry([...bindings])` is the only way to
  register bindings. The built-ins are exported as ordinary bindings and passed in exactly like
  a plugin, and the built-in parts use only the package's public API. Validation in
  `<FormRenderer>` uses the field definitions the bindings were made from, so no second registry
  can drift from the UI. A repeated `type` is a developer error at registration. The error
  carries the type and no display text.
- **R3 — Field type without a binding** (US1, US2). When a schema field's type has no binding in
  the UI registry, `<FormRenderer>` never fails as a whole:
  - the other fields render and work;
  - that field shows a visible "unsupported field" notice in place, with the field's label;
  - a developer warning names the type in development builds only. A `Render` that throws gets
    the same development-only warning, naming the field type;
  - the field cannot be answered, and because `validateResponse` reports the missing type, the
    form cannot be submitted. The error summary links to the notice.

  A bound `Render` that throws is handled the same way, for that field only; submit stays
  blocked. In both cases the notice, and the error summary link to it, show the renderer's
  "unsupported field" text, not the generic issue text. **(Owner decision, 2026-12-06)**

**Form rendering and validation**

- **R4 — Form structure as plain text** (US2). `<FormRenderer>` renders a parsed Form Schema:
  - `meta.title`, then `meta.description` if present, keeping its line breaks;
  - every field in schema order. For every field, built-in or plugin, `<FormRenderer>` (not
    `Render`) shows the label, the optional help, and a required marker that is conveyed in text,
    not by colour alone;
  - a submit control whose text comes from the renderer's messages.

  Title, description, labels, help, option labels and `otherLabel` are rendered as text, never
  as markup. A string holding HTML shows literally and creates no element.

- **R5 — Client validation with the core** (US2, US3). The answer set is built only from the
  schema's fields. A field the respondent left empty is omitted, so the renderer never sends `""`
  for `number`, `rating` or `date`. The set is checked with `validateResponse` for the
  whole form on submit, and for one field when R7 says that field's errors are shown. Each issue
  is shown at the field its path names. Issues for the set as a whole appear in the error
  summary. Client validation is only a convenience: the server re-validates (005).
- **R6 — Every issue code has a message** (US2, US4, US5). Every code in the 001 catalogue maps
  to an `en` and a `th` message, with its params (`min`, `max`, `optionId`, …) filled in using
  ASCII digits. Answer codes (`required`, `too_long`, `other_text_required`, `invalid_date`, …)
  are phrased for respondents, and config codes for admins in `Settings`. Codes that should never
  reach a form at run time (registry, version-history and definition codes) still get a generic
  message, so no code ever shows raw.
- **R7 — Error timing and summary** (US2, US5). Owner decision 4 (2026-12-06):
  - a field's errors appear when it loses focus after the respondent changed it, and on submit.
    After that they update while the respondent types. Tabbing past an untouched field shows
    nothing (Owner decision, 2026-12-06);
  - a failed submit moves focus to an error summary at the top of the form. The summary has a
    heading with the error count and one link per invalid field, in field order, reading
    "label: message". Activating a link moves focus to that field's first input;
  - the summary shows the errors of the last submit attempt and disappears after a successful
    submit.
- **R8 — Submit contract** (US2). `onSubmit(answers)` is called exactly once per valid submit,
  with the normalised answer set that `validateResponse` returned (trimmed text, date-times as UTC
  instants, unanswered fields left out). It is never called while any issue remains. If
  `onSubmit` returns a promise, the form shows a busy state and ignores further submits until the
  promise settles. The renderer makes no network request of its own. Only the host's `onSubmit`
  and `upload` may call out.

**Field parts** (per-field behaviour in the tables below)

- **R9 — Text family** (US3). `text` is a single-line entry and `textarea` a multi-line entry
  that keeps line breaks. When `maxLength` is set, a character counter shows "count / max". The
  count uses `countGraphemes` on the trimmed text, so it matches the server. The counter is tied
  to the input, and crossing the limit is announced. Input is never cut at the limit. Going over
  shows `too_long` per R7, so a grapheme cluster is never split.
- **R10 — Number and rating** (US3).
  - `number` accepts, after trimming, an optional leading `-` or `+`, ASCII or Thai digits
    (`๐`–`๙`), comma grouping in groups of three in the integer part, and one `.` decimal point.
    It converts such input to a JSON number before validating. Any other input (an exponent,
    letters, misplaced commas, a non-finite result) shows `invalid` and is never sent as a string.
    Empty input is unanswered.
  - `rating` shows `max` choices drawn with the configured icon (`star` | `heart`). Arrow keys move
    the choice. Each choice has a text name ("3 of 5" in the locale). An optional rating can be
    cleared. The value is the chosen integer.
- **R11 — Option fields and "Other"** (US3). `choice` shows every option for a single choice,
  `dropdown` is a compact single-choice list with an empty "no selection" entry, and `checkbox`
  allows several. Options appear in config order. With `allowOther`, an extra option labelled
  `otherLabel` comes last:
  - selecting it reveals a text entry labelled `otherLabel`;
  - submitting it blank shows `other_text_required`;
  - deselecting it removes the text from the answer.

  The answer is `{ optionIds, other? }` as 001 defines it. For `checkbox` with `minSelections` or
  `maxSelections`, a hint states the limits. Selections beyond them are not blocked: they show
  `too_few` or `too_many` per R7.

- **R12 — Date with Buddhist Era in Thai forms** (US3, US5). Owner decision 3B (2026-12-06):
  - `date` uses a custom date entry (day, month, year) with a visible format hint. When the form
    language's primary subtag is `th` (`th`, `th-TH`, …), the entry shows and accepts Buddhist
    Era years and the hint says so. Every other form language uses Gregorian years. The stored
    value is always Gregorian (BE year − 543), `YYYY-MM-DD`, ASCII digits. ASCII and Thai digits
    are both accepted.
  - An impossible date (31/02), or a year outside Gregorian 0001–9999 after conversion, shows
    `invalid_date`.
  - In a Thai form, a year below 2400 BE (for example a Gregorian `2026`) is refused with a
    renderer message that tells the respondent to enter the year in BE (example 2569). It is
    shown per R7 and at the field like any other error, nothing is stored or converted, and
    submit stays blocked. This is a client-only input error with its own renderer text key (R15
    parity applies), not a schema issue code. Cost: dates before 1857 CE cannot be entered in
    Thai forms. **(Owner decision, 2026-12-06)**
  - With `includeTime`, the same date entry plus a 24-hour time entry is turned into a date-time
    carrying the viewer's UTC offset for that local date and time, before validation (the schema
    requires `Z` or `±HH:MM`). The core then normalises it to a UTC instant.
  - The entry has a programmatic label and format hint, works fully by keyboard, and announces its
    errors (R17). Calendar pop-ups are not required in MVP.
- **R13 — File** (US3). Owner decision 1 (2026-12-06):
  - `file` uses an `upload` function that the host passes to `<FormRenderer>`. The function gets
    the picked file and the `fieldId` and resolves to a file ID, or rejects.
  - The field shows a picker (several files at once when `maxFiles` > 1) and the chosen files by
    name, each with a remove action. It shows an uploading state while busy and an error when an
    upload fails; the respondent picks the file again to retry.
  - The answer is the returned IDs in pick order. Removing a file only drops its ID; the renderer
    makes no delete call.
  - Picks beyond `maxFiles`, over `maxSize`, or outside `allowedTypes` (with `type/*` matching)
    are refused before upload, with a message. These checks are a convenience: 006 enforces the
    limits on the server (ADR 0011).
  - Submit is refused while an upload is pending, with a message at the field.
  - Without `upload`, the field shows an "uploads unavailable" notice and cannot be answered.
- **R14 — Settings for the 9 built-ins** (US4). Each `Settings` panel edits only its type's config
  (table below). Label, help and required belong to 004.
  - `<FieldSettings>` emits a config only when the candidate from `Settings` parses with the
    core's config schema. What it emits is that parse output, with defaults written in.
  - While the admin's input is invalid (for example `minLength` > `maxLength`), `<FieldSettings>`
    passes the mapped config issue (R6) to `Settings`, which shows it at the control concerned,
    and emits nothing.
  - Option panels add, rename, remove and reorder options. Reordering uses keyboard-operable move
    controls; drag-and-drop is 004's job. A new option gets an ID from `generateId`. Existing
    option IDs never change.
  - The file panel takes `maxSize` in megabytes (1 MB = 1,000,000 bytes) and stores bytes
    **(Owner decision, 2026-12-06)**.

| Type       | `Render` (R9–R13)                                             | `Settings` edits (R14)                                                         |
| ---------- | ------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `text`     | single-line entry; counter if `maxLength`                     | `minLength`, `maxLength`                                                       |
| `textarea` | multi-line entry, keeps line breaks; counter if `maxLength`   | `minLength`, `maxLength`                                                       |
| `number`   | Thai digits and grouping converted to a JSON number           | `min`, `max`, `integer`                                                        |
| `rating`   | `max` icon choices, arrow keys, clearable when optional       | `max` (2–10), `icon`                                                           |
| `choice`   | all options visible, one choice, optional "Other"             | `options`, `allowOther`, `otherLabel`                                          |
| `dropdown` | compact list, one choice, optional "Other"                    | `options`, `allowOther`, `otherLabel`                                          |
| `checkbox` | several choices, limits hint, optional "Other"                | `options`, `allowOther`, `otherLabel`, `minSelections`, `maxSelections`        |
| `date`     | day/month/year entry, BE in Thai forms; time if `includeTime` | `includeTime`                                                                  |
| `file`     | picker via host `upload`, list with remove, limits checked    | `maxFiles`, `maxSize` (MB in, bytes out), `allowedTypes` (MIME list, `type/*`) |

**Language, typography, accessibility**

- **R15 — Renderer texts in en and th** (US5). Owner decision 2 (2026-12-06):
  - The package ships its own `en` and `th` texts for all of its chrome: required marker, submit,
    error summary, messages for every issue code, counter, hints, file states, the unsupported
    notice, rating choice names and `Settings` labels.
  - Both languages have identical keys and no empty text.
  - The host may override any text per locale. Keys it does not override fall back to the
    shipped text.
  - The `locale` prop (`en` | `th`, default `en`) picks the texts. Respondent hosts derive it with
    `resolveRespondentLocale(meta.language)`, which is the web app's helper (005 uses it). Third-party
    hosts pass `locale` themselves, and the renderer exports no locale-resolution helper.
    `Settings` hosts pass the admin's locale.
  - Form content is shown as written, whatever the locale.
- **R16 — Thai typography** (US5). All text the renderer shows has a line height of 1.75. No
  renderer text is truncated or ellipsised: long labels, options and file names wrap. Thai vowel
  and tone marks are never clipped: text containers set no `overflow: hidden` with a fixed height
  (checked by AC22). The renderer loads no font; it uses the host's font (the web
  app bundles Kanit, ADR 0003).
- **R17 — WCAG 2.1 AA** (US5, US3, US4). Every `<FormRenderer>` field and `Settings` control:
  - has a programmatic name: a single-control field is named by the label text exactly (no
    required marker); a group (radio / checkbox group, date fieldset) is named by the label;
    inner controls are named by their own visible text (option label; "<label> <part name>" for
    date parts; rating options by value text such as "3 of 5" in the chrome language; the
    "Other" input by `otherLabel`);
  - has its help, hint, counter and error text programmatically tied to it;
  - exposes its invalid and required states. Errors are announced when they appear (R7);
  - is fully operable by keyboard in a logical order, with a visible focus indicator;
  - meets AA contrast, and never carries meaning by colour alone.

  The plan checks the UI against Nielsen's 10 heuristics (constitution 15). In particular: status
  is visible (counter, upload state, busy submit); errors are prevented (format and limit hints);
  users can recover (error summary with links).

**Dev page, package, seams**

- **R18 — Dev-only exit page** (US6). The web app has a dev-only page that renders, through the
  package's public exports only:
  - a fixture schema holding every built-in field (configs that exercise counters, "Other",
    checkbox limits, `includeTime` and `maxFiles` > 1) as an English form with `locale` `en`, and
    as a Thai form with `locale` `th`;
  - every built-in `Settings` panel;
  - the last submitted answer set.

  It uses a fake in-memory uploader. The route does not exist in production builds (answers 404)
  **(Owner decision, 2026-12-06; intent open
  question 2)**.

- **R19 — Publishable, self-hosted package** (US1, US5). `@songnoi/renderer`:
  - is ESM-only, with React as a peer dependency;
  - depends on `@songnoi/schema` but never on the web app;
  - ships everything a host outside this repo needs to render styled forms (how styles reach
    consumers is intent open question 1, decided in the plan);
  - makes no runtime request to a third party (no CDN, remote font or telemetry, constitution 3);
  - gets a changeset with every change.

  `@songnoi/schema` is unchanged by this item.

- **R20 — Seams for later items** (US1, US2). Built only as far as stated:
  - `Chart` is optional on `defineFieldUI` (008);
  - `onSubmit` and `locale` are the 005 wiring points;
  - `upload` is the 006 wiring point;
  - `<FieldSettings>` (not `binding.Settings`) and `<FormRenderer>` are what 004 mounts. When the schema prop changes while
    mounted (live preview), the form shows the new schema. It keeps the answers of fields whose
    `fieldId` and `type` are unchanged and drops the rest, so `onSubmit` never sees an unknown
    field.

## Edge cases

### Empty

- A schema with zero fields shows the title, description and submit control. Submitting calls
  `onSubmit({})`.
- A form left fully blank with no required fields submits `{}`. With required fields, each one
  gets `required` in the summary.
- Unanswered encodings: empty text, number and date, no selection, and no file are all omitted
  from the answer set, never sent as `""` or `[]`.
- No `meta.description` or `help`: nothing is rendered in their place, and no empty element is
  tied to the input.
- `checkbox` with `minSelections: 2` and nothing selected while optional: valid. The limits hint
  still shows.

### Failure

- Field type missing from the UI registry: R3. The form never fails as a whole.
- A plugin `Render` that throws: only that field shows the unsupported-field notice. The rest of
  the form keeps working, and submit stays blocked (R3 applies).
- `upload` rejects, or resolves with an empty ID: an upload error at the field, and no ID is
  added.
- `onSubmit` rejects: the busy state ends and the form stays filled. The host shows its own error
  (005).
- Issues for the set as a whole (`unknown_field`, `invalid`) can only come from a host or plugin
  bug. They show in the summary with their generic message.
- Number input `1,2`, `1e3`, `12abc`, `--1`, or a value that converts to ±Infinity: `invalid`.
  `1.5` with `integer`: `not_integer`.
- Date `31/02/2569` in a Thai form: `invalid_date`. A local time that does not exist in the
  viewer's zone (a daylight-saving gap) is resolved the way the platform resolves it, with no
  error.

### Permission (two worlds)

- The renderer has no auth or route surface (except the dev page), so the two-world rule
  (brief §2) is not exercised. `Settings` is admin UI: the host (004) must mount it only in the
  admin world. Nothing in `Settings` is safe to expose to respondents by default.
- The Form Schema shown to respondents is public. The renderer adds nothing admin-only to it and
  renders admin-written text as plain text (R4), so markup cannot be injected into the respondent
  page.
- Answers and file IDs are untrusted. Client checks (R5, R13) are a convenience. 005 re-validates
  and 006 checks that each file ID is this respondent's pending upload for this field.
- The dev page holds only fixture data and is absent from production builds (R18).

### i18n (en/th)

- Locale and form language can differ (for example in the 004 preview: admin locale `en`, a Thai
  form). Chrome follows `locale`. Content is shown as written. The date era follows the form
  language (R12). In the respond flow both come from `meta.language`, so they agree.
- Thai form, Gregorian year typed by mistake (`2026`): refused, because it is below 2400 BE. The
  field shows the "enter the year in BE (example 2569)" message and nothing is stored (R12). The
  message follows `locale`, like all chrome.
- Error params use ASCII digits in both locales. Thai digits are accepted as input in numbers and
  dates, never shown as output.
- Counter examples: `สวัสดี` counts 4, `ที่` counts 1, `👨‍👩‍👧‍👦` counts 1, all as the server counts.
- A host override with an unknown key, or a key for the other locale only, changes nothing for
  the missing texts: shipped texts fill the gap.

### Limits

- `rating` `max` 2–10 sets the number of choices. Checkbox limits count "Other" as one selection
  (001).
- `file`: a pick of more files than `maxFiles` minus those already chosen refuses the extra files
  only, and uploads the rest. `allowedTypes` matching is on the file's reported type, so a missing
  type fails a restricted field.
- `maxLength` exceeded by paste: nothing is cut, the counter shows the overflow, and the error
  follows R7.
- Very long labels, option lists and Thai text wrap, never truncate (R16). Dropdowns with many
  options stay keyboard-searchable, as the platform's list allows.
- Date years: Gregorian 0001–9999 in other forms. In Thai forms, BE 2400–10542 (Gregorian
  1857–9999). Above the range gives `invalid_date`. Below 2400 BE in a Thai form gives the
  BE-year message (R12), so dates before 1857 CE cannot be entered there.

## Roadmap phase

**MVP.** Brief §10 MVP items 1–3 need a rendered form (Builder preview, the respond link), and
ADR 0006 schedules 002 in milestone M1. Chart (008), conditional logic and themes stay out.

## Acceptance criteria

- [ ] **AC1** Type tests: a binding whose `Render` or `Settings` props expect a config or answer
      type other than its core's fails to compile. A matching binding compiles, both with and
      without `Chart`. (R1, R20)
- [ ] **AC2** A fixture third-party field, defined in a test with `defineField` and `defineFieldUI`
      and registered next to the built-ins with `createFieldUIRegistry`, renders, validates and
      submits through `<FormRenderer>`. A lint or test check proves the built-in parts import
      only the package's public API. (R2)
- [ ] **AC3** `createFieldUIRegistry` with two bindings of one `type` throws a developer error that
      names the type and carries no display text. (R2)
- [ ] **AC4** A schema with a type missing from the UI registry: the other fields work, the notice
      shows the label in place, a development warning names the type, and nothing throws. Submit
      is blocked, with a summary link to the notice. The notice and the link show the renderer's
      "unsupported field" text, not the generic issue text. A plugin `Render` that throws gives the same
      result. (R3)
- [ ] **AC5** `<FormRenderer>` shows the title, the description with its line breaks, and fields in
      schema order, each with label, help and a text required marker. A label, help, option or
      title containing `<b>x</b><img src=x onerror=alert(1)>` shows that text literally and
      creates no element. (R4)
- [ ] **AC6** A valid submit calls `onSubmit` once, with output equal to `validateResponse` on the
      same input (text trimmed, date-time as UTC `…Z`, unanswered fields absent). An invalid
      submit never calls it. No `fetch` or XHR happens during render or submit. (R5, R8)
- [ ] **AC7** For every code in `issueSchema`, the `en` and `th` texts give a non-empty message with
      sample params filled in, and no placeholder is left. (R6)
- [ ] **AC8** Error timing: tabbing past an untouched field shows nothing. A changed-then-invalid
      field shows its error on blur. A shown error updates while typing. Submit shows every error.
      (R7)
- [ ] **AC9** A failed submit focuses the summary. The summary lists each invalid field as
      "label: message" in field order, and activating a link focuses that field's first input. A
      successful submit removes the summary. A set-level issue not tied to one field also appears
      in the summary. (R5, R7)
- [ ] **AC10** While a promise returned by `onSubmit` is pending, the form is marked busy and a
      second submit does not call `onSubmit`. After a rejection, the form stays filled. (R8)
- [ ] **AC11** Text family: the counter appears only with `maxLength` and shows the grapheme count
      of the trimmed text (`สวัสดี` → 4, `👨‍👩‍👧‍👦` → 1). Typing past the limit is not cut and
      shows `too_long`. Crossing the limit is announced in a polite live region. `textarea` keeps
      line breaks. (R9)
- [ ] **AC12** Number conversions: `๑๒๓` → 123, `1,234.5` → 1234.5, `-๐.๕` → -0.5, `+7` → 7.
      `1,2`, `1e3`, `12abc` and `--1` give `invalid`. Empty is omitted. `1.5` with `integer` gives
      `not_integer`. (R10)
- [ ] **AC13** Rating: renders `max` choices with the configured icon, each with a text name. Arrow
      keys change the choice. An optional rating can be cleared. The submitted value is the
      integer. (R10)
- [ ] **AC14** Option fields: `choice` and `dropdown` allow one option, `checkbox` several, in config
      order. "Other" reveals a labelled text entry. Blank "Other" text gives
      `other_text_required`, and deselecting "Other" drops its text. The checkbox limits hint
      shows, and `too_few` / `too_many` appear per R7. Answers match the 001 shape. (R11)
- [ ] **AC15** Date: in a `th` form, `4/11/2569` (also typed in Thai digits) submits `2026-11-04`.
      In an `en` form, `4/11/2026` submits `2026-11-04`. `31/02/2569` and a year outside the
      range give `invalid_date`. In a `th` form, `4/11/2026` shows the BE-year message (example 2569) and stores nothing, so submit is blocked; the same date typed as `4/11/2569` stores
      `2026-11-04`. With `includeTime` and the zone fixed to `Asia/Bangkok`, 4/11/2569 17:30
      submits `2026-11-04T10:30:00.000Z`. (R12)
- [ ] **AC16** Date accessibility in `en` and `th`: a keyboard-only test enters a full date and time
      with no pointer. The format hint is part of the entry's accessible description. An error
      is announced and tied to the entry. axe reports zero violations for the date field. (R12,
      R17)
- [ ] **AC17** File with a fake `upload`: each pick calls `upload` with the file and the `fieldId`.
      The answer is the returned IDs in pick order, and removing a file drops its ID. Picks over
      `maxFiles`, over `maxSize` or outside `allowedTypes` are refused before `upload` is called,
      with a message. A rejected upload shows an error and adds no ID. Submit while an upload is
      pending is refused, and the uploading state shows while it is pending. (R13)
- [ ] **AC18** File without `upload`: the "uploads unavailable" notice shows. A required file field
      blocks submit with `required`; an optional one submits without the key. (R13)
- [ ] **AC19** Each built-in `Settings` panel, mounted through `<FieldSettings>`, shows controls for
      exactly its type's config keys. Every config `<FieldSettings>` emits equals that config's
      parse by the core's config schema, defaults written in. Entering
      `minLength` 5 with `maxLength` 3 shows the `invalid_range` message and emits nothing. File
      `maxSize` entered as 2 MB emits 2000000. (R14)
- [ ] **AC20** Option `Settings`: an added option gets a new ID that passes `idSchema` and differs
      from the existing ones. Renaming, reordering (by keyboard) and removing never change
      another option's ID. (R14)
- [ ] **AC21** Message parity test: `en` and `th` have identical keys (including the BE-year
      message key) and no empty text. A host
      override replaces exactly the overridden text, and the others fall back. `locale="th"`
      renders Thai chrome. (R15)
- [ ] **AC22** In Chromium, renderer text has a computed line height of 1.75 × its font size. No
      renderer element truncates or ellipsises text, and a long Thai label wraps in full. A Thai
      label with stacked marks (for example "ผู้ที่ตั้งใจ") renders in an element whose computed
      line height is at least 1.75 × its font size and which has no overflow clipping (no
      `overflow: hidden` with a fixed height on text containers). (R16)
- [ ] **AC23** Component accessibility tests per built-in field and `Settings` panel: the accessible
      name of a single-control field equals the label text exactly (no required marker); a group
      (radio / checkbox group, date fieldset, file field) is named by the label; inner controls are named by
      their own visible text: the option label for each radio / checkbox, "<label> <part name>"
      for date day / month / year / time parts, the value text (e.g. "3 of 5", in the form's
      chrome language) for rating options, `otherLabel` for the "Other" text input, and its visible text ("Choose file") for the file
      picker button (WCAG 2.5.3). Help, hint, counter and error text are in
      the accessible description. Invalid and required states are exposed (a checkbox or file group, where ARIA allows no
      `aria-required`, exposes "required" through its accessible description). (R17)
- [ ] **AC24** The dev page in `en` and `th` (form and `Settings` sections) has zero axe violations
      for WCAG 2.1 A and AA rules. A keyboard-only Playwright run fills every field and submits.
      Every focused control shows a visible focus indicator. (R17, R18)
- [ ] **AC25** The dev page renders all 9 built-ins and their `Settings` panels as an English form
      and as a Thai form, with the fake uploader, and shows the submitted answers. In a
      production build, the route answers 404. (R18)
- [ ] **AC26** Package checks: the build output is ESM only; React is a peer dependency; a lint
      boundary forbids imports from the web app; the diff leaves `@songnoi/schema` unchanged; a
      changeset is present. (R19)
- [ ] **AC27** The dev page e2e records only same-origin requests. The built package contains no
      `http(s)` URL outside an allow-list of namespace URIs. (R19)
- [ ] **AC28** Re-rendering `<FormRenderer>` with a schema that drops one field and adds another
      keeps the answers of unchanged fields. The next submit's answers hold no removed `fieldId`,
      and no `unknown_field` is raised. (R20)

## Flags

1. **ADR 0003 amendment: renderer-owned texts** (owner decision 2, 2026-12-06). ADR 0003 says
   error codes map to `apps/web/messages/{en,th}.json`. Under R15, the renderer package ships its
   own `en` and `th` texts with a parity test, and hosts may override them. **The plan makes the
   ADR 0003 amendment.** Constitution 13 ("UI text lives in `messages/{en,th}.json`") is met
   explicitly: constitution 1.0.1 (2026-12-06) allows package-owned `en`/`th` texts in
   principle 13, and the package's files keep identical keys and are tested.
2. **ADR 0011 is still Proposed.** The `file` field halves (R13, R14) build on it, as 001 did. It
   stays a known gap until the owner amends brief §5 and §10.
3. **Brief §5 and §10 gaps from 001 remain** (owner action). §5 still lists 8 fields and shows the
   one-call `defineField` with `Render` / `Settings` / `Chart` inside. ADR 0007's two-call split
   (`defineField` + `defineFieldUI`) is what this spec builds. §10 MVP item 1 still says 8 fields.
4. **Constitution 14 (Server Components by default, SHOULD).** The renderer is interactive, so its
   field parts and `<FormRenderer>` are client components. The plan's Constitution check must
   justify this, keep `"use client"` at the interactive leaves, and keep message tables and
   schema handling free of browser APIs.
5. **Custom date input: accessibility and mis-entry risk** (owner decision 3B, 2026-12-06).
   Native date inputs bring platform accessibility for free. A custom day/month/year entry must
   earn it. R12 and R17 require a programmatic label, a format hint, full keyboard use and
   announced errors, proven by AC16 (keyboard-only entry, announced errors, axe) and AC24. The
   automated tests (keyboard-only entry, announced errors, axe) are 002's exit check. Real screen
   readers cannot be proven by automation, so a manual pass (NVDA, VoiceOver, TalkBack) is a
   release check for `v0.1.0-alpha.1`, not a 002 blocker.
   The second risk, a Gregorian year typed in a Thai form, is mitigated: years below 2400 BE are
   refused with a BE-year message (R12, AC15). The cost is that dates before 1857 CE cannot be
   entered in Thai forms. The 001 note "002 must convert BE input" is satisfied by R12.
6. **Size:** 20 of 20 requirements and 28 acceptance criteria. Within ADR 0006's limit, so the
   002a/002b split (intent open question 3) is not triggered. `/tasks` must still fit 40 tasks.
   If it cannot, split as intent open question 3 proposes, by requirement: 002a takes R1–R10 and
   R15–R20, 002b takes R11–R14. This moves `checkbox` to 002b with the other option fields,
   because they share R11.
7. **No BI creep.** No `Chart` is built (008). Nothing aggregates answers.

## Clarifications

### Session 2026-12-06

- Q: File field (intent decision 1)? → A: As drafted (1A). Both halves are built; the host passes
  `upload`; without it the field shows an "unavailable" notice; the dev page uses a fake
  in-memory uploader. Owner decision. → R13, R14, R18.
- Q: UI texts (intent decision 2)? → A: As drafted (2A). The renderer ships its own `en`/`th`
  texts with a parity test, hosts can override them, and ADR 0003 is amended in the plan. Owner
  decision. → R6, R15, Flag 1.
- Q: Date (intent decision 3)? → A: **3B**, changed from the draft. A custom date entry shows and
  accepts Buddhist Era years when the form language resolves to `th`, and always stores Gregorian
  (BE − 543). English forms use Gregorian years. The viewer's offset is attached to date-times. It
  must meet WCAG 2.1 AA (label, keyboard, format hint, announced errors), proven by an a11y test.
  Owner decision. → R12, R17, Edge cases (i18n, Limits), AC15, AC16, Flag 5. The earlier "BE not
  supported in MVP" flag is removed.
- Q: Error timing (intent decision 4)? → A: As drafted (4A). Errors show on blur and submit, then
  update live, with a focused summary linking to each field on submit. Owner decision. → R7, AC8,
  AC9. Claude refinement to confirm: blur on an untouched field shows nothing.
- Q: In a Thai form, what if the respondent types a Gregorian year (for example 2026)? → A: Years
  below 2400 BE are refused with a message telling the respondent to enter the year in BE
  (example 2569). Nothing is stored. It is a renderer message key, not a schema issue code.
  Cost: dates before 1857 CE cannot be entered in Thai forms. Owner decision, 2026-12-06. → R12, Edge cases (i18n, Limits), AC15, AC21,
  Flag 5.
- Q: Real screen readers cannot be proven by automated tests. → A: The automated tests
  (keyboard-only entry, announced errors, axe) are 002's exit check. A manual screen-reader pass
  (NVDA, VoiceOver, TalkBack) is a release check for `v0.1.0-alpha.1`, not a 002 blocker. Owner
  decision, 2026-12-06. → Flag 5.
- /analyze remediation 2 (N3, N8, N9, N10, N12): wording only; no new decision.
- Q: Confirm Claude's small decisions? → A: All four confirmed as drafted: (a) a missing binding
  shows an "unsupported field" notice and blocks submit (R3); (b) file `maxSize` is entered in
  MB, 1 MB = 1,000,000 bytes (R14); (c) the dev page answers 404 in production (R18); (d)
  tabbing past an untouched field shows no error until submit (R7). Owner decision, 2026-12-06. → R3, R7, R14, R18.
- /analyze remediation (F2, F3, F4, F5, F8, F12): wording and AC additions only; no new decision.
