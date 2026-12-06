# 002 — Renderer: tasks

Inputs: [spec.md](./spec.md) (US1–US6, R1–R20, AC1–AC28), [plan.md](./plan.md) (approved
2026-12-06; ADR 0013 Accepted, ADR 0003 amended, constitution 1.0.1). Paths are relative to the
repo root. 37 tasks (limit 40, ADR 0006), so the Flag 6 split (002a/002b) is not needed.

Conventions for every task:

- A test task is written first and must fail for the right reason before the implementation task
  after it. It names the criterion it proves.
- Renderer tests: Node in `test/node/**` (`pnpm test`), Chromium in `test/browser/**`
  (`pnpm test:browser`, timezone `Asia/Bangkok`, browser locale `de-DE` as a tripwire).
- Built-in parts in `src/fields/**` import only `src/api.ts`, `./shared/*`, React and
  `@songnoi/schema` (constitution 2, ESLint from T002).
- Every task that adds a runtime export extends the pinned list in `test/node/public-api.test.ts`
  in the same commit, so edits to `src/api.ts`, `src/fields/index.ts` and that test are sequential.
- `defineFieldUI` requires `Settings`. Until US4 each built-in binding gets a `() => null`
  placeholder, replaced by T027–T029.
- Every commit touching the renderer keeps the T005 changeset valid. `@songnoi/schema` is never
  edited. If the build diverges from `plan.md` or this file, update them in the same commit
  (constitution 18).
- Each phase ends green on `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`,
  `pnpm test:browser`.

## Phase 1 — Setup

- [x] T001 Add the renderer's tooling: peer dependencies `react` and `@songnoi/schema` (plus `workspace:*` dev dependency), dev dependencies `react-dom`, `@vitest/browser-playwright`, `playwright` (versions as in `packages/schema`), `tailwindcss` and `@tailwindcss/cli` 4.3.4; scripts `test:browser` and `build` (tsdown then Tailwind CLI); Node and Chromium Vitest projects; `test:browser` depends on `^build`; `createRoot` render helper; `engine.test.ts` proves real Chromium and the `Asia/Bangkok` zone. If browser mode cannot run, STOP and update `plan.md` first (proves AC: AC26, tooling part) — `packages/renderer/package.json`, `packages/renderer/vitest.config.ts`, `packages/renderer/vitest.browser.config.ts`, `packages/renderer/turbo.json`, `packages/renderer/test/browser/render-helper.tsx`, `packages/renderer/test/browser/engine.test.ts`, `pnpm-lock.yaml`
- [x] T002 [P] Add the renderer lint rules for `packages/renderer/src/**`: built-in field files may import the public API only (`../api` from `src/fields/*`, `../../api` from `src/fields/shared/*`), plus React and `@songnoi/schema` (proves AC: AC2, lint part); no imports from `apps/web` or `@songnoi/web` (proves AC: AC26, boundary part); ban `fetch`, `XMLHttpRequest`, `WebSocket` and `dangerouslySetInnerHTML` (proves AC: AC6, no-network part; AC5, no-markup part); explicit-locale `Intl` selectors; ban the class names `truncate`, `line-clamp`, `text-ellipsis`, `whitespace-nowrap` (supports AC22) — `eslint.config.mjs`
- [x] T003 Move `test/dist.test.ts` to `test/node/dist.test.ts`, drop `VERSION`, and assert: ESM only, React and `@songnoi/schema` are peers, first line of `dist/index.js` is `"use client"`, `dist/styles.css` exists without a preflight selector, no `http(s)` URL in `dist/*.js` or `dist/styles.css` outside an empty allow-list (proves AC: AC26, ESM and peer part; AC27, URL-scan part) — `packages/renderer/test/node/dist.test.ts`
- [x] T004 Make T003 pass: tsdown `"use client"` banner, `src/styles.css` (Tailwind with `prefix(sn)`, no preflight, `[data-songnoi]` base rule with `line-height: 1.75`), `./styles.css` in the exports map, empty `src/api.ts`, `src/index.ts` re-exporting it, placeholder removed (ADR 0013) — `packages/renderer/tsdown.config.ts`, `packages/renderer/src/styles.css`, `packages/renderer/src/api.ts`, `packages/renderer/src/index.ts`, `packages/renderer/package.json`
- [x] T005 [P] Add the changeset for `@songnoi/renderer` (minor, ADR 0004) (proves AC: AC26, changeset part) — `.changeset/renderer-first-release.md`

