import { expect, vi } from "vitest"
import en from "../../messages/en.json"
import th from "../../messages/th.json"
import "./env"

// Integration harness for Server Actions run outside Next (plan "Tests and tools"). Import this
// file before any app module: it mocks `next/headers` and `next-intl/server` with the mutable
// `request` state below. Note: the mocks reach app code only. Better Auth is an external
// dependency, so its `nextCookies()` plugin still sees the real `next/headers` and skips setting
// cookies outside a request scope; assert sessions in the database, not through `cookieSets`.

export const APP_URL = "http://localhost:3000"
export const ADMIN_BASE_PATH = "/api/auth/admin"
export const RESPONDENT_BASE_PATH = "/api/auth/respondent"

type Locale = "en" | "th"
interface CookieSet {
  name: string
  value: string
  options?: Record<string, unknown>
}

interface RequestState {
  cookie: string
  locale: Locale
  cookieSets: CookieSet[]
}

const state = vi.hoisted((): RequestState => ({
  /** The `Cookie` header the current "request" carries. */
  cookie: "",
  locale: "en",
  /** Every `cookies().set(…)` call, in order. */
  cookieSets: [] as CookieSet[],
}))

/** The mutable request state the mocks read (vi.hoisted values cannot be exported directly). */
export const request = state

/** Sets the next request's cookie header and locale, and clears recorded cookie writes. */
export function setRequest(next: { cookie?: string; locale?: Locale } = {}) {
  state.cookie = next.cookie ?? ""
  state.locale = next.locale ?? "en"
  state.cookieSets = []
}

const parseCookies = () =>
  state.cookie
    .split(";")
    .map((pair) => pair.trim())
    .filter(Boolean)
    .map((pair) => {
      const at = pair.indexOf("=")
      return { name: pair.slice(0, at), value: pair.slice(at + 1) }
    })

vi.mock("next/headers", () => ({
  headers: () => Promise.resolve(new Headers(state.cookie ? { cookie: state.cookie } : {})),
  cookies: () =>
    Promise.resolve({
      get: (name: string) => parseCookies().find((c) => c.name === name),
      getAll: () => parseCookies(),
      has: (name: string) => parseCookies().some((c) => c.name === name),
      set: (name: string, value: string, options?: Record<string, unknown>) => {
        state.cookieSets.push({ name, value, options })
      },
      delete: (name: string) => {
        state.cookieSets.push({ name, value: "", options: { maxAge: 0 } })
      },
    }),
}))

const messages: Record<Locale, unknown> = { en, th }

/** Looks a dotted key up in the current locale's messages; a missing key throws. */
function translate(locale: Locale, namespace: string | undefined, key: string): string {
  const path = [namespace, key].filter(Boolean).join(".")
  const found = path
    .split(".")
    .reduce<unknown>(
      (node, part) => (node as Record<string, unknown> | undefined)?.[part],
      messages[locale],
    )
  if (typeof found !== "string") throw new Error(`Missing ${locale} message: ${path}`)
  return found
}

vi.mock("next-intl/server", () => ({
  getLocale: () => Promise.resolve(state.locale),
  getTranslations: (arg?: string | { locale?: Locale; namespace?: string }) => {
    const { locale = state.locale, namespace } =
      typeof arg === "string" ? { namespace: arg } : (arg ?? {})
    return Promise.resolve((key: string) => translate(locale, namespace, key))
  },
}))

type Handler = (r: Request) => Promise<Response>

/** POSTs a JSON body to a Better Auth endpoint through its real handler. */
export function postAuth(
  handler: Handler,
  path: string,
  body: unknown,
  headers: Record<string, string> = {},
) {
  return handler(
    new Request(`${APP_URL}${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: APP_URL, ...headers },
      body: JSON.stringify(body),
    }),
  )
}

/** The `Cookie` header value for the cookies a response set. */
export const cookieOf = (res: Response) =>
  res.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ")

export const OWNER = {
  name: "Owner",
  email: "owner@example.com",
  password: "correct-horse-battery",
}

/**
 * Signs up (or signs in) through `handler` and returns the session cookie, e.g.
 * `await authCookie(adminAuth.handler, "/api/auth/admin/sign-up/email")`.
 */
export async function authCookie(
  handler: Handler,
  path: string,
  body: { email: string; password: string; name?: string } = OWNER,
) {
  const res = await postAuth(handler, path, body)
  expect(res.status, await res.clone().text()).toBe(200)
  return cookieOf(res)
}
