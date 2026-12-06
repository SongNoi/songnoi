# 002 — Renderer: implementation plan

Input: [spec.md](spec.md) (20 requirements, 28 ACs, all owner decisions of 2026-12-06 settled),
[intent.md](intent.md). Roadmap: MVP, ADR 0006 M1. Binding shape: ADR 0007. New ADR draft:
[ADR 0013](../../adr/0013-renderer-styling-and-package-shape.md) (Accepted 2026-12-06). Amended in this step:
[ADR 0003](../../adr/0003-i18n.md) (renderer-owned texts, in effect since plan approval).

Approval: owner approved this plan on 2026-12-06, including ADR 0013 (now Accepted), and accepted
the native `<select>` clipping a very long selected option on narrow screens (Nielsen finding (a)).
The owner also asked for constitution principle 13 to be reworded via `/constitution` within 002.

`@songnoi/schema` is **not touched**. Every change to `@songnoi/renderer` gets a changeset at
implement time (ADR 0004, R19). No Prisma, no module, no Server Action, no route handler.

## Constitution check

| #   | Principle                      | Result | Why                                                                                                                                                                                                                                           |
| --- | ------------------------------ | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Schema is the hero (MUST)      | ✅     | The renderer reads `parseFormSchema` output, validates with `validateResponse`, parses Settings configs through `parseFormSchema`, counts with `countGraphemes`. No new types by hand: binding props derive from `FieldConfig`/`FieldAnswer`. |
| 2   | Dogfood the plugin API (MUST)  | ✅     | Built-ins are `defineFieldUI` results in `src/fields/*.tsx`, registered through `createFieldUIRegistry` like a plugin; lint forbids `src/fields/**` from importing anything but `src/api.ts`, `./shared`, React and `@songnoi/schema` (AC2).  |
| 3   | Self-host first (MUST)         | ✅     | Prebuilt `dist/styles.css`, no font, no CDN, no telemetry, no `fetch` in the package (lint + AC6, AC27). The dev page uses an in-memory uploader.                                                                                             |
| 4   | Two separate worlds (MUST)     | ✅     | No auth surface. The dev page holds fixtures only and does not exist in production builds. `Settings` is documented as admin-only for 004 hosts.                                                                                              |
| 5   | No in-house BI (MUST)          | ✅     | `Chart` is a typed optional slot only; nothing aggregates answers.                                                                                                                                                                            |
| 7   | Small scope (MUST)             | ✅     | MVP only; no Builder, themes, conditional logic, Chart, calendar pop-up or embed script.                                                                                                                                                      |
| 9   | Clean architecture (MUST)      | ✅     | No `apps/web/src/modules` code. The dev page lives in `src/app/(respond)/dev/renderer/` and imports only external packages, which the boundaries config allows for `app-respond`.                                                             |
| 10  | Server Actions (MUST)          | ✅     | No mutation, no route handler; the allow-list is unchanged.                                                                                                                                                                                   |
| 11  | Test first (MUST)              | ✅     | Every AC maps to a test or check (Proof). Pure logic in Node, components in real Chromium, CSS/axe/keyboard on the dev page.                                                                                                                  |
| 12  | Type safety (MUST)             | ✅     | `strict`, no `any`; AC1 type tests with `@ts-expect-error`.                                                                                                                                                                                   |
| 13  | Multilingual (MUST)            | ✅     | Renderer chrome in `src/messages/{en,th}.ts` with typed and tested parity (ADR 0003 as amended); dev page texts in `apps/web/messages` (`dev.*`). Constitution 1.0.1 (PATCH, 2026-12-06) words this explicitly.                               |
| 14  | Server Components (SHOULD)     | ⚠️ ok  | Justified below.                                                                                                                                                                                                                              |
| 15  | Accessible and usable (SHOULD) | ✅     | WCAG 2.1 AA proven by component a11y tests, keyboard-only runs and axe in `en`/`th`; Nielsen pass and its 3 expected findings in Design → UI.                                                                                                 |
| 16  | Spec-driven (MUST)             | ✅     | Code starts after approval and a clean `/analyze`.                                                                                                                                                                                            |
| 18  | Artifacts stay true (MUST)     | ✅     | Divergence updates this plan in the same commit.                                                                                                                                                                                              |

6 (JSON Logic) and 8 (response integrity) are not exercised.

**Constitution 14 justification.** Every renderer component holds state or handlers (inputs,
validation timing, uploads), so the package entry is one client module: tsdown adds a
`"use client"` banner to `dist/index.js` (ADR 0013 decision 4). This is the lowest boundary a
bundled library can offer, and it lets a Server Component render `<FormRenderer>` with a Server
Action as `onSubmit` (005). Message tables, the formatter and the number/date parsers have no
browser API and are tested in Node. In `apps/web`, the dev page is a Server Component that
parses the fixture with `parseFormSchema` and passes plain JSON to one client leaf
(`renderer-demo.tsx`), which owns the registry, the fake uploader and the "last submitted" state
(functions cannot cross the server/client boundary).

## Design

### Decisions to approve (owner)

1. **Styling (intent open question 1):** prebuilt, `sn`-prefixed Tailwind CSS shipped as
   `@songnoi/renderer/styles.css`; no preflight; no `@source` scanning by hosts (ADR 0013).
2. **Primitives:** shadcn new-york look on native elements; no Radix, `clsx`, `cva` or lucide
   (ADR 0013). Brief §3 "shadcn/ui" is met as a design language, not as copied components.
3. **`@songnoi/schema` as a peer dependency** of the renderer (ADR 0013 decision 5).
4. **Date-time output:** the viewer's wall time is turned into an instant by the platform's
   local-time rules and sent as `toISOString()` (`…Z`), which is the viewer's offset applied
   (see Date). The core then normalises it (identity).
5. **Dev page route:** `/dev/renderer?locale=en|th`, compiled only by `next dev` (see Dev page).
6. **Constitution 13 PATCH** to reword the message-file sentence: done (constitution 1.0.1,
   2026-12-06).

### Data flow