## Phase 2 — Foundational

- [x] T006 Write the text tests: `en` and `th` have identical keys (including `input.be_year`) and no empty text; every code of `issueSchema` maps to a non-empty message in both locales with sample params filled and no `{`, `}` or `#` left (proves AC: AC7); a host override replaces exactly one key, and unknown or other-locale keys are ignored (proves AC: AC21, parity and override part); the formatter covers `{name}`, plural with `#`, ASCII digits in both locales, and `t.issue(issue)` — `packages/renderer/test/node/messages.test.ts`, `packages/renderer/test/node/format.test.ts`
- [x] T007 Implement `Locale`, `MessageKey`, `RendererMessages`, `MessageOverrides`, `Translator`, `createTranslator` (substitution, one plural construct, `Intl.NumberFormat` with `numberingSystem: "latn"`), and the `en` and `th` tables (about 95 keys: `form.*`, `issue.*` for all codes, `input.*`, `field.*`, `settings.*`; `th` typed `Record<MessageKey, string>`); export the public types from `api.ts` and pin them (R6, R15) — `packages/renderer/src/core/texts.ts`, `packages/renderer/src/messages/en.ts`, `packages/renderer/src/messages/th.ts`, `packages/renderer/src/api.ts`, `packages/renderer/test/node/public-api.test.ts`

## Phase 3 — Bind a field UI through the public API (P1)

Goal (US1): a binding is typed from its core and registered through the public calls. A mismatch
fails to compile and a repeated type is refused. The render, validate and submit half of AC2 is
proven in T010, which needs `<FormRenderer>`.

- [x] T008 [US1] Write the type tests: `@ts-expect-error` on a `Render` or `Settings` expecting another config or answer type; matching bindings compile with and without `Chart`; `expectTypeOf` on the `RenderProps` of a rating-like fixture (proves AC: AC1). Write the registry test: two bindings of one `type` throw `FieldDefinitionError` with `duplicate_field_type {type}` and a code-only message (proves AC: AC3). Pin the runtime exports `defineFieldUI` and `createFieldUIRegistry` — `packages/renderer/test/types/define-field-ui.test-d.ts`, `packages/renderer/test/node/public-api.test.ts`
- [x] T009 [US1] Implement `defineFieldUI` (generic over `D extends FieldDefinition`, parts as properties, frozen result), `FieldUIBinding` (bivariant part types), `RenderProps`, `SettingsProps`, `SettingsDraft`, `ChartProps`, `Upload`, `InputErrorKey`, and `createFieldUIRegistry` (`get`, `types`, `fields` from `createFieldRegistry`); export from `api.ts` (`VERSION` is already gone, T003/T004) (R1, R2, R20) — `packages/renderer/src/core/define-field-ui.ts`, `packages/renderer/src/core/registry.ts`, `packages/renderer/src/api.ts`

## Phase 4 — Fill in and submit a form (P1)

Goal (US2): `<FormRenderer>` renders a schema made of fixture plugin fields, shows errors at the
right time, and calls `onSubmit` once with normalised answers. No built-in field is needed.

