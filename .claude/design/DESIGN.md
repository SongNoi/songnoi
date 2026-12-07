# Design Profile: SongNoi

Component library: none; hand-written Tailwind CSS v4 components (`packages/renderer/src/fields/shared/`)
Fonts: Kanit 300/400/500/600, bundled with the app (`apps/web/src/app/fonts.ts`, SIL OFL)
Themes: light only
Source: what exists in the code (plan D3 = B); renderer decisions in ADR 0013

SongNoi is an open-source, self-hosted product, not an INT app: INT Brand Guidelines do not
apply. This profile describes what the code does today; change the code and this file together.

## หลักการ

- Plain and readable: neutral colours, one accent for errors, no decoration.
- Thai first-class: every screen works in `th` and `en` (ADR 0003), Thai never clipped.
- Self-host: no font, icon or asset CDN at runtime (constitution §3).
- The renderer (`@songnoi/renderer`) lives inside other people's pages: no preflight, every
  class prefixed `sn:`, the host owns resets (ADR 0013).

## สี

Tailwind's default palette, no custom tokens yet. On white:

| Use                      | Class                                         | Contrast                            |
| ------------------------ | --------------------------------------------- | ----------------------------------- |
| Text                     | `neutral-900`                                 | 17.9:1                              |
| Secondary text, hints    | `neutral-600` / `neutral-700`                 | 7.8:1+                              |
| Borders of inputs        | `neutral-600`; sign-in, sign-up `neutral-400` | ≥ 3:1; sign-in, sign-up 2.6:1 (gap) |
| Subtle borders, dividers | `neutral-200`–`neutral-400`                   | decorative                          |
| Error text, error border | `red-700` / `red-800`                         | 6.5:1+                              |
| Success text             | `green-800`                                   |                                     |
| Warning border           | `amber-300` / `amber-700`                     |                                     |
| Primary button           | `bg-neutral-900` + white                      |                                     |

Text needs ≥ 4.5:1 and borders and focus outlines ≥ 3:1 (WCAG 2.1 AA).

## ธีมสว่างและมืด

Light only. A dark theme is not planned before the brief asks for it.

## ตัวอักษร

- `--font-sans`: Kanit, then `ui-sans-serif, system-ui, sans-serif` (`apps/web/src/app/globals.css`).
- Mockups use Kanit (`.claude/rules/ui.md`).
- Line height: body 1.6; any Thai text (`:lang(th)`) and everything inside the renderer 1.75.
- Thai breaks at word boundaries (`word-break: normal; overflow-wrap: anywhere`); text wraps,
  never truncates mid-cluster.

## ระยะและ layout

Tailwind's default spacing scale. Inputs `px-3 py-2`, small buttons `px-3 py-1`, corners
`rounded-md`. Forms are one column.

## โครงสร้างหน้าจอ

- Admin (form creator): signed-in layout with the forms list and one page per form
  (`apps/web/src/app/(admin)/`).
- Respondent: `apps/web/src/app/(respond)/` renders the published form with `@songnoi/renderer`.
- The two worlds never share layout chrome or navigation (constitution §4).

## ข้อความ (UX writing)

All text comes from `apps/web/messages/{en,th}.json` or the renderer's own `en`/`th` tables
(ADR 0003). Thai follows `.claude/rules/ux-writing.md`; English is plain and short. Errors
say what is wrong and how to fix it, shown under the field (the renderer also lists them in an
error summary).

## ไอคอน

Inline SVG only, bundled with the code (the renderer's built-in parts keep theirs in
`fields/shared/controls.tsx`); no icon font or CDN. Every icon has a text label or `aria-label`,
or is `aria-hidden` next to visible text.

## สถานะและการตอบสนอง

- Focus: visible outline on every control. Renderer: `focusRing` (`neutral-900`; its error summary
  uses `red-700`). Admin app: the browser's default focus outline.
- Invalid: `aria-invalid`, red border and message; in the renderer focus moves to the error summary.
- Known gap: sign-in and sign-up input borders (`auth-field.tsx`, `neutral-400`, 2.6:1) are below
  3:1; use `neutral-600` when those forms move to RHF (ADR 0016). The other admin forms use
  `neutral-600` since M4.
- Pending: submit button disabled while the action runs.
- Native controls (e.g. `select`) keep the browser's own look.

## ห้าม

- No CDN fonts, icons or images at runtime.
- No hard-coded user-facing text; no colour that fails the contrast above.
- No preflight or unprefixed classes in `@songnoi/renderer`.
- No truncating Thai text (`truncate`, fixed heights that clip vowels and tone marks).
