import AxeBuilder from "@axe-core/playwright"
import type { Locator, Page } from "@playwright/test"
import en from "../messages/en.json" with { type: "json" }
import { expect, test } from "./fixtures"
import { trackThirdPartyRequests } from "./same-origin"

// Serial admin flow on the fresh `songnoi_e2e` instance (global setup empties it). Block order is
// fixed (tasks T014): (1) axe on /sign-up before any owner exists (T023), (2) onboarding (T014),
// then the rest (T023, T034). Each test has its own rate-limit bucket (fixtures.ts) and makes at
// most 3 auth posts.
test.describe.configure({ mode: "serial" })

/** An `en` message by dotted key; a missing key fails loudly with its path. */
function msg(key: string): string {
  const found = key
    .split(".")
    .reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], en)
  if (typeof found !== "string") throw new Error(`Missing en message: ${key}`)
  return found
}

const OWNER = {
  name: "สมหญิง เจ้าของ",
  email: "owner@example.com",
  password: "correct-horse-battery",
}

const form = (page: Page) =>
  page.locator("form").filter({ has: page.locator('input[type="password"]') })
const nameInput = (page: Page) =>
  form(page).locator('input:not([type="email"]):not([type="password"]):not([type="hidden"])')
const emailInput = (page: Page) => form(page).locator('input[type="email"]')
const passwordInput = (page: Page) => form(page).locator('input[type="password"]')
const submit = (page: Page) => form(page).locator('button[type="submit"]')

/** The field is marked invalid and its `aria-describedby` points at a visible, non-empty message. */
async function expectFieldError(page: Page, field: Locator) {
  await expect(field).toHaveAttribute("aria-invalid", "true")
  const ids = (await field.getAttribute("aria-describedby"))?.split(/\s+/).filter(Boolean) ?? []
  expect(ids.length, "aria-describedby").toBeGreaterThan(0)
  const texts = await Promise.all(ids.map((id) => page.locator(`[id="${id}"]`).innerText()))
  expect(texts.join(" ").trim(), "error text tied to the field").not.toBe("")
  await expect(page.getByRole("alert").first()).not.toBeEmpty()
}

async function expectNoAxeViolations(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze()
  expect(
    violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`),
  ).toEqual([])
}

async function switchToThai(page: Page) {
  await page.getByRole("combobox", { name: msg("common.language") }).selectOption("th")
  await expect(page.locator("html")).toHaveAttribute("lang", "th")
}

test("T023 AC20: the sign-up page has no axe violations in en and th (before any owner)", async ({
  page,
}) => {
  await page.goto("/sign-up")
  await expect(page).toHaveURL(/\/sign-up$/)
  await expect(page.locator("html")).toHaveAttribute("lang", "en")
  await expect(passwordInput(page)).toBeVisible()
  await expectNoAxeViolations(page)

  await switchToThai(page)
  await expect(passwordInput(page)).toBeVisible()
  await expectNoAxeViolations(page)
})

test("T014 AC4: onboarding — sign up with client-side checks, sign out, sign in, sign-up closed", async ({
  page,
  baseURL,
}) => {
  const offenders = trackThirdPartyRequests(page, baseURL)
  let signUpPosts = 0
  await page.route("**/api/auth/admin/sign-up/email", async (route) => {
    signUpPosts += 1
    await route.continue()
  })

  // A fresh instance sends visitors to sign-up.
  await page.goto("/")
  await expect(page).toHaveURL(/\/sign-up$/)
  for (const field of [nameInput(page), emailInput(page), passwordInput(page)]) {
    await expect(field).toHaveAccessibleName(/\S/)
  }

  const fill = async (body: typeof OWNER) => {
    await nameInput(page).fill(body.name)
    await emailInput(page).fill(body.email)
    await passwordInput(page).fill(body.password)
    await submit(page).click()
  }

  // Each invalid input shows a message and never reaches the server (R1).
  await fill({ ...OWNER, name: "   " })
  await expectFieldError(page, nameInput(page))
  await fill({ ...OWNER, email: "not-an-email" })
  await expectFieldError(page, emailInput(page))
  await fill({ ...OWNER, password: "a".repeat(7) })
  await expectFieldError(page, passwordInput(page))
  expect(signUpPosts, "invalid sign-ups sent to the server").toBe(0)
  await expect(page).toHaveURL(/\/sign-up$/)

  // A valid sign-up reaches the server once and lands signed in on the empty form list.
  await fill(OWNER)
  await expect(page).toHaveURL(new URL("/", baseURL).toString())
  expect(signUpPosts).toBe(1)
  await expect(page.getByText(msg("admin.forms.empty.title"))).toBeVisible()
  const signOut = page.getByRole("button", { name: msg("admin.auth.signOut.button") })
  await expect(signOut).toBeVisible()

  // Sign out, then sign in again.
  await signOut.click()
  await expect(page).toHaveURL(/\/sign-in$/)
  await emailInput(page).fill(OWNER.email)
  await passwordInput(page).fill(OWNER.password)
  await submit(page).click()
  await expect(page).toHaveURL(new URL("/", baseURL).toString())
  await expect(page.getByRole("button", { name: msg("admin.auth.signOut.button") })).toBeVisible()

  // Signed in, /sign-up goes home; signed out, it leads to sign-in now that an owner exists (R3).
  await page.goto("/sign-up")
  await expect(page).toHaveURL(new URL("/", baseURL).toString())
  await page.context().clearCookies()
  await page.goto("/sign-up")
  await expect(page).toHaveURL(/\/sign-in$/)
  expect(signUpPosts, "no sign-up after the owner exists").toBe(1)
  expect(offenders, "third-party requests").toEqual([])
})