- [x] T010 [US2] Write the fixtures (a text-like plugin through `defineField` plus `defineFieldUI`, and schemas) and the first tests. Structure: title, description with line breaks, fields in order, label, help, text required marker, and `<b>x</b><img src=x onerror=alert(1)>` shown literally with no element (proves AC: AC5). Submit contract: `onSubmit` once with output equal to `validateResponse`, never called while invalid, `fetch` and XHR spies untouched, empty schema submits `{}` (proves AC: AC6). Busy: pending promise ignores a second submit, rejection keeps values (proves AC: AC10). The plugin renders, validates and submits next to the registry (proves AC: AC2, render and submit part) — `packages/renderer/test/fixtures/plugin-field.tsx`, `packages/renderer/test/fixtures/schemas.ts`, `packages/renderer/test/browser/form-renderer.test.tsx`, `packages/renderer/test/browser/plugin-field.test.tsx`
- [x] T011 [US2] Implement `<FormRenderer>`: `<form noValidate>` with title, description, per-field label (text required marker), help, always-present live error container, `ids.describedBy` with only non-empty ids, answer building from schema fields only (empty omitted), `validateResponse` over values, submit with `onSubmit`, `aria-busy` and ignored resubmits, `locale` and `messages` props; export from `api.ts` (R4, R5, R8) — `packages/renderer/src/core/form-renderer.tsx`, `packages/renderer/src/api.ts`, `packages/renderer/test/node/public-api.test.ts`
- [x] T012 [US2] Add the error timing and summary tests. Timing: tabbing past an untouched field shows nothing, changed-then-invalid shows on blur, a shown error updates while typing, submit shows all (proves AC: AC8). Summary: failed submit focuses it, one link per invalid field in order as "label: message", a link focuses the first input, a set-level issue appears in the summary as text without a link, a valid submit removes it (proves AC: AC9) — `packages/renderer/test/browser/form-renderer.test.tsx`
- [x] T013 [US2] Implement the dirty and shown sets, blur at the field wrapper, the error summary (heading with count, links, set-level issues without link) and focus moves; make `inputError` from a part override the issue (R7) — `packages/renderer/src/core/form-renderer.tsx`
- [x] T014 [US2] Add the resilience tests. A type missing from the registry and a throwing `Render`: other fields work, the notice and the summary link show the label and the `input.unsupported` text (for both the missing binding and the throwing `Render`), `console.warn` names the type in development, nothing throws, submit is blocked, the summary link focuses the notice (proves AC: AC4). Re-render with one field dropped and one added keeps unchanged answers and raises no `unknown_field` (proves AC: AC28). `locale="th"` renders Thai chrome (proves AC: AC21, chrome part) — `packages/renderer/test/browser/form-renderer.test.tsx`
- [x] T015 [US2] Implement the unsupported-field notice, `FieldBoundary` (class component, synthetic error blocks submit), the development-only warning (guarded `typeof process !== "undefined"`), and keying by `fieldId:type` with stale-entry dropping (R3, R20) — `packages/renderer/src/core/form-renderer.tsx`

## Phase 5 — Answer every built-in field (P2)

Goal (US3): each of the 9 built-ins is answerable and normalised. Each implementation task adds its
bindings to `builtInFieldUIs` and the public-API pin.