```
host ── parseFormSchema(raw, createFieldRegistry(defs)) ──▶ FormSchema (JSON)
host ── createFieldUIRegistry([...builtInFieldUIs, plugin]) ─▶ ui registry (+ .fields: FieldRegistry)
<FormRenderer schema registry locale messages onSubmit upload>
  per field: binding.Render ── onChange(value | undefined, inputError?) ──▶ values[fieldId] = {type, value, inputError}
  answers = schema.fields.filter(answered).map(fieldId → value)          (R5: only schema fields)
  validateResponse(schema, answers, registry.fields) ─▶ issues per field (+ inputErrors override)
  shown errors per R7 ─▶ field error text + error summary (on submit)
  ok on submit ─▶ onSubmit(result.answers)  (busy while its promise is pending)
<FieldSettings binding config onChange locale messages>
  binding.Settings ── onChange(candidate) ─▶ parseFormSchema(one-field wrapper) ─▶ ok: host onChange(parsed config)
                                                                              └▶ issues: back to Settings
```

### Package layout (`packages/renderer`)

```
src/index.ts                 entry: export * from "./api" and "./fields/index"
src/api.ts                   public API without built-ins (exports Locale, MessageKey,
                             RendererMessages, MessageOverrides, Translator, SettingsDraft); the
                             only src module fields/** may import
src/core/define-field-ui.ts  defineFieldUI, RenderProps, SettingsProps, ChartProps, FieldUIBinding
src/core/registry.ts         createFieldUIRegistry
src/core/texts.ts            Locale, MessageKey, Translator, createTranslator (format + plural)
src/core/form-renderer.tsx   <FormRenderer>, error summary, unsupported notice, FieldBoundary
src/core/field-settings.tsx  <FieldSettings>, parseConfig (one-field parseFormSchema)
src/messages/en.ts, th.ts    shipped texts (th: Record<MessageKey, string>)
src/fields/<type>.tsx        9 bindings (ADR 0007 layout); index.ts → builtInFieldUIs
src/fields/shared/           controls.tsx (class recipes, Icon), options.tsx (choice/dropdown/
                             checkbox parts), text.tsx (text/textarea), number-input.ts,
                             date-input.ts, numeric-setting.tsx (Settings number control), settings.tsx
                             (usePanel draft and block, Setting row, check and text controls);
                             options.tsx and text.tsx also hold the option and length Settings
src/styles.css               Tailwind entry: theme + utilities, prefix(sn), base rules for the root
```

