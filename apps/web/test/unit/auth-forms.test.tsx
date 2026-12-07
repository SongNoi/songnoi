import { NextIntlClientProvider } from "next-intl"
import { act, type ComponentType } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, assert, describe, expect, it, vi } from "vitest"
import { userEvent } from "vitest/browser"
import en from "../../messages/en.json"
import th from "../../messages/th.json"

// R18 (T016, T017): any auth answer that is not a handled 403 / 401 / 429 / field error shows
// `admin.errors.generic`. Runs in Chromium (vitest.browser.config.ts); the server is a mocked
// `fetch` answering 500, so the forms are tested whatever client call they make.
const replace = vi.fn()
const push = vi.fn()
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push, refresh: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
}))

const { SignUpForm } = await import("@/app/(admin)/sign-up/sign-up-form")
const { SignInForm } = await import("@/app/(admin)/sign-in/sign-in-form")
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const messages = { en, th }
type Locale = keyof typeof messages

/** `admin.errors.generic` in `locale`; fails loudly while the key is missing. */
function genericText(locale: Locale): string {
  const text = (messages[locale] as { admin?: { errors?: { generic?: unknown } } }).admin?.errors
    ?.generic
  expect(typeof text, `${locale} admin.errors.generic`).toBe("string")
  return text as string
}

const mounted: { root: Root; container: HTMLElement }[] = []
function render(Form: ComponentType, locale: Locale): HTMLElement {
  const container = document.createElement("div")
  document.body.append(container)
  const root = createRoot(container)
  mounted.push({ root, container })
  act(() => {
    root.render(
      <NextIntlClientProvider locale={locale} messages={messages[locale]} timeZone="Asia/Bangkok">
        <Form />
      </NextIntlClientProvider>,
    )
  })
  return container
}

afterEach(() => {
  for (const { root, container } of mounted.splice(0)) {
    act(() => {
      root.unmount()
    })
    container.remove()
  }
  vi.restoreAllMocks()
  replace.mockReset()
  push.mockReset()
})

function mockServer500() {
  return vi
    .spyOn(globalThis, "fetch")
    .mockImplementation(() =>
      Promise.resolve(Response.json({ code: "INTERNAL", message: "boom" }, { status: 500 })),
    )
}

function input(container: HTMLElement, selector: string): HTMLInputElement {
  const el = container.querySelector<HTMLInputElement>(selector)
  expect(el, selector).not.toBeNull()
  assert(el) // narrows the type for the caller
  return el
}

async function submit(container: HTMLElement) {
  const button = container.querySelector<HTMLButtonElement>(
    'form button[type="submit"], form button:not([type])',
  )
  expect(button, "submit button").not.toBeNull()
  assert(button)
  await userEvent.click(button)
}

/** The request paths the form sent, e.g. `/api/auth/admin/sign-up/email`. */
const paths = (fetchSpy: ReturnType<typeof mockServer500>) =>
  fetchSpy.mock.calls.map(([target]) => {
    const url = target instanceof Request ? target.url : String(target)
    return new URL(url, location.href).pathname
  })

async function expectGenericAlert(container: HTMLElement, locale: Locale) {
  const text = genericText(locale)
  await expect
    .poll(() => [...container.querySelectorAll('[role="alert"]')].map((a) => a.textContent))
    .toContainEqual(expect.stringContaining(text))
}

describe.each<Locale>(["en", "th"])("auth forms on a server 500 (R18, %s)", (locale) => {
  it("T016 R18: the sign-up form shows admin.errors.generic and stays on the page", async () => {
    const fetchSpy = mockServer500()
    const container = render(SignUpForm, locale)
    await userEvent.fill(
      input(container, 'input:not([type="email"]):not([type="password"]):not([type="hidden"])'),
      locale === "th" ? "สมชาย ใจดี" : "Owner",
    )
    await userEvent.fill(input(container, 'input[type="email"]'), "owner@example.com")
    await userEvent.fill(input(container, 'input[type="password"]'), "correct-horse-battery")
    await submit(container)

    await expectGenericAlert(container, locale)
    expect(paths(fetchSpy)).toEqual(["/api/auth/admin/sign-up/email"])
    expect(replace).not.toHaveBeenCalled()
    expect(push).not.toHaveBeenCalled()
  })

  it("T017 R18: the sign-in form shows admin.errors.generic and stays on the page", async () => {
    const fetchSpy = mockServer500()
    const container = render(SignInForm, locale)
    await userEvent.fill(input(container, 'input[type="email"]'), "owner@example.com")
    await userEvent.fill(input(container, 'input[type="password"]'), "correct-horse-battery")
    await submit(container)

    await expectGenericAlert(container, locale)
    expect(paths(fetchSpy)).toEqual(["/api/auth/admin/sign-in/email"])
    expect(replace).not.toHaveBeenCalled()
    expect(push).not.toHaveBeenCalled()
  })
})
