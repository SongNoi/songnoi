---
"@songnoi/renderer": minor
---

First release of the form renderer: `defineFieldUI` and `createFieldUIRegistry` bind a field's UI
to its `@songnoi/schema` core; `builtInFieldUIs` renders and configures all 9 built-in fields;
`<FormRenderer>` validates in the browser with the core schemas and calls `onSubmit` with the
normalised answers; `<FieldSettings>` edits a field's config. Ships its own `en`/`th` texts (host
overrides), a Buddhist Era date entry for Thai forms, and a prebuilt
`@songnoi/renderer/styles.css` (prefixed, no preflight). ESM only, with a `"use client"` entry;
`react` and `@songnoi/schema` are peer dependencies.