Public runtime exports (pinned by `test/node/public-api.test.ts`, like 001's): `defineFieldUI`,
`createFieldUIRegistry`, `FormRenderer`, `FieldSettings`, `builtInFieldUIs` and the nine named
bindings `textFieldUI` … `fileFieldUI`. Public types: `FieldUIBinding`, `FieldUIRegistry`,
`RenderProps`, `SettingsProps`, `SettingsDraft`, `ChartProps`, `FormRendererProps`, `FieldSettingsProps`,
`Locale`, `MessageKey`, `RendererMessages`, `MessageOverrides`, `Translator`, `Upload`,
`InputErrorKey`. `VERSION` (placeholder) is removed. Exports map gains `"./styles.css"`.

### Binding and registry (R1, R2, R20; ADR 0007)

```ts
type Locale = "en" | "th"
type Upload = (file: File, fieldId: string) => Promise<string>
type InputErrorKey = "invalid" | "invalid_date" | "be_year" | "upload_pending"

interface RenderProps<C, A> {
  fieldId: string
  config: C
  value: A | undefined
  onChange(value: A | undefined, inputError?: InputErrorKey): void
  onBlur(): void
  locale: Locale // chrome language
  language: string // form language (meta.language): drives the date era
  t: Translator
  invalid: boolean
  required: boolean
  ids: { input: string; label: string; describedBy: string | undefined }
  upload: Upload | undefined
}
// Type-shaped only: values may break config rules (min > max, blank label); text that does not
// parse as a number never reaches the draft, it stays in its control (numeric-setting).
type SettingsDraft<C> = Partial<C>
interface SettingsProps<C> {
  value: SettingsDraft<C> // the current draft (not necessarily a valid C)
  onChange(candidate: SettingsDraft<C>): void
  locale: Locale
  t: Translator
  issues: readonly Issue[] // config issues, paths relative to the config
}
interface ChartProps<C> {
  config: C
  locale: Locale
} // 008 extends it
```

- `defineFieldUI(field, { Render, Settings, Chart? })` is generic over `D extends
FieldDefinition`; parts are typed `ComponentType<RenderProps<FieldConfig<D>, FieldAnswer<D>>>`
  etc. as **properties** (strict variance), so a part expecting another config or answer fails to
  compile (AC1). It returns a frozen `{ field, Render, Settings, Chart? }`. The stored
  `FieldUIBinding` type stores each part as a bivariant function type (a plain `ComponentType`
  would not widen) so typed bindings widen into a list without casts.
- `createFieldUIRegistry(bindings)` builds `fields = createFieldRegistry(bindings.map(b =>
b.field))` first. A repeated `type` therefore throws the schema's public `FieldDefinitionError`
  with `duplicate_field_type {type}`: the type is in `issues[].params`, the message is only the
  codes, never display text (AC3; 001 contract). It returns `{ get(type), types, fields }`, frozen.
  Validation in `<FormRenderer>` uses `registry.fields`, so no second registry can drift (R2).
- `inputError` is how a part reports input that cannot become an answer: `invalid` (number),
  `invalid_date`, `be_year` (BE-year message) and `upload_pending`. `invalid`/`invalid_date` map to
  the issue texts; the other two to `input.be_year` / `input.upload_pending` keys.

### `<FormRenderer>` (R3–R8, R20)

Props: `schema`, `registry`, `locale = "en"`, `messages?`, `onSubmit(answers): void |
Promise<unknown>`, `upload?`. Markup: `<form noValidate lang={locale} aria-busy>` with the title
as `<h2>` (the host owns `<h1>`), the description in a `whitespace-pre-line` paragraph, the
fields, then the submit button. Title, description, labels, help and option text are React text
children only; there is no `dangerouslySetInnerHTML` anywhere (lint rule
`react/no-danger`-equivalent: a `no-restricted-syntax` selector on the prop) (R4, AC5). Content
elements carry `lang={schema.meta.language}` (WCAG 3.1.2).

Per field (React `key = fieldId + ":" + type`, so live preview keeps state of unchanged fields
and resets a changed type, R20):

- Label: `<div>` holding `<span id=label>` with only the label text, then a visible required
  marker (`(required)` / `(จำเป็น)`, not colour alone) outside that span and `aria-hidden`; a
  click focuses the field's first control (mouse convenience; keyboard users tab). It is not a
  `<label>`, because `<label for>` on a radio would select it; every part names its control or
  group with `aria-labelledby={ids.label}`, so the accessible name equals the label text exactly
  (R17, AC23). Required is conveyed by `required` / `aria-required` on the control, or on the
  group (fieldset / radiogroup).
- Help `<p id=help>` only when present; error `<div id=error>` (a `<p>` has UA margins that shift
  layout on blur) inside an always-present `aria-live="polite"` container with an inline
  `min-height` of one line (inline because the browser tests load no CSS), so an error shown on
  mousedown-blur cannot move the submit button and swallow its click. `ids.describedBy` lists only ids that have content (edge case
  "no empty element tied").
- Focus-out of the whole field wrapper (`relatedTarget` outside) counts as blur; `onBlur` is also
  passed to `Render` (R1).
- Missing binding (R3): the notice "This question type can't be shown here" with the label, in a
  focusable (`tabIndex=-1`) box; `console.warn` naming the type when
  `typeof process !== "undefined" && process.env.NODE_ENV !== "production"` (bundlers still replace
  it; plain browser ESM without `process` does not throw).
  `validateResponse` already reports `unknown_field_type` for it, so submit is blocked and the
  summary links to the notice. Both the in-place notice and the summary link use the renderer
  text `input.unsupported`, not the generic `issue.unknown_field_type` text.
- `FieldBoundary` (the one class component; React has no hook boundary) catches a throwing
  `Render`, shows the same notice and records the field as failed; a failed field gets a
  synthetic error (`input.unsupported` text, in the notice and the summary link) so submit stays
  blocked even when optional.

State: `values: Record<fieldId, { type, value, inputError? }>`, `status: Record<fieldId, "dirty" | "shown">` (replaces the two sets),
`summary` (issues of the last submit), `busy`. A stored entry counts only when the schema still has
that `fieldId` with the same `type`; the answer set is built only from schema fields and skips
`undefined`, so stale or removed fields never reach `validateResponse` (no `unknown_field`, AC28).
`validateResponse` runs in a `useMemo` over values (forms are small; one call serves field and
form views).

Error timing (R7): `onChange` marks dirty; focus-out of a dirty field adds it to `shown`; shown
errors are live from then on; untouched fields show nothing on blur. Submit: shows every error;
if any, sets `summary` and focuses the summary (`tabIndex=-1`, heading "There are N problems"
with plural, one link per invalid field in field order "label: first message"). A link's click
focuses the field's first focusable control (or the notice). Set-level issues (`answerSet`) are
listed in the summary without a link. A valid submit clears `summary`, calls `onSubmit` exactly
once with `result.answers`; a returned promise sets `busy` (`aria-busy`, button text
"Submitting…", `aria-disabled`, further submits ignored) until it settles; a rejection only ends
`busy`, values stay (R8, AC10). The package has no `fetch` (lint bans the globals in `src/`).

### Texts (R6, R15; ADR 0003 as amended)

- `src/messages/en.ts` is `as const satisfies Record<string, string>`; `MessageKey = keyof typeof
en`; `th.ts` is typed `Record<MessageKey, string>` (compile-time parity) and the parity test
  re-checks identical keys and no empty text (AC21). Flat dotted keys: `form.*` (submit,
  submitting, required, summary title), `issue.<code>` for all 29 catalogue codes, `input.*`
  (`be_year`, `upload_pending`, `unsupported`), `field.*` (counter, hints, date part labels, rating
  names, clear, file states), `settings.*` (every Settings label). Answer codes are phrased for
  respondents; config-only codes (`invalid_range`, `duplicate_option_id`, `reserved_id`,
  `unknown_property`) for admins; registry, version and definition codes get a generic "Something
  is wrong with this form" text (R6). Roughly 95 keys.
- `Locale = "en" | "th"`; `MessageKey = keyof typeof en`; `RendererMessages = typeof en` (the
  shipped table shape, `Record<MessageKey, string>`); `Translator = { text(key: MessageKey,
params?): string; issue(issue: Issue): string }`; `MessageOverrides` below. All five are
  exported from `src/api.ts`. Array params (e.g. `field_config_incompatible.properties`) are
  joined with `Intl.ListFormat(locale, { type: "conjunction" })`.
- `MessageOverrides = Partial<Record<Locale, Partial<Record<MessageKey, string>>>>`. Unknown keys
  and the other locale's keys are simply never read (edge case).
- `createTranslator(locale, overrides)` (internal; parts receive the result as `t`):
  `t.text(key, params?)` and `t.issue(issue)` (`issue.<code>` with `issue.params`). Format is
  `{name}` substitution plus one ICU-style construct, `{n, plural, one {…} other {…}}` with `#`,
  chosen by `new Intl.PluralRules(locale)` — about 15 lines, no dependency. Thai texts simply do
  not use the plural construct. Numbers are formatted with
  `new Intl.NumberFormat(locale, { numberingSystem: "latn" })`, so params are ASCII digits in both
  locales. Lint applies 001's "Intl needs an explicit locale" selectors to `packages/renderer/src`.

### Field parts (R9–R13)

All parts use the class recipes in `fields/shared/controls.tsx` (input, textarea, select, button,
choice row, focus ring `sn:focus-visible:outline-2 sn:outline-offset-2 sn:outline-neutral-900`), `aria-invalid={invalid}`,
`aria-required` where the role allows, and `aria-describedby={ids.describedBy + own hint ids}`.

- **text / textarea** (`shared/text.tsx`): `<input>` / `<textarea>` with `id={ids.input}`; emits
  the raw string, `""` → `undefined`. With `maxLength`, a counter `<p>` "count / max" (counted
  with `countGraphemes(value.trim())`, tied via describedby) and a visually hidden polite region
  that speaks only when the over/under state flips. No `maxLength` attribute: input is never cut.
- **number** (`shared/number-input.ts`, pure): trim; map `๐–๙` to `0–9`; accept
  `^[+-]?(\d{1,3}(,\d{3})+|\d+)(\.\d+)?$`; drop commas; `Number()`; non-finite → invalid.
  Empty → `undefined`; anything else → `inputError "invalid"`. `.5` and `5.` are refused
  (integer part and fraction digits required). `inputMode="decimal"`, local draft text in the part.
- **rating**: `role="radiogroup"` with `max` native radios (visually hidden), each labelled
  `t.text("field.rating.choice", { value, max })` ("3 of 5"); icons are inline SVG star/heart,
  filled up to the value (shape, not only colour). Native radios give arrow keys. Optional fields
  get a "Clear rating" button.
- **choice / dropdown / checkbox** (`shared/options.tsx`): `choice` radios and `checkbox`
  checkboxes in a `radiogroup` / `group` named by the label; `dropdown` a native `<select>` with
  an empty "Select…" option. "Other" is the last entry (`id "other"`, label `otherLabel`);
  selecting it reveals an `<input>` labelled `otherLabel` and described by the field error.
  Deselecting drops `other` from the value. Value `{ optionIds, other? }`; no selection →
  `undefined`. An optional `choice` gets a "Clear selection" button (Nielsen 3). Checkbox limits
  hint ("Select 2 to 4") tied to the group.
- **date** (`shared/date-input.ts` pure + `fields/date.tsx`): see next section.
- **file**: see below.

### Date entry (R12, R17; owner decision 3B)

The error summary is `role="region"` (was `group`), so a field's `role="group"` is the only group
in a field-level query (T022 tests).

Structure: a `role="group"` named by the field label and described by the format hint (and the
error). Inside, three labelled text inputs in D / M / Y order for every language (AC15 uses it
for both): visible small labels "Day", "Month", "Year (BE)" / "Year", `inputMode="numeric"`,
`autoComplete="off"`, each `aria-labelledby="{ids.label} {part label id}"` (name = "<label> <part name>", required
marker excluded) and
`aria-describedby` = hint (+ error). `id={ids.input}` is on Day, so summary links land there.
With `includeTime`, a second row "Time (24-hour)" with Hour and Minute inputs, built the same way.
The year label is "Year (BE)" only when the form is BE and the chrome is `th`; a BE form in an `en`
chrome keeps "Year" and relies on the BE hint (the committed date tests fix this).
Hint texts: `field.date.hint_be` "Day / month / Buddhist Era year, e.g. 4 11 2569",
`field.date.hint` "Day / month / year, e.g. 4 11 2026", plus `field.time.hint`.

Keyboard: plain Tab / Shift+Tab between parts; no auto-advance and no key interception (auto-
advance breaks correction and screen-reader reading, WCAG 3.2.2). No calendar pop-up (MVP).

Conversion (`date-input.ts`, pure, tested in Node except the local-zone step):

1. Map Thai digits; all parts empty → `undefined` (unanswered).
2. Any part empty or non-digit → `inputError "invalid_date"`.
3. Era: BE when the primary subtag of `language` is `th` (`language.split("-")[0] === "th"`). In
   a BE form a year `< 2400` → `inputError "be_year"`; nothing stored. Otherwise year − 543.
4. Date only: `YYYY-MM-DD` with the year padded to 4 digits; the core decides `invalid_date`
   (31/02, year 0 or > 9999 produce strings the core refuses).
5. `includeTime`: hour 0–23 and minute 0–59, else `invalid_date`. Build a local `Date`
   (`new Date(0)`, `setFullYear(y, m-1, d)`, `setHours(h, min, 0, 0)`); if `getFullYear/Month/
Date` differ from the input, `invalid_date` (impossible date). Send `toISOString()`. A wall
   time inside a daylight-saving gap resolves as the platform resolves it, with no error (spec
   edge case). Years 1–9999 survive `setFullYear` (no 0–99 shift).

Errors are announced by the field's live container and tied through `aria-describedby`; the
`be_year` text follows `locale` (spec i18n edge case). Proof: AC15 unit and component tests,
AC16 keyboard-only component test in `en` and `th` plus axe on the dev page scoped to the date
fields in both locales, AC24 page-wide. Residual risk (Flag 5): real screen readers are a manual
release check for `v0.1.0-alpha.1`.

### File (R13; ADR 0011 still Proposed)

- Without `upload`: the "Uploads are unavailable here" notice; no picker; `required` blocks
  submit through `validateResponse`, optional omits the key (AC18).
- With `upload`: a visually hidden `<input type="file" tabIndex={-1} aria-hidden>` (`multiple`
  when `maxFiles > 1`, `accept` from `allowedTypes`) behind a visible `<button id={ids.input}>`
  "Choose file(s)" in the renderer's language (the native control's text follows the browser
  language, which would break R15). The whole field is a `role="group"` (`aria-labelledby` the
  label, `aria-describedby`, `aria-required`, `aria-invalid`); the button is named by its own text.
