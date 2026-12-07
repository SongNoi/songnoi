import AxeBuilder from "@axe-core/playwright"
import type { Locator, Page } from "@playwright/test"
import { PrismaPg } from "@prisma/adapter-pg"
import { CURRENT_SCHEMA_VERSION } from "@songnoi/schema"
import en from "../messages/en.json" with { type: "json" }
import th from "../messages/th.json" with { type: "json" }
import { PrismaClient } from "../src/shared/infrastructure/generated/prisma/client"
import { expect, test } from "./fixtures"
import { trackThirdPartyRequests } from "./same-origin"

// Serial admin flow on the fresh `songnoi_e2e` instance (global setup empties it). Block order is
// fixed (tasks T014): (1) axe on /sign-up before any owner exists (T023), (2) onboarding (T014),
// then the rest (T023, T034). Each test has its own rate-limit bucket (fixtures.ts) and makes at
// most 3 auth posts.
test.describe.configure({ mode: "serial" })

/** A message by dotted key (`en` by default); a missing key fails loudly with its path. */
function msg(key: string, locale: "en" | "th" = "en"): string {
  const found = key
    .split(".")
    .reduce<unknown>(
      (node, part) => (node as Record<string, unknown> | undefined)?.[part],
      locale === "en" ? en : th,
    )
  if (typeof found !== "string") throw new Error(`Missing ${locale} message: ${key}`)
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
  // A locale switch re-renders the page; wait for the head to settle before scanning.
  await expect(page).toHaveTitle(/\S/)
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

// ── T023: after onboarding (signed-in admin pages) ──

type Locale = "en" | "th"

async function switchLocale(page: Page, from: Locale, to: Locale) {
  await page.getByRole("combobox", { name: msg("common.language", from) }).selectOption(to)
  await expect(page.locator("html")).toHaveAttribute("lang", to)
}

/** Signs in through the UI (one auth post) and lands on the form list. */
async function signIn(page: Page, baseURL: string | undefined) {
  await page.goto("/sign-in")
  await emailInput(page).fill(OWNER.email)
  await passwordInput(page).fill(OWNER.password)
  await submit(page).click()
  await expect(page).toHaveURL(new URL("/", baseURL).toString())
}

/** Presses Tab until `target` has focus: the flows below use the keyboard alone. */
async function tabTo(page: Page, target: Locator, max = 60) {
  for (let i = 0; i < max; i++) {
    if (await target.evaluate((el) => el === document.activeElement)) return
    await page.keyboard.press("Tab")
  }
  throw new Error(`Tab never reached ${target.toString()}`)
}

const createInput = (page: Page, l: Locale) =>
  page.getByRole("textbox", { name: msg("admin.forms.create.label", l) })
const renameInput = (page: Page, l: Locale) =>
  page.getByRole("textbox", { name: msg("admin.form.rename.label", l) })
const deleteTrigger = (page: Page, l: Locale) =>
  page.getByRole("button", { name: msg("admin.form.delete.open", l), exact: true })
const dialog = (page: Page) => page.getByRole("dialog")
const dialogButton = (page: Page, l: Locale, key: "confirm" | "cancel") =>
  dialog(page).getByRole("button", { name: msg(`admin.form.delete.${key}`, l), exact: true })

/** Creates a form by keyboard on the list page and lands on its form page. */
async function createByKeyboard(page: Page, l: Locale, title: string) {
  await tabTo(page, createInput(page, l))
  await page.keyboard.type(title)
  await page.keyboard.press("Enter")
  await expect(page).toHaveURL(/\/forms\/[^/]+$/)
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(title)
}

test("T023 AC20: axe on sign-in, list, form page and delete dialog (en, th); create, rename, delete by keyboard", async ({
  page,
  baseURL,
}) => {
  await page.goto("/sign-in")
  await expect(passwordInput(page)).toBeVisible()
  await expectNoAxeViolations(page)
  await switchLocale(page, "en", "th")
  await expect(passwordInput(page)).toBeVisible()
  await expectNoAxeViolations(page)
  await signIn(page, baseURL)

  // th: list, create by keyboard, form page, rename by keyboard, dialog, cancel returns focus.
  await expect(createInput(page, "th")).toBeVisible()
  await expectNoAxeViolations(page)
  await createByKeyboard(page, "th", "แบบสอบถามความพึงพอใจ")
  await expectNoAxeViolations(page)

  const renamed = "แบบสอบถามที่เปลี่ยนชื่อแล้ว"
  await tabTo(page, renameInput(page, "th"))
  await page.keyboard.press("ControlOrMeta+a")
  await page.keyboard.type(renamed)
  await page.keyboard.press("Enter")
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(renamed)

  await tabTo(page, deleteTrigger(page, "th"))
  await page.keyboard.press("Enter")
  await expect(dialog(page)).toBeVisible()
  await expect(dialog(page)).toContainText(renamed)
  await expectNoAxeViolations(page)
  await tabTo(page, dialogButton(page, "th", "cancel"))
  await page.keyboard.press("Enter")
  await expect(dialog(page)).toBeHidden()
  await expect(deleteTrigger(page, "th")).toBeFocused()

  // en: form page and dialog, then the list with one form.
  await switchLocale(page, "th", "en")
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(renamed)
  await expectNoAxeViolations(page)
  await tabTo(page, deleteTrigger(page, "en"))
  await page.keyboard.press("Enter")
  await expect(dialog(page)).toBeVisible()
  await expectNoAxeViolations(page)
  await page.keyboard.press("Escape")
  await expect(dialog(page)).toBeHidden()
  await expect(deleteTrigger(page, "en")).toBeFocused()

  const formUrl = page.url()
  await page.goto("/")
  await expect(page.getByRole("link", { name: renamed })).toBeVisible()
  await expectNoAxeViolations(page)

  // Delete by keyboard: a never-published form needs no typed name.
  await page.goto(formUrl)
  await tabTo(page, deleteTrigger(page, "en"))
  await page.keyboard.press("Enter")
  await tabTo(page, dialogButton(page, "en", "confirm"))
  await page.keyboard.press("Enter")
  await expect(page).toHaveURL(new URL("/", baseURL).toString())
  await expect(page.getByRole("link", { name: renamed })).toHaveCount(0)
})

test("T023 AC10: deleted in a second tab then renamed shows not-found in th; an unreadable draft lists without raw JSON", async ({
  page,
  baseURL,
}) => {
  await signIn(page, baseURL)
  await switchLocale(page, "en", "th")
  await createByKeyboard(page, "th", "แบบฟอร์มสองแท็บ")

  // Tab 2 deletes the form; tab 1 still shows it and renames it.
  const second = await page.context().newPage()
  await second.goto(page.url())
  await deleteTrigger(second, "th").click()
  await dialogButton(second, "th", "confirm").click()
  await expect(second).toHaveURL(new URL("/", baseURL).toString())
  await second.close()

  await renameInput(page, "th").fill("ชื่อใหม่")
  await renameInput(page, "th").press("Enter")
  await expect(page.getByText(msg("admin.errors.notFound", "th"))).toBeVisible()
  await expect(renameInput(page, "th")).toBeVisible() // no crash, the page is still there

  // A seeded draft with an unknown field type.
  const db = new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.E2E_DATABASE_URL }),
  })
  try {
    const workspace = await db.workspace.findFirstOrThrow()
    await db.form.create({
      data: {
        workspaceId: workspace.id,
        slug: "e2eunread001",
        draftSchema: {
          schemaVersion: CURRENT_SCHEMA_VERSION,
          meta: { title: "RAW_TITLE_NOT_SHOWN", language: "th" },
          fields: [{ fieldId: "q1aaaaaaaaaa", type: "no_such_type", label: "ชื่อ" }],
        },
      },
    })
  } finally {
    await db.$disconnect()
  }
  await page.goto("/")
  await expect(page.getByText("อ่านฉบับร่างไม่ได้", { exact: true })).toBeVisible()
  await expect(page.getByText(msg("admin.forms.placeholderTitle", "th"))).toBeVisible()
  const body = await page.locator("body").innerText()
  expect(body).not.toMatch(/RAW_TITLE_NOT_SHOWN|no_such_type|q1aaaaaaaaaa|schemaVersion/)
})

