# 002 — Renderer: `defineFieldUI`, 9 field UIs and `<FormRenderer>`

Roadmap: brief §10 MVP, ADR 0006 milestone M1 (`v0.1.0-alpha.1`), item 002 (depends on 001,
done). Binding shape: ADR 0007. Decisions marked * were answered by the owner on 2026-12-06.

## Problem

- `@songnoi/schema` can describe and validate a form (001), but nothing renders it. The Builder
  (004), the respond flow (005) and analytics (008) all need a UI binding that does not exist.
- ADR 0007 splits the field core (headless) from its UI (`Render`, `Settings`). No
  `defineFieldUI`, UI registry or `<FormRenderer>` exists, so "built-ins are plugins" (brief §2)
  is unproven on the React side.
- Input handling that 001 deliberately pushed here is undecided: Thai digits and grouping in
  numbers, date-time offsets, the grapheme counter, mapping Issue codes to Thai/English text, and
  Thai typography.

## Outcome

- `@songnoi/renderer` exports:
  - `defineFieldUI(fieldDefinition, { Render, Settings })`, props typed from the core's inferred
    config and answer types;
  - a public `createFieldUIRegistry([...bindings])`; built-ins register exactly like a plugin,
    proven by a fixture third-party binding test;
  - `Render` and `Settings` for all 9 built-ins in `packages/renderer/src/fields/<type>.tsx`;
  - `<FormRenderer>`: renders a parsed Form Schema, validates in the browser with
    `validateResponse` from `@songnoi/schema`, counts characters with `countGraphemes`, maps
    Issue codes and params to text, and calls `onSubmit(answers)` with the normalised answers.
    No server call.
- Exit check (ADR 0006): a dev-only page in `apps/web` renders a fixture schema with every field in
  `en` and `th`; component tests per field; the axe check passes.
- Seams left open: `Chart` is optional on `defineFieldUI` and added by 008. 004 consumes `Settings`
  and `<FormRenderer>` (preview). 005 wires `onSubmit` to a Server Action that re-validates.
  006 supplies the real upload function.

## Users

- **Respondents (primary)**: fill the form through `<FormRenderer>` on a phone or desktop, in Thai
  or English, with screen readers and keyboard only.
- **Admins (indirect)**: `Settings` panels are what they use to configure each field in 004.
  They edit only the type-specific config; label, help and required belong to 004.
- **Developers / plugin authors**: bind their own field with `defineFieldUI`. Built-ins have no
  private hooks.
- No auth or route surface here, so the two-world rule (brief §2) is not exercised.

## Constraints

- Constitution 1, 2 (built-ins use the public API), 3 (no CDN, remote fonts or telemetry at
  runtime; Kanit is bundled in `apps/web`), 7 (no Chart, Builder, conditional logic or theme), 11
  (tests first; axe), 12, 13 (no hard-coded user text), 14, 15.
- Constitution 14: the renderer is interactive, so its components are `"use client"`. Keep that to
  the interactive leaves and keep schema parsing and message tables free of browser APIs.
- ADR 0004: ESM-only, React as a peer dependency, built with tsdown, Changesets. Every change to
  `@songnoi/renderer` needs a changeset.
- shadcn/ui + Tailwind (brief §3). The renderer is usable standalone (brief §4, §8), so it must not
  import from `apps/web`.
- `@songnoi/schema` stays unchanged. A contract bug found here becomes its own bug item with a
  failing test first (ADR 0006 Consequences).
- Decisions*:
  1. **File field, both halves.** Settings edit `maxFiles`, `maxSize`, `allowedTypes`. Render shows
     a picker and the chosen files. Upload is an `upload` function passed in by the host (006
     supplies it). Without it the field shows an "unavailable" message. The dev page uses a fake
     in-memory uploader. ADR 0011 is still Proposed; 002 builds on it as 001 did (known gap).
  2. **UI texts.** The renderer package ships its own `en` and `th` texts, with a key-parity test
     like `apps/web`'s. The host can override any text. ADR 0003 says errors map to
     `apps/web/messages/{en,th}.json`, so it needs an amendment.
  3. **Date.** A custom date input that shows and accepts Buddhist Era years when the form
     language is Thai, and Gregorian years otherwise. The stored value is always Gregorian
     (BE − 543). It must meet WCAG 2.1 AA: a label, full keyboard use, a clear format hint and
     announced errors; the plan proves this with keyboard-only and axe tests. A date-time has
     no offset as typed, so the renderer attaches the viewer's offset before validating (schema
     requires `Z` or `±HH:MM`).
  4. **Error timing.** Errors show on blur and on submit, then update while typing. On submit,
     focus moves to an error summary at the top that links to each invalid field.
- Labels, help and option text are rendered as plain text, never markup (001 spec security note).
- Language: UI chrome comes from a `locale` prop; the host derives it with
  `resolveRespondentLocale(meta.language)` (ADR 0003). Form content is single-language plain
  strings. `Settings` panels use the admin's locale.
- Number input: the renderer converts Thai digits and grouping to JSON numbers before validating,
  because the schema refuses them (001 spec).
- Thai typography: Kanit, line-height 1.75, no truncation that splits grapheme clusters.
  WCAG 2.1 AA.
- Client validation is only a convenience; the server re-validates (005).
- Size: ADR 0006 limits are at most 20 requirements and 40 tasks. 9 fields with two parts each plus
  the binding, registry and `<FormRenderer>` may exceed that (see question 3).

## Open questions

1. How do shadcn-styled components and the Tailwind CSS reach consumers of the npm package
   (precompiled CSS, a Tailwind preset, or source copy)? The plan decides.
2. Must the dev page route be absent from production builds, and how (route guard on
   `NODE_ENV`, or excluded from the build)? Recommended: not shipped in production.
3. Item size. Only if `/spec` exceeds the limits, split into `002a` (binding, registry,
   `<FormRenderer>`, scalar fields: text, textarea, number, rating, checkbox) and `002b` (choice,
   dropdown, date, file). Do not trim silently.
4. Brief gaps remain owner actions: brief §5 still lists 8 fields and the old one-call example,
   and ADR 0011 is Proposed.
5. Resolved 2026-12-06: the owner chose 1A, 2A, 3B, 4A (see decisions *). The ADR 0003
   amendment for renderer-owned texts is made in the plan.
