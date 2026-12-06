import { createElement } from "react"
import { afterEach, describe, expect, it } from "vitest"
import { cleanup, render } from "./render-helper"

// Proves the browser project runs in real Chromium with the Bangkok zone, and that the
// `createRoot` helper mounts React.
afterEach(cleanup)

describe("browser engine", () => {
  it("runs in real Chromium", () => {
    expect(navigator.userAgent).toMatch(/Chrome|HeadlessChrome/)
  })

  it("uses the Asia/Bangkok time zone from the browser context", () => {
    expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe("Asia/Bangkok")
  })

  it("uses a browser locale that is neither en nor th (tripwire)", () => {
    expect(navigator.language).toBe("de-DE")
  })

  it("mounts a React tree through the helper", () => {
    const container = render(createElement("p", null, "hello"))
    expect(container.textContent).toBe("hello")
  })
})
