import type * as React from "react"
import { createElement, type ComponentType } from "react"
import { renderToString } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"
import { schemaOf } from "../fixtures/schemas"

// Server rendering skips effects, and the warning is raised in one: run effects inline instead.
vi.mock("react", async (importOriginal) => ({
  ...(await importOriginal<typeof React>()),
  useEffect: (effect: () => void) => {
    effect()
  },
}))

// AC4: the "no usable field UI" hint is development-only. The built bundle keeps
// `process.env.NODE_ENV` as text, so a Node test can flip it (browser tests cannot: Vite inlines it).
// Turbo builds first (`test` depends on `build`).
const dist = (await import(new URL("../../dist/index.js", import.meta.url).href)) as {
  FormRenderer: ComponentType<Record<string, unknown>>
  createFieldUIRegistry: (uis: unknown[]) => unknown
}
const schema = schemaOf([{ fieldId: "bad", type: "acme/ghost", label: "Broken one" }])

function renderUnsupported() {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined)
  const html = renderToString(
    createElement(dist.FormRenderer, {
      schema,
      registry: dist.createFieldUIRegistry([]),
      onSubmit: () => undefined,
    }),
  )
  return { warn, html }
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
})

describe("AC4: unsupported-field warning", () => {
  it("warns in development, naming the type", () => {
    vi.stubEnv("NODE_ENV", "development")
    const { warn, html } = renderUnsupported()
    expect(html).toContain("Broken one")
    expect(JSON.stringify(warn.mock.calls)).toContain("acme/ghost")
  })

  it("does not warn, and still shows the notice, when NODE_ENV is production", () => {
    vi.stubEnv("NODE_ENV", "production")
    const { warn, html } = renderUnsupported()
    expect(html).toContain("Broken one")
    expect(warn).not.toHaveBeenCalled()
  })
})