- [x] T016 [P] [US3] Write the text family tests: the counter appears only with `maxLength` and counts graphemes of the trimmed text (`สวัสดี` is 4, `👨‍👩‍👧‍👦` is 1), going over is not cut and shows `too_long`, `textarea` keeps line breaks, crossing max length makes the polite live region announce it (proves AC: AC11) — `packages/renderer/test/browser/text.test.tsx`
- [x] T017 [US3] Implement the shared class recipes and the text family: `controls.tsx` (inputs, focus ring, `Icon`), `text.tsx`, `text` and `textarea` bindings, the counter with its hidden polite region, `builtInFieldUIs`, `src/index.ts` export, extend the pin (R9) — `packages/renderer/test/node/public-api.test.ts`, `packages/renderer/src/fields/shared/controls.tsx`, `packages/renderer/src/fields/shared/text.tsx`, `packages/renderer/src/fields/text.tsx`, `packages/renderer/src/fields/textarea.tsx`, `packages/renderer/src/fields/index.ts`
- [x] T018 [P] [US3] Write the number and rating tests. Conversions: `๑๒๓` is 123, `1,234.5` is 1234.5, `-๐.๕` is -0.5, `+7` is 7, `1,2`, `1e3`, `12abc`, `--1` are `invalid`, empty is omitted, `1.5` with `integer` gives `not_integer` (proves AC: AC12). Rating: `max` choices with the icon and text names, arrow keys, clear when optional, integer value (proves AC: AC13) — `packages/renderer/test/node/number-input.test.ts`, `packages/renderer/test/browser/number-rating.test.tsx`
- [x] T019 [US3] Implement `number-input.ts` (pure parser), `number.tsx` and `rating.tsx` (radiogroup of native radios, SVG star and heart, "Clear rating") , extend the pin (R10) — `packages/renderer/test/node/public-api.test.ts`, `packages/renderer/src/fields/shared/number-input.ts`, `packages/renderer/src/fields/number.tsx`, `packages/renderer/src/fields/rating.tsx`, `packages/renderer/src/fields/index.ts`
- [x] T020 [P] [US3] Write the option field tests: `choice` and `dropdown` allow one, `checkbox` several, in config order; "Other" reveals a labelled entry, blank gives `other_text_required`, deselecting drops the text; limits hint shows and `too_few` and `too_many` appear per R7; answers match `{ optionIds, other? }`; an optional `choice` can be cleared (proves AC: AC14) — `packages/renderer/test/browser/options.test.tsx`
- [x] T021 [US3] Implement `shared/options.tsx` and the `choice`, `dropdown` and `checkbox` bindings, extend the pin (R11) — `packages/renderer/test/node/public-api.test.ts`, `packages/renderer/src/fields/shared/options.tsx`, `packages/renderer/src/fields/choice.tsx`, `packages/renderer/src/fields/dropdown.tsx`, `packages/renderer/src/fields/checkbox.tsx`, `packages/renderer/src/fields/index.ts`
- [x] T022 [P] [US3] Write the date tests. Unit: BE and Gregorian conversion, Thai digits, `be_year` below 2400 BE, `31/02` and out-of-range years give `invalid_date` (proves AC: AC15, unit part). Component: `th` `4/11/2569` and `en` `4/11/2026` submit `2026-11-04`; `th` `4/11/2026` shows the BE-year message and blocks submit; `includeTime` `4/11/2569 17:30` gives `2026-11-04T10:30:00.000Z` (proves AC: AC15). Keyboard-only entry of date and time in `en` and `th`, hint in the accessible description, error announced and tied to the entry (proves AC: AC16, component part) — `packages/renderer/test/node/date-input.test.ts`, `packages/renderer/test/browser/date.test.tsx`
- [x] T023 [US3] Implement `date-input.ts` (pure conversion) and `date.tsx` (group with Day, Month, Year inputs, optional Hour and Minute, format hint, no auto-advance), extend the pin (R12) — `packages/renderer/test/node/public-api.test.ts`, `packages/renderer/src/fields/shared/date-input.ts`, `packages/renderer/src/fields/date.tsx`, `packages/renderer/src/fields/index.ts`
- [x] T024 [P] [US3] Write the file tests with a fake `upload`: each pick calls it with file and `fieldId`, IDs in pick order, remove drops the ID, picks over `maxFiles`, `maxSize` or outside `allowedTypes` are refused before upload with a message, a rejection or empty ID shows an error and adds no ID, the row shows the uploading state and submit while pending is refused (proves AC: AC17). Without `upload`: the notice shows, required blocks with `required`, optional omits the key (proves AC: AC18) — `packages/renderer/test/browser/file.test.tsx`
- [x] T025 [US3] Implement `file.tsx` (hidden input behind a visible button, parallel uploads, row states, limit checks, `upload_pending`, unavailable notice); the built-ins now all export from `builtInFieldUIs`; extend the pin (R13) — `packages/renderer/test/node/public-api.test.ts`, `packages/renderer/src/fields/file.tsx`, `packages/renderer/src/fields/index.ts`

## Phase 6 — Configure each built-in field (P2)

Goal (US4): every built-in has a `Settings` panel that emits only configs the core accepts.

- [x] T026 [US4] Write the settings tests through the public `<FieldSettings>` only. Each panel shows controls for exactly its type's config keys, and `onChange` receives only the core parse output (defaults filled); an empty optional numeric control omits its key; mapped issues are shown and nothing is emitted while the draft is invalid; `minLength` 5 with `maxLength` 3 shows the `invalid_range` message and emits nothing; file `maxSize` of 2 MB emits 2000000; unparsable text in one numeric control blocks emission for edits to other controls until fixed; a new `config` prop (not deep-equal to the last emitted) resets the draft and clears issues, while passing back a clone of the emitted config does not (proves AC: AC19). Option editor: an added option gets a new `idSchema`-valid unique ID; rename, keyboard reorder and remove never change other IDs (proves AC: AC20) — `packages/renderer/test/browser/settings.test.tsx`
- [x] T027 [US4] Implement the public `<FieldSettings binding config onChange locale messages?>` (exported from `api.ts` and pinned in the public-API test) and `parseConfig` (one-field `parseFormSchema`, prefix-stripped issues), `numeric-setting.tsx`, and the panels for `text`, `textarea`, `number`, `rating` and `date`, replacing their placeholders; export from `api.ts` (R14) — `packages/renderer/src/core/field-settings.tsx`, `packages/renderer/src/fields/shared/numeric-setting.tsx`, `packages/renderer/src/fields/text.tsx`, `packages/renderer/src/fields/textarea.tsx`, `packages/renderer/src/fields/number.tsx`, `packages/renderer/src/fields/rating.tsx`, `packages/renderer/src/fields/date.tsx`, `packages/renderer/src/api.ts`, `packages/renderer/test/node/public-api.test.ts`
- [x] T028 [US4] Implement the option editor (add with `generateId`, rename, move up and down, remove, focus handling, rows keyed by option ID) and the panels for `choice`, `dropdown` and `checkbox` (limits), replacing their placeholders (R14) — `packages/renderer/src/fields/shared/options.tsx`, `packages/renderer/src/fields/choice.tsx`, `packages/renderer/src/fields/dropdown.tsx`, `packages/renderer/src/fields/checkbox.tsx`
- [x] T029 [US4] Implement the `file` panel (`maxFiles`, `maxSize` in MB out as `Math.round(mb * 1_000_000)` bytes, `allowedTypes` as a comma list, empty omits the key), replacing its placeholder (R14) — `packages/renderer/src/fields/file.tsx`