- Pick: refuse, before `upload`, files beyond `maxFiles − kept`, over `maxSize`, or whose
  `file.type` matches no `allowedTypes` entry (exact, case-insensitive, or `type/*` prefix;
  empty type fails a restricted field). Refusals are listed by file name and reason in a
  `role="status"` region, cleared on the next pick. Accepted files upload in parallel; the list
  keeps pick order: `{ key, name, status: uploading | done | failed, id? }`. A rejection or an
  empty ID → `failed` ("Upload failed, choose the file again"). Each row has "Remove {name}".
- Value: IDs of `done` rows in list order; none → `undefined`. While any row is uploading the part
  reports `inputError "upload_pending"`, so submit is refused with that message at the field.
  Removing only drops the ID (no delete call). File names wrap (`break-words`).

### Settings panels (R14, US4)

`<FieldSettings binding config onChange locale messages?>` holds a draft (the last candidate),
renders `binding.Settings` with `value={draft}`, `t`, and `issues`. Types: `@songnoi/schema` exports
only the parsed `FieldConfig<D>`; `FieldDefinition.config` is `z.ZodType<Config>`, whose input is
`unknown`, so `z.input` gives nothing useful. The renderer therefore uses `SettingsDraft<C> =
Partial<C>` (no schema change). Draft reset (N2): hosts pass `key={fieldId}`; additionally the
draft resets to `config` and shown issues clear whenever the `config` prop is not deep-equal
(structural JSON comparison) to the last config `FieldSettings` emitted (a ref holds it), so a host
that clones the emitted config does not lose the draft. On each candidate it calls
`parseConfig(field, candidate)` = `parseFormSchema({ schemaVersion: 1, meta: { title: "x",
language: "en" }, fields: [{ fieldId: "x", type, label: "x", config: candidate }] },
createFieldRegistry([field]))`. Ok → host `onChange(schema.fields[0].config)` (the core's parse
output with defaults, so AC19 holds by construction); not ok → issues whose path starts
`["fields", 0, "config"]`, prefix stripped, passed down; nothing emitted. This uses only public
schema API, so plugin Settings get the same behaviour through `<FieldSettings>`.
_Note:_ a public `parseFieldConfig` in `@songnoi/schema` would be cleaner; it is a possible
later schema item, not needed here.

