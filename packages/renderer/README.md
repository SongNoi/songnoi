# @songnoi/renderer

Renders a SongNoi form from its schema with shadcn/ui. ESM only. `react` (19) and
`@songnoi/schema` are peer dependencies. The package entry is a client component
(`"use client"`), so a Server Component can mount `<FormRenderer>`.

## Styles

```ts
import "@songnoi/renderer/styles.css"
```

## Registry

```ts
import { builtInFieldUIs, createFieldUIRegistry, defineFieldUI } from "@songnoi/renderer"

// A plugin binds its `defineField` definition to React parts.
const myFieldUI = defineFieldUI(myField, { Render, Settings, Chart /* optional */ })

const registry = createFieldUIRegistry([...builtInFieldUIs, myFieldUI])
```

`registry.fields` is the matching schema registry; use it with `parseFormSchema`.

## Render a form

```tsx
<FormRenderer
  schema={schema} // parsed with parseFormSchema
  registry={registry}
  locale="th" // "en" (default) or "th": chrome language
  messages={{ th: { "form.submit": "ส่งคำตอบ" } }} // optional per-locale overrides
  upload={async (file, fieldId) => fileId} // needed by file fields
  onSubmit={async (answers) => {
    /* send to your server */
  }}
/>
```

Client validation is a convenience. The server must validate the answers again.

## Field settings (admin only)

```tsx
<FieldSettings
  key={fieldId}
  binding={registry.get(type)!}
  config={config}
  onChange={setConfig}
  locale="en"
/>
```

Pass `key={fieldId}` so switching field starts fresh. `onChange` only receives configs the
schema core accepts. Do not show it to respondents.
