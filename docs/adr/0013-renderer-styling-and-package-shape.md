# ADR 0013 — Renderer styling, UI primitives and package shape

Status: Accepted · Date: 2026-12-06 ·
Work item: `002-renderer` (read by `004`, `005`, `006`, `008`, the Phase 2 embed)

## Context

`@songnoi/renderer` is published to npm and must render styled forms in hosts outside this repo
(brief §4 "usable standalone", §8 embed), with no CDN or remote asset (constitution 3). Brief §3
picks shadcn/ui + Tailwind. shadcn is copy-in source: its form components wrap Radix primitives
and use `clsx`, `tailwind-merge`, `class-variance-authority` and `lucide-react`. Styles written
as Tailwind classes only exist once some Tailwind build scans them. The host may run Tailwind v4
(the web app), another Tailwind setup, or no Tailwind at all (an embedding site). Every renderer
component is interactive, and Next.js needs a `"use client"` boundary to mount it from a Server
Component. Spec `002` intent open question 1 asks how styles reach consumers.

## Decision

1. **Prebuilt, prefixed CSS.** Components carry Tailwind v4 utility classes with the prefix `sn`
   (`sn:flex`, `sn:focus-visible:outline-2`). The package build compiles them with the Tailwind
   CLI into `dist/styles.css` (theme + utilities, **no preflight**), exported as
   `@songnoi/renderer/styles.css`. A host imports that one file; it needs no Tailwind of its own,
   no `@source` scanning of `node_modules` and no network. The CSS uses Tailwind's layer names,
   so in a Tailwind host it lands in the host's `utilities` layer above the host's preflight;
   the prefix keeps renderer classes and host classes from colliding.
2. **shadcn look on native elements; no Radix.** Controls are native `input`, `textarea`,
   `select`, radio and checkbox elements and `button`s, styled with shadcn's new-york recipes
   (neutral palette, `ring` focus, `rounded-md` borders). Icons (star, heart) are two inline SVG
   paths. No runtime dependency besides the peers below. Native elements bring keyboard
   behaviour, form semantics and mobile pickers that WCAG 2.1 AA needs, with less code to prove.
3. **Fonts and colours come from the host.** The renderer inherits `font-family` (it loads no
   font) and sets `line-height: 1.75` on its root and form controls (Thai typography, ADR 0003).
   Per-form themes are Phase 2 (ADR 0006) and out of scope.
4. **One client entry.** The bundle starts with `"use client"` (tsdown output banner), so a Server
   Component may render `<FormRenderer>` and pass a Server Action as `onSubmit`. Registries hold
   components, so hosts build them in client modules. Pure modules (messages, formatting, input
   parsing) use no browser API and are unit-tested in Node.
5. **Peers.** `react` (`^19`) and `@songnoi/schema` are peer dependencies, so host, renderer and
   plugins share one schema copy (the same reason as Zod in ADR 0012 decision 6).

## Consequences

- One CSS file of known size; a host that wants another look overrides `sn:` classes or waits
  for Phase 2 themes. Class names are internal, not a public contract.
- The Tailwind CLI becomes a dev dependency of the package (build only).
- No Radix means the renderer owns focus and ARIA for its few composite widgets (rating, file
  list, option move controls); component tests and axe prove them (spec `002` R17).
- A native `<select>` shows the selected option on one line; a very long option label can be
  clipped in its closed state on narrow screens (spec `002` R16 tension, plan Risks).
- The future shadcn registry (Phase 3) can still ship community fields as shadcn-style source;
  it binds through the same public `defineFieldUI`.
- Moving to unprefixed classes, Radix primitives or source-copy distribution later is possible
  but changes every component; hence this ADR.

## Change log

- 2026-12-06 — first version, Proposed (`002-renderer` `/impl-plan`).
- 2026-12-06 — accepted: owner approved `002-renderer/plan.md`.