## Phase 7 — Thai or English, keyboard or screen reader (P2)

Goal (US5): every part and panel is named, described and operable in both locales. The dev page
runs of US5 (AC22, AC24, AC16 axe) sit in Phase 8 because they need the page.

- [x] T030 [US5] Write the component accessibility sweep over every built-in `Render` and `Settings` panel in `en` and `th`: accessible name equals the label text exactly (no "(required)" marker; required is conveyed by `aria-required` or `required`; date parts are named "<label> <part>"; the group name for groups), help, hint, counter and error are in the accessible description, invalid and required states are exposed (proves AC: AC23) — `packages/renderer/test/browser/a11y.test.tsx`
- [x] T031 [US5] Fix what T030 finds and finish the typography rules: `font: inherit` for controls under `[data-songnoi]`, wrapping with `break-words`, AA colours, visible focus ring on every control (R16, R17) — `packages/renderer/src/styles.css` and any `packages/renderer/src/fields/**` file the findings name

## Phase 8 — See every field on one dev page (P3)

Goal (US6): `/dev/renderer` shows all 9 built-ins and panels in `en` and `th` in development, and
answers 404 in a production build. T033 and T036 carry the US5 e2e proofs.

- [x] T032 [US6] Write the e2e tests: the page renders all 9 fields and 9 panels as an English form and a Thai form, the fake uploader works, submitted answers show (proves AC: AC25, render part); the request tracker sees only same-origin requests (proves AC: AC27, e2e part); `/dev/renderer` answers 404 in the production build (proves AC: AC25, 404 part) — `apps/web/e2e/renderer-dev-page.spec.ts`, `apps/web/e2e/smoke.spec.ts`
- [x] T033 [US5] Write the dev page quality tests in `en` and `th`: axe (tags `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`) reports zero violations for the form, the Settings section and the date fields alone (proves AC: AC24, axe part; AC16, axe part); a keyboard-only run fills every field and submits (proves AC: AC24, keyboard part); every focused control shows a visible outline or box-shadow (proves AC: AC24, focus part); computed line height is 1.75 times font size under `[data-songnoi]`, no ellipsis or `nowrap`, a long Thai label wraps, and a Thai label with stacked marks ("ผู้ที่ตั้งใจ") has computed line height at least 1.75 times font size and no overflow clipping (proves AC: AC22) — `apps/web/e2e/renderer-dev-page.spec.ts`, `apps/web/package.json`, `pnpm-lock.yaml`
- [x] T034 [US6] Make the route dev-only: `next.config.ts` becomes a phase function adding `"dev.tsx"` to `pageExtensions` only in `PHASE_DEVELOPMENT_SERVER`; Playwright gets a `dev` project with its own `next dev --port 3101` server (120 s timeout) and the `chromium` project ignores that spec — `apps/web/next.config.ts`, `apps/web/playwright.config.ts`
- [x] T035 [US6] Build the page: a Server Component parses the `en` or `th` fixture (every built-in, with counters, "Other", checkbox limits, `includeTime`, `maxFiles: 3`) by `?locale=`, and one client leaf holds the registry from `builtInFieldUIs`, the fake in-memory uploader, `<FormRenderer>`, one `<FieldSettings>` per built-in and the last answers in an `aria-live` region; add `dev.*` keys to both message files (R18) — `apps/web/src/app/(respond)/dev/renderer/page.dev.tsx`, `apps/web/src/app/(respond)/dev/renderer/renderer-demo.tsx`, `apps/web/src/app/(respond)/dev/renderer/fixtures.ts`, `apps/web/messages/en.json`, `apps/web/messages/th.json`