Panels show each issue at the control its first path segment names (option rows by index), via
`t.issue`. Numeric controls use `numeric-setting.tsx` (the number parser; unparsable text shows
`settings.notANumber` locally and emits nothing; while any control of the panel holds such local
error text, the panel emits no candidate at all, even for edits to other controls). An optional numeric control (minLength, maxLength,
min, max, minSelections, maxSelections, maxSize) left empty omits its key from the candidate
config (unset). Option panels: one row per option (label input,
"Move up", "Move down", "Remove" buttons named with the option label), "Add option" appends
`{ id: generateId(), label: "" }` (blank → `required` at that row until typed). Moves keep focus
on the moved button (rows keyed by option ID; the first Move up and last Move down are `aria-disabled`, not `disabled`, so focus is kept; a layout effect re-focuses after the render); removal moves focus to the next row's label or
"Add option". Existing IDs are never rewritten. A panel holds its own draft (`usePanel` in `shared/settings.tsx`) so edits made while blocked are kept and emitted together once the bad text is fixed; `<FieldSettings>` remounts the panel (key bump) on a reset. File panel: `maxSize` entered in MB,
`Math.round(mb * 1_000_000)` bytes out (avoids `2.3 * 1e6` float noise), shown as `bytes / 1e6`;
`allowedTypes` as a comma-separated text input, split and trimmed, empty → key omitted.

| Type             | Controls                                          |
| ---------------- | ------------------------------------------------- |
| text, textarea   | minLength, maxLength                              |
| number           | min, max, integer (checkbox)                      |
| rating           | max (2–10 numeric), icon (radio: star / heart)    |
| choice, dropdown | options editor, allowOther (checkbox), otherLabel |
| checkbox         | the above + minSelections, maxSelections          |
| date             | includeTime (checkbox)                            |
| file             | maxFiles, maxSize (MB), allowedTypes              |

### Styling and Thai typography (R16, R19; ADR 0013)

`src/styles.css`: `@layer theme, base, components, utilities;` Tailwind theme and utilities
imported with `prefix(sn)`, no preflight, plus a base rule on `[data-songnoi]` (set on the
`<form>` and the Settings root): `line-height: 1.75` and `font: inherit; line-height: inherit`
for its controls (browsers do not inherit fonts into controls without preflight). Divergence
(AC22): the `text-*` theme line heights are set to 1.75 and one unlayered `[data-songnoi],
[data-songnoi] *:not(select)` rule sets `line-height: 1.75` (it must beat `sn:text-*` and control UA
defaults); white-space is untouched so textareas keep line breaks. The native select keeps Blink's
metrics (owner-accepted native select limits), and the AC22 e2e skips selects and hidden elements
(the hidden `input[type=file]`, `sn:sr-only` text), which show no text to truncate. No
`truncate`, `line-clamp`, `text-ellipsis` or `whitespace-nowrap` class anywhere; long text uses
`break-words` (lint: a `no-restricted-syntax` regex on those class names in `src/`). Colours:
neutral-900 text, neutral-600 secondary, red-700 errors, all ≥ 4.5:1 on white; errors also carry
an icon-free text prefix, never colour alone. Build: `tsdown && tailwindcss -i src/styles.css -o
dist/styles.css --minify`, then a one-line `node -e` drops ` | https://tailwindcss.com` from the
`/*! tailwindcss ... */` license comment (the Tailwind CLI always emits it; AC27 scans `dist` for
`http(s)` URLs, and the MIT notice stays).

### Dev page (R18, US6)

- `apps/web/src/app/(respond)/dev/renderer/page.dev.tsx` — Server Component. `next.config.ts`
  becomes a phase function: `pageExtensions` gets `"dev.tsx"` first only when `phase ===
PHASE_DEVELOPMENT_SERVER`. `next build` never compiles the page, so production answers 404
  with no runtime guard to forget (and no `process.env` read in app code). The (respond) root
  layout is used because it reads no cookie and has a fixed `<html lang>`.
- It reads `searchParams.locale` (`th` or default `en`), parses the matching fixture
  (`fixtures.ts`: every built-in, configs with counters, "Other", checkbox limits,
  `includeTime`, `maxFiles: 3`; `meta.language` `en` or `th`) with
  `parseFormSchema(…, createFieldRegistry(builtInFields))` and renders `<RendererDemo
schema locale>`.
- `renderer-demo.tsx` (`"use client"`): imports `@songnoi/renderer/styles.css`, builds the UI
  registry from `builtInFieldUIs`, renders `<FormRenderer>` with the fake uploader (20 ms delay, so the keyboard-only e2e run reaches Submit after the upload settles;
  returns `generateId()`, rejects for names starting `fail`), the last submitted answers in a
  `<pre>` inside an `aria-live` region, and one `<FieldSettings>` per built-in (default configs)
  with its last emitted config.
- Headings ("Renderer dev page", "Form", "Settings", "Last submitted answers") come from
  `apps/web/messages/{en,th}.json` under `dev.*` (ADR 0003 as amended).

### Tests and tools

- **Node** (`vitest.config.ts`, `test/node/**/*.test.ts`): messages parity, formatter, number and
  date parsing, public-API pin, dist checks (ESM only, `"use client"` first line, `styles.css`
  present without preflight, no `http(s)` URL outside an allow-list).
- **Chromium** (`vitest.browser.config.ts`, `test/browser/**/*.test.tsx`), the 001 setup: Vitest
  browser mode with `@vitest/browser-playwright`, `contextOptions: { timezoneId: "Asia/Bangkok",
locale: "de-DE" }` (the locale is a tripwire: neither `en` nor `th`). Rendering with
  `react-dom/client` `createRoot` in a 10-line helper (no `vitest-browser-react`), interaction
  with `userEvent` (real CDP keyboard), assertions with Vitest browser's built-in
  `toHaveAccessibleName`, `toHaveAccessibleDescription`, `toBeInvalid`, `toBeRequired`. A real DOM
  matters: accessible names, focus and `Intl.Segmenter` (ADR 0012 decision 3); jsdom is rejected.
