"use client"

import "@songnoi/renderer/styles.css"
import {
  builtInFieldUIs,
  createFieldUIRegistry,
  FieldSettings,
  FormRenderer,
  type Locale,
} from "@songnoi/renderer"
import { generateId, type FormSchema } from "@songnoi/schema"
import { useState } from "react"

interface Texts {
  title: string
  form: string
  settings: string
  answers: string
  config: string
}

const registry = createFieldUIRegistry(builtInFieldUIs)

// The in-memory uploader: nothing leaves the page. A name starting with "fail" is rejected.
async function fakeUpload(file: File): Promise<string> {
  await new Promise((resolve) => setTimeout(resolve, 20))
  if (file.name.startsWith("fail")) throw new Error("fake upload failure")
  return generateId()
}

function SettingsDemo({
  type,
  config,
  locale,
  title,
}: {
  type: string
  config: Readonly<Record<string, unknown>>
  locale: Locale
  title: string
}) {
  const [emitted, setEmitted] = useState(config)
  const binding = registry.get(type)
  if (!binding) return null
  return (
    <section>
      <h3 className="mt-6 text-lg font-medium">
        {title}: {type}
      </h3>
      <FieldSettings binding={binding} config={config} onChange={setEmitted} locale={locale} />
      <pre className="mt-2 overflow-x-auto text-xs">{JSON.stringify(emitted)}</pre>
    </section>
  )
}

export function RendererDemo({
  schema,
  locale,
  texts,
}: {
  schema: FormSchema
  locale: Locale
  texts: Texts
}) {
  const [answers, setAnswers] = useState<Record<string, unknown> | null>(null)
  return (
    <main>
      <h1 className="text-2xl font-semibold">{texts.title}</h1>
      <h2 className="mt-6 text-xl font-medium">{texts.form}</h2>
      <FormRenderer
        schema={schema}
        registry={registry}
        locale={locale}
        upload={fakeUpload}
        onSubmit={setAnswers}
      />
      <h2 className="mt-8 text-xl font-medium">{texts.answers}</h2>
      <div aria-live="polite">
        <pre className="overflow-x-auto text-sm">
          {answers ? JSON.stringify(answers, null, 2) : ""}
        </pre>
      </div>
      <h2 className="mt-8 text-xl font-medium">{texts.settings}</h2>
      {schema.fields.map((field) => (
        <SettingsDemo
          key={field.fieldId}
          type={field.type}
          config={field.config}
          locale={locale}
          title={texts.config}
        />
      ))}
    </main>
  )
}