## Phase 9 — Polish

- [x] T036 [P] Write the package README (R19) (import `@songnoi/renderer/styles.css`, registry and `FormRenderer` usage, `locale` and `messages`, `upload`, `Settings` is admin-only, the client-component entry) and TSDoc on `RenderProps.onBlur` (portal note) and the public exports; record any plan divergence in `plan.md` in the same commit — `packages/renderer/README.md`, `packages/renderer/src/core/define-field-ui.ts`, `docs/work/002-renderer/plan.md`
- [x] T037 Run the exit check once: `pnpm format:check`, `lint`, `typecheck`, `test`, `test:browser`, `build`, then the web e2e `chromium` and `dev` projects; confirm the dev page in `en` and `th` has zero axe violations and the keyboard-only run passes; `git diff --quiet origin/main...HEAD -- packages/schema` and `changeset status` pass (proves AC: AC26, schema and changeset part). Record the result and list brief §5 and §10 proposals for the owner — `docs/work/002-renderer/plan.md`

## Dependencies

- Phase order: 1 Setup, 2 Foundational, 3 US1, 4 US2, 5 US3, 6 US4, 7 US5, 8 US6, 9 Polish. The
  AC2 render half (T010) and AC21 chrome half (T014) wait on `<FormRenderer>`, and US5's e2e tests
  (T033) wait on the page of US6.
- T001 before T003 and T004. T003 before T004. T004 before T006 and T008 (build output and entry).
- T007 before T009 (`Translator` types) and before every part. T009 before T010.
- Edits to `src/core/form-renderer.tsx` (T011, T013, T015), `src/api.ts` and
  `src/fields/index.ts`, and `public-api.test.ts` are sequential.
- Phase 5 needs Phase 4 (`<FormRenderer>`). T017 before T019, T021, T023, T025 (shared controls,
  `builtInFieldUIs`).
- T027 needs T017, T019, T023 (the files it edits). T028 needs T021. T029 needs T025.
- T030 needs T025 and T029. T031 needs T030.
- T033 and T034 need T032's spec file. T035 needs T034, T025 and T029 (all bindings and panels).
  T033 passes only after T031 and T035.
- T036 can follow T035. T037 is last.

## Parallel opportunities

- T002 and T005 touch only their own files and need nothing earlier. T001 runs beside them.
- The test tasks T016, T018, T020, T022, T024 write separate files, depend only on Phase 4, and can
  be written at the same time. Their implementation tasks stay sequential (shared `index.ts`).
- T028 and T029 (different files) can run together after T027.
- T036 (README, TSDoc) can start once T009 exists and runs beside Phase 8.

## Review 1 (spec-reviewer, 2026-12-06)

- [x] T038 Write the failing tests for the review findings: a required checkbox group and a required file group expose "required" through their accessible description (not `aria-required`), `aria-required` stays only on `radiogroup` (proves AC: AC23); a file field with `maxSize: 2_000_000` refuses a larger file with a message whose limit is 2 MB (proves AC: AC17, R14 unit parity) — `packages/renderer/test/browser/a11y.test.tsx`, `packages/renderer/test/browser/file.test.tsx`
- [x] T039 Fix them: drop `aria-required` from the checkbox and file groups and add the required text (with an id) to the group's `aria-describedby`; use 1 MB = 1,000,000 bytes in the file refusal message; TSDoc on `upload` (the returned ID is untrusted and is validated on submit); make one checkbox and one file field `required: true` in the `en` and `th` dev-page fixtures so the e2e axe run covers them (R13, R14, R17) — `packages/renderer/src/fields/shared/options.tsx`, `packages/renderer/src/fields/file.tsx`, `packages/renderer/src/core/define-field-ui.ts`, `apps/web/src/app/(respond)/dev/renderer/fixtures.ts`
- [x] T040 Re-run the renderer unit and browser tests and the web e2e `dev` project; record the result in `plan.md` (proves AC: AC23, AC24)

## Owner follow-up (2026-12-06)

- [x] T041 Announce "required" once on checkbox and file groups: the required text referenced by the group's `aria-describedby` is `hidden` (still in the description, not readable page content), so browse mode does not read it a second time; test first in `a11y.test.tsx`, then fix (proves AC: AC23) — `packages/renderer/test/browser/a11y.test.tsx`, `packages/renderer/src/fields/shared/options.tsx`, `packages/renderer/src/fields/file.tsx`