- **Types** (`test/types/define-field-ui.test-d.ts`, run by `pnpm typecheck`):
  `@ts-expect-error` on mismatched `Render` / `Settings`; matching bindings with and without
  `Chart` compile; `expectTypeOf` on `RenderProps` of `ratingFieldUI` (AC1).
- **E2E** (`apps/web`): `playwright.config.ts` gains a second project `dev` with its own
  `webServer` entry (`next dev --port 3101`, same env, 120 s timeout) and `testMatch`
  `renderer-dev-page.spec.ts`; the existing `chromium` project ignores that spec and gains the 404
  check. Axe with `@axe-core/playwright` (tags `wcag2a, wcag2aa, wcag21a, wcag21aa`).
- **New dev dependencies only:** renderer — `react-dom`, `@vitest/browser-playwright`,
  `playwright` (versions as in `packages/schema`), `tailwindcss`, `@tailwindcss/cli` (4.3.4, as
  in `apps/web`); web — `@axe-core/playwright`. No new runtime dependency. `@songnoi/schema` moves
  to `peerDependencies` (+ `workspace:*` dev dependency).

### UI review: Nielsen's 10 heuristics

| #   | Heuristic                | How the design meets it / expected violation → fix                                                                    |
| --- | ------------------------ | --------------------------------------------------------------------------------------------------------------------- |
| 1   | Visibility of status     | Counter, upload row states, busy submit, last-submit summary.                                                         |
| 2   | Match the real world     | BE years in Thai forms, Thai digits and comma grouping accepted, MB in Settings, "3 of 5" names.                      |
| 3   | User control and freedom | Deselect "Other", clear rating, **clear an optional `choice`** (native radios cannot be unset → button), remove file. |
| 4   | Consistency              | One error pattern for every field; D/M/Y in both languages; one control style.                                        |
| 5   | Error prevention         | Format and limit hints, `accept` on the picker, refusals before upload, no auto-advance, no silent cut.               |
| 6   | Recognition over recall  | Visible part labels and a persistent hint in the date entry; limits shown up front.                                   |
| 7   | Flexibility              | Full keyboard; Thai or ASCII digits; label click focuses the first control.                                           |
| 8   | Minimalist design        | Hints and counters only when a limit exists; no empty help/error elements.                                            |
| 9   | Recover from errors      | Summary with links, specific messages, BE example "2569", failed upload tells how to retry.                           |
| 10  | Help                     | Admin help text under the label; format hints.                                                                        |

Expected findings: (a) **native `<select>` clips a very long selected option** on narrow screens
(R16 tension) → keep native for accessibility; option list is the platform's; **accepted by the
owner 2026-12-06**; long-option forms can use `choice`; (b) **file refusals are transient** (cleared on
next pick) → acceptable, the picked list stays; (c) **two-digit years in Gregorian forms** (`26`
→ year 0026) are valid by spec → the hint shows a 4-digit example.

## Files to touch

**packages/renderer**

- `package.json` — peers (`react`, `@songnoi/schema`), dev deps, `build` (tsdown + Tailwind CLI),
  `test:browser`, exports `./styles.css`.
- `tsdown.config.ts` — `"use client"` output banner.
- `vitest.config.ts` — Node project `test/node/**`; `vitest.browser.config.ts` — Chromium project.
- `turbo.json` — `test:browser` depends on `^build`.
- `src/index.ts`, `src/api.ts` — entry and public API.
- `src/core/{define-field-ui,registry,texts}.ts`, `src/core/{form-renderer,field-settings}.tsx`.
- `src/messages/{en,th}.ts` — shipped texts.
- `src/fields/{text,textarea,number,rating,choice,dropdown,checkbox,date,file}.tsx`,
  `src/fields/index.ts`, `src/fields/shared/{controls,options,text,numeric-setting,settings}.tsx`,
  `src/fields/shared/{number-input,date-input}.ts`.
- `src/styles.css` — Tailwind entry.
- `test/node/{dist,public-api,messages,format,number-input,date-input}.test.ts` (`dist.test.ts`
  moves here and drops `VERSION`).
- `test/browser/{render-helper.tsx,form-renderer,plugin-field,text,number-rating,options,date,
file,settings,a11y}.test.tsx` (helper not a test).
- `test/types/define-field-ui.test-d.ts`; `test/fixtures/{plugin-field.tsx,schemas.ts}`.

**Repo**

- `eslint.config.mjs` — renderer rules: `src/fields/**` imports only `../api`, `./shared/*`,
  React, `@songnoi/schema` (AC2); no `@songnoi/web` / `apps/web` imports (AC26); no `fetch`,
  `XMLHttpRequest`, `WebSocket` globals and no `dangerouslySetInnerHTML` in `src/`; explicit-locale
  `Intl` selectors; banned truncation class names.
- `.changeset/<name>.md` — `@songnoi/renderer` minor (added with the first code commit, extended
  as needed).
- `pnpm-lock.yaml` — new dev dependencies.

**apps/web**

- `next.config.ts` — phase function, dev-only `pageExtensions`.
- `src/app/(respond)/dev/renderer/{page.dev.tsx,renderer-demo.tsx,fixtures.ts}` — dev page.
- `messages/{en,th}.json` — `dev.*` keys.
- `playwright.config.ts` — `dev` project + second web server.
- `e2e/renderer-dev-page.spec.ts` — AC22, AC24, AC25, AC27, AC16 axe part.
- `e2e/smoke.spec.ts` — `/dev/renderer` answers 404 in the production build.
- `package.json` — `@axe-core/playwright`.

**Docs (this step)**

- `docs/adr/0003-i18n.md` — amended (renderer-owned texts, `dev.*`).
- `docs/adr/0013-renderer-styling-and-package-shape.md` — new, Accepted on plan approval.

## Order

Each step is a commit (or two) with its tests first; every commit touching the renderer carries
the changeset. Estimate: **37 tasks**, inside ADR 0006's 40.

1. **Package shape** (3 tasks): deps, configs, tsdown banner, Tailwind build, exports, dist test
   moved and extended, lint rules, changeset. `pnpm build && pnpm test` green with the placeholder
   replaced by an empty `api.ts`.
2. **Texts** (2): `en`/`th` tables (issue codes first), `createTranslator`; parity and format
   tests (AC7, AC21 parity part).
3. **Binding and registry** (3): `defineFieldUI`, types, `createFieldUIRegistry`; type tests
   (AC1), duplicate test (AC3), public-API pin (grows with each step).