// ── T034: publish (US3), after T023's blocks ──

/** Fills `{name}` placeholders of a simple (non-plural) message. */
const fill = (text: string, params: Record<string, string | number>) =>
  text.replace(/\{(\w+)\}/g, (_, name: string) => String(params[name]))

const publishButton = (page: Page) =>
  page.getByRole("button", { name: msg("admin.form.publish.button", "th"), exact: true })

/** Runs `fn` with a Prisma client on the e2e database. */
async function withDb<T>(fn: (db: PrismaClient) => Promise<T>): Promise<T> {
  const db = new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.E2E_DATABASE_URL }),
  })
  try {
    return await fn(db)
  } finally {
    await db.$disconnect()
  }
}

test.describe("T034 publish in th, Asia/Bangkok", () => {
  test.use({ timezoneId: "Asia/Bangkok" })

  test("T034 AC16 AC18 AC19 AC20: publish v1 by keyboard, disabled with reason, rename, v2, version list with BE dates", async ({
    page,
    baseURL,
  }) => {
    await signIn(page, baseURL)
    await switchLocale(page, "en", "th")
    const first = "แบบสำรวจก่อนเผยแพร่"
    await createByKeyboard(page, "th", first)
    const formId = new URL(page.url()).pathname.split("/").pop() ?? ""

    // No builder yet: seed one question straight into the draft.
    await withDb(async (db) => {
      const { draftSchema } = await db.form.findUniqueOrThrow({ where: { id: formId } })
      await db.form.update({
        where: { id: formId },
        data: {
          draftSchema: {
            ...(draftSchema as object),
            fields: [{ fieldId: "q1aaaaaaaaaa", type: "text", label: "ชื่อของคุณ" }],
          },
        },
      })
    })
    await page.reload()
    await expect(page.getByText(msg("admin.form.versions.none", "th"))).toBeVisible()

    // Publish v1 by keyboard alone.
    await tabTo(page, publishButton(page))
    await page.keyboard.press("Enter")
    await expect(
      page.getByText(fill(msg("admin.form.publish.success", "th"), { version: 1 })),
    ).toBeVisible()

    // Nothing left to publish: disabled, with the reason visible and tied to the button.
    await expect(publishButton(page)).toBeDisabled()
    const reason = msg("admin.form.publish.blocked.noChanges", "th")
    await expect(page.getByText(reason)).toBeVisible()
    const describedBy = (await publishButton(page).getAttribute("aria-describedby")) ?? ""
    const described = await Promise.all(
      describedBy
        .split(/\s+/)
        .filter(Boolean)
        .map((id) => page.locator(`[id="${id}"]`).innerText()),
    )
    expect(described.join(" ")).toContain(reason)

    // Rename, then publish v2 by keyboard.
    const second = "แบบสำรวจฉบับที่สอง"
    await tabTo(page, renameInput(page, "th"))
    await page.keyboard.press("ControlOrMeta+a")
    await page.keyboard.type(second)
    await page.keyboard.press("Enter")
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(second)
    await expect(publishButton(page)).toBeEnabled()
    await tabTo(page, publishButton(page))
    await page.keyboard.press("Enter")
    await expect(
      page.getByText(fill(msg("admin.form.publish.success", "th"), { version: 2 })),
    ).toBeVisible()

    // The version list: newest first, each with its title and its time in Asia/Bangkok, th.
    const versions = await withDb((db) =>
      db.formVersion.findMany({ where: { formId }, orderBy: { version: "desc" } }),
    )
    expect(versions.map((v) => v.version)).toEqual([2, 1])
    const list = page.locator("ol").filter({ hasText: first }).filter({ hasText: second })
    const items = list.locator(":scope > li")
    await expect(items).toHaveCount(2)
    for (const [i, title] of [second, first].entries()) {
      const v = versions[i]
      if (!v) throw new Error(`version row ${i} missing`)
      // Computed in Chromium, not Node, so both sides use the same ICU data.
      const expected = await page.evaluate((iso) => {
        const date = new Date(iso)
        const zone = "Asia/Bangkok"
        const part = (options: Intl.DateTimeFormatOptions) =>
          new Intl.DateTimeFormat("en", { ...options, timeZone: zone }).format(date)
        return {
          full: new Intl.DateTimeFormat("th", {
            dateStyle: "medium",
            timeStyle: "short",
            timeZone: zone,
          }).format(date),
          beYear: String(Number(part({ year: "numeric" })) + 543),
          time: part({ hour: "2-digit", minute: "2-digit", hourCycle: "h23" }),
        }
      }, v.publishedAt.toISOString())
      const item = items.nth(i)
      await expect(item).toContainText(title)
      await expect(item).toContainText(String(v.version))
      await expect(item).toContainText(expected.full)
      await expect(item).toContainText(expected.beYear)
      await expect(item).toContainText(expected.time)
    }
  })
})