4. **`<FormRenderer>` core** (6): structure and plain text (AC5); answer building and submit
   contract with a fixture text-like plugin (AC6, AC2 render/submit part); timing (AC8); summary
   (AC9); busy (AC10); unsupported + boundary (AC4); schema change (AC28); `locale` chrome (AC21).
5. **text / textarea** (2): AC11.
6. **number + rating** (3): AC12, AC13.
7. **Option fields** (3): shared options part, three bindings, "Other", clear: AC14.
8. **Date** (3): `date-input.ts` units, the part, keyboard test (AC15, AC16 component part).
9. **File** (3): AC17, AC18.
10. **Settings** (4): `<FieldSettings>` + `parseConfig`, numeric control, nine panels, option
    editor (AC19, AC20).
11. **Component a11y sweep** (1): AC23 for every part and panel.
12. **Dev page and e2e** (3): next config, page + demo + fixtures + `dev.*` keys, Playwright `dev`
    project, axe/keyboard/focus/line-height/no-truncation/same-origin/404 (AC16 axe, AC22, AC24,
    AC25, AC27).

**Slice fallback (spec Flag 6, unchanged):** if `/tasks` exceeds 40, **002a** = steps 1–6, the
Settings of text, textarea, number and rating, and steps 11–12 for those types (R1–R10,
R15–R20); **002b** = steps 7–9 with their Settings, a11y and dev-page coverage (R11–R14).

## Risks

| Risk                                                                             | Detection / limit                                                                                                                                        |
| -------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Custom date entry is less accessible than a native picker (Flag 5)               | AC16 keyboard-only + describedby + live error tests in `en`/`th`; axe on the date fields; manual NVDA/VoiceOver/TalkBack pass before `v0.1.0-alpha.1`.   |
| Many live regions announce at once after a failed submit                         | Focus goes to the summary; noted for the manual screen-reader pass; fix by suppressing field announcements on submit if testers report noise.            |
| `"use client"` banner dropped by the bundler                                     | Dist test asserts the first line of `dist/index.js`.                                                                                                     |
| Prefixed Tailwind build differs from expectations (layers, prefix on theme vars) | Dist test: no preflight selector; AC22 and axe contrast on the dev page run against the real `styles.css`.                                               |
| `next dev` and the standalone build share `.next`                                | Next 16 writes dev output to `.next/dev`; the e2e `dev` project starts after `pnpm build` copies standalone. If flaky, run the `dev` project separately. |
| `next dev` first compile is slow in CI                                           | 120 s server timeout, `dev` project tests share one page load per locale.                                                                                |
| Native `<select>` clips long selected text (R16)                                 | Nielsen finding (a); owner decides.                                                                                                                      |
| Local-time behaviour differs across browsers for DST gaps                        | Spec accepts platform resolution; tests pin `Asia/Bangkok` (no DST).                                                                                     |
| Firefox/Safari not proven (as 001)                                               | Residual risk; manual release check.                                                                                                                     |
| Plugin `Render` with portals reports blur wrongly                                | `onBlur` prop lets it report explicitly; documented on `RenderProps`.                                                                                    |
| A schema contract bug appears                                                    | Stop; open a bug item with a failing test (ADR 0006). `git diff` check keeps `packages/schema` unchanged.                                                |

## Proof

| AC   | Proof                                                                                                                                                                                                                                                                                                   |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AC1  | `test/types/define-field-ui.test-d.ts` (`pnpm typecheck`)                                                                                                                                                                                                                                               |
| AC2  | `test/browser/plugin-field.test.tsx` (fixture field via `defineField` + `defineFieldUI`, registered next to built-ins, renders, validates, submits); eslint rule on `src/fields/**` (`pnpm lint`)                                                                                                       |
| AC3  | `test/node/public-api.test.ts` registry case (throws `FieldDefinitionError`, `duplicate_field_type {type}`, message has no display text)                                                                                                                                                                |
| AC4  | `test/browser/form-renderer.test.tsx` "unsupported" + "throwing Render" (notice with label, `console.warn` spy, submit blocked, summary link focuses notice)                                                                                                                                            |
| AC5  | `form-renderer.test.tsx` "structure" (order, line breaks, required text; injection string renders literally, no `b`/`img` element)                                                                                                                                                                      |
| AC6  | `form-renderer.test.tsx` "submit contract" (output equals `validateResponse`; invalid never calls; `fetch` / `XMLHttpRequest.prototype.open` spies untouched); lint bans the globals                                                                                                                    |
| AC7  | `test/node/messages.test.ts` (every `issueSchema` option code, sample params, no `{`, `}` or `#` left, en and th)                                                                                                                                                                                       |
| AC8  | `form-renderer.test.tsx` "error timing"                                                                                                                                                                                                                                                                 |
| AC9  | `form-renderer.test.tsx` "error summary"                                                                                                                                                                                                                                                                |
| AC10 | `form-renderer.test.tsx` "busy submit" (pending promise, second submit, rejection keeps values)                                                                                                                                                                                                         |
| AC11 | `test/browser/text.test.tsx`                                                                                                                                                                                                                                                                            |
| AC12 | `test/node/number-input.test.ts` (conversions) + `test/browser/number-rating.test.tsx` (omitted when empty, `not_integer`, `invalid` shown)                                                                                                                                                             |
| AC13 | `number-rating.test.tsx` rating cases                                                                                                                                                                                                                                                                   |
| AC14 | `test/browser/options.test.tsx`                                                                                                                                                                                                                                                                         |
| AC15 | `test/node/date-input.test.ts` (BE/Gregorian, Thai digits, `be_year`, range) + `test/browser/date.test.tsx` (submits; `includeTime` in `Asia/Bangkok` → `2026-11-04T10:30:00.000Z`)                                                                                                                     |
| AC16 | `date.test.tsx` keyboard-only entry in `en` and `th`, hint in accessible description, error announced and tied; `e2e/renderer-dev-page.spec.ts` axe scoped to the date fields in `en` and `th`                                                                                                          |
| AC17 | `test/browser/file.test.tsx` (fake `upload`, order, remove, refusals before upload, rejection, pending blocks submit)                                                                                                                                                                                   |
| AC18 | `file.test.tsx` "no upload"                                                                                                                                                                                                                                                                             |
| AC19 | `test/browser/settings.test.tsx` (controls per type = config keys; every emitted config equals its core parse; `invalid_range` shown, nothing emitted; 2 MB → 2000000; empty optional numeric → key omitted; changing the `config` prop from outside or switching field resets draft and clears issues) |
| AC20 | `settings.test.tsx` option editor (new ID passes `idSchema`, unique; rename/keyboard reorder/remove keep other IDs)                                                                                                                                                                                     |
| AC21 | `messages.test.ts` (parity, no empty text, override replaces exactly one key, other-locale/unknown keys ignored) + `form-renderer.test.tsx` `locale="th"` chrome                                                                                                                                        |
| AC22 | `renderer-dev-page.spec.ts` "typography" (computed line-height = 1.75 × font-size for every text element under `[data-songnoi]`; no `text-overflow: ellipsis` / `nowrap`; long Thai label wraps)                                                                                                        |
| AC23 | `test/browser/a11y.test.tsx` (each part and panel: exact accessible name equal to the label text, no required marker; description, invalid and required states)                                                                                                                                         |
| AC24 | `renderer-dev-page.spec.ts` "axe" (en, th; form and Settings), "keyboard-only fill and submit", "focus indicator" (outline or box-shadow on every focused control)                                                                                                                                      |
| AC25 | `renderer-dev-page.spec.ts` "renders all fields and panels, fake uploader, answers shown"; `e2e/smoke.spec.ts` "dev page is 404 in production"                                                                                                                                                          |
| AC26 | `test/node/dist.test.ts` (ESM only, React peer); eslint `apps/web` import ban (`pnpm lint`); `git diff --quiet origin/main...HEAD -- packages/schema` (converge/review); CI `changeset status`                                                                                                          |
| AC27 | `renderer-dev-page.spec.ts` same-origin request tracker (reused from `smoke.spec.ts`); `dist.test.ts` URL scan of `dist/*.js` and `dist/styles.css` (allow-list: none expected)                                                                                                                         |
| AC28 | `form-renderer.test.tsx` "schema change keeps unchanged answers"                                                                                                                                                                                                                                        |

## Complexity tracking

No principle is bent. Constitution 14 (SHOULD) is justified in the Constitution check.

## Revision 2026-12-06 (/analyze)

Corrections only; the approved design is unchanged.

- **F1** — accessible name equals the label text: own id on the text, `aria-hidden` marker outside
  it, required via `aria-required`; date parts likewise; Proof AC23 asserts the exact name.
- **F3** — unsupported fields use `input.unsupported` in the notice and the summary link.
- **F6** — empty optional numeric Settings controls omit the key; Proof AC19 extended.
- **F10** — constitution 13 PATCH is done (1.0.1).
- **N1** — `SettingsProps` takes `value: SettingsDraft<C>` and emits `onChange(candidate:
SettingsDraft<C>)`, `SettingsDraft<C> = Partial<C>`; schema's config input type is `unknown`, so
  no `z.input`. `<FieldSettings>` parses and emits the parsed C only on success.
- **N2** — draft resets when `config` changes from outside; hosts pass `key={fieldId}`; AC19 Proof
  extended.
- **N4** — `Locale`, `MessageKey`, `RendererMessages`, `MessageOverrides`, `Translator` defined in
  Texts; `src/api.ts` exports them.
- **N6** — dev warning guarded with `typeof process !== "undefined"`.
- **N8** — task estimate 37. **N11** — array params use `Intl.ListFormat` conjunction.
- **M2/M4/M5/L3** (third `/analyze` pass, main session) — `SettingsDraft` is type-shaped only;
  draft reset compares deep-equal to the last emitted config; a local numeric parse error blocks
  emission for the whole panel; that local error uses `settings.notANumber`, not `issue.invalid`.
- **Implement (T030)** — the file field is a group named by its label; its picker button is named by
  its visible text (WCAG 2.5.3 Label in Name); required and invalid are exposed on the group. AC23
  wording updated to match.
- **Implement (T031)** — `aria-required` sits on the `role="group"` of the checkbox and file fields as
  AC23 asks, but ARIA 1.2 (and axe `aria-allowed-attr`) does not allow it on `group`: check AC24's axe run
  on the dev page; if it flags a required checkbox/file field, move it to the checkboxes / drop it and
  rely on the description. Focus outline colour is explicit (neutral-900, 17.9:1 on white).

## Exit check result (T037, 2026-12-06)

- `pnpm format:check`, `lint`, `typecheck`: green.
- `pnpm test`: schema 2573, renderer 176, web 64 passed. `pnpm test:browser`: schema 2562, renderer
  350 passed (Chromium, `Asia/Bangkok`).
- `pnpm build`: green; the production build has no `/dev/renderer` route.
- Web e2e: 23 passed: `chromium` (smoke, production 404) and `dev` (all 9 fields and panels in `en`
  and `th`, fake uploader, same-origin only, axe zero violations for form, Settings and date fields,
  keyboard-only fill and submit, visible focus, Thai line height and wrapping).
- `git diff --quiet origin/main...HEAD -- packages/schema`: untouched. `changeset status`:
  `@songnoi/renderer` minor.
- `pnpm test:integration` locally: 10 of 11 passed; the existing `/api/health` "Postgres not
  reachable" case times out in this WSL host (connection to a dead port hangs). 002 touches no
  database code; CI is the arbiter.

Brief proposals for the owner (Claude never edits the brief): §5 lists 9 built-in fields (add
`file`, ADR 0011) and shows the two-call field API (`defineField` in `@songnoi/schema`, `defineFieldUI`
with `Render`/`Settings`/`Chart?` in `@songnoi/renderer`, ADR 0007); §10 MVP item 1 says 9 fields.

## Revision 2026-12-06 (/review 1)

- Required state on groups: ARIA 1.2 allows `aria-required` on `radiogroup` but not on `group`, and
  the earlier axe run never saw `aria-required="true"` because every fixture checkbox and file field
  was optional. Checkbox and file groups now carry the required text (with an id) in their
  `aria-describedby`; the dev-page fixtures get one required checkbox and one required file field.
  AC23 wording updated. Tasks T038–T040.
- File size unit: the refusal message uses 1 MB = 1,000,000 bytes, matching the Settings panel (R14).
- Result (T040): renderer browser 351 and node 176 tests pass; the web e2e `dev` project passes
  20/20, with axe now covering the required checkbox and file groups in `en` and `th`.
