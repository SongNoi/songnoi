import AxeBuilder from "@axe-core/playwright"
import { expect, test, type Page } from "@playwright/test"

import { trackThirdPartyRequests } from "./same-origin"

// Runs in the Playwright `dev` project only (own `next dev --port 3101` server, plan: Tests and
// tools); the `chromium` project (production build) ignores this file and checks the 404 in
// smoke.spec.ts. T032 (AC25, AC27) and T033 (AC16, AC22, AC24) of 002-renderer.
//
// Fixture contract the page (T035) must keep, because these specs drive the page generically
// (roles, the field's own accessible name, the DOM) and never name a fixture field:
// - `<form data-songnoi>` holds the 9 built-ins; each `<FieldSettings>` root is a
//   `div[data-songnoi]` (9 of them), and nothing else on the page carries `data-songnoi`.
// - the form is submit-able with: text length 5..40, number 5, checkbox limits that allow 2
//   (the first two options, "Other" last), a rating with max 5, a date (`includeTime`) that
//   accepts 4/11/2026 (en) or BE 2569 (th) 14:30, a dropdown with a placeholder, and a file field
//   with `maxFiles: 3` and no `allowedTypes` / small `maxSizeMb`.
// - the Thai fixture has a field label containing "ผู้ที่ตั้งใจ" and a field label of 60+ Thai
//   characters.
// - the last submitted answers are JSON in a `<pre>` inside an `[aria-live]` region.
const LOCALES = ["en", "th"] as const
type Locale = (typeof LOCALES)[number]

const TEXT: Record<Locale, { submit: RegExp; choose: RegExp; done: string; failed: RegExp }> = {
  en: { submit: /^Submit$/, choose: /Choose files?/, done: "Uploaded", failed: /Upload failed/ },
  th: {
    submit: /^ส่งคำตอบ$/,
    choose: /เลือกไฟล์/,
    done: "อัปโหลดแล้ว",
    failed: /อัปโหลดไม่สำเร็จ/,
  },
}
const PART = {
  day: /(Day|วัน)$/,
  month: /(Month|เดือน)$/,
  year: /(Year|Year \(BE\)|ปี|ปี \(พ\.ศ\.\))$/,
  hour: /(Hour|ชั่วโมง)$/,
  minute: /(Minute|นาที)$/,
}
const WORDS: Record<Locale, string> = { en: "Hello from SongNoi", th: "สวัสดีจากทรงน้อย" }
const YEAR: Record<Locale, string> = { en: "2026", th: "2569" }
const AXE_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]
const FORM = "form[data-songnoi]"
const SETTINGS = "div[data-songnoi]"

const open = (page: Page, locale: Locale) => page.goto(`/dev/renderer?locale=${locale}`)

/** What the focused element is, from the DOM and its accessible name sources. */
function focusInfo(page: Page) {
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null
    if (!el) return null
    const byIds = (el.getAttribute("aria-labelledby") ?? "")
      .split(/\s+/)
      .map((id) => document.getElementById(id)?.textContent ?? "")
      .join(" ")
    const labels = "labels" in el ? Array.from((el as HTMLInputElement).labels ?? []) : []
    const input = el as HTMLInputElement
    return {
      tag: el.tagName,
      type: input.type,
      inputMode: el.getAttribute("inputmode") ?? "",
      inForm: !!el.closest("form[data-songnoi]"),
      name: (
        [
          byIds,
          labels.map((l) => l.textContent).join(" "),
          el.getAttribute("aria-label"),
          el.textContent,
        ].find(Boolean) ?? ""
      ).trim(),
    }
  })
}

/**
 * Fills and submits the form with the keyboard only (no pointer): Tab to each control in the
 * form, type or press Space / Arrow / Enter. A file chooser cannot be driven by key presses
 * alone, so the key press on "Choose file" is answered with Playwright's file-chooser event.
 */
async function fillByKeyboard(page: Page, locale: Locale) {
  const t = TEXT[locale]
  const seen = new Set<string>()
  let checked = 0
  for (let i = 0; i < 200; i++) {
    await page.keyboard.press("Tab")
    const f = await focusInfo(page)
    if (!f?.inForm) continue
    if (f.tag === "BUTTON") {
      if (t.submit.test(f.name)) {
        await page.keyboard.press("Enter")
        return seen
      }
      if (t.choose.test(f.name)) {
        const chooser = page.waitForEvent("filechooser")
        await page.keyboard.press("Enter")
        await (
          await chooser
        ).setFiles({
          name: "photo.png",
          mimeType: "image/png",
          buffer: Buffer.from("png"),
        })
        seen.add("file")
      }
      continue // "Clear rating", "Remove file", ... are optional controls
    }
    if (f.tag === "TEXTAREA") {
      await page.keyboard.type(`${WORDS[locale]} ${WORDS[locale]}`)
      seen.add("textarea")
    } else if (f.tag === "SELECT") {
      await page.keyboard.press("ArrowDown")
      seen.add("select")
    } else if (f.type === "radio") {
      await page.keyboard.press("Space")
      seen.add("radio")
    } else if (f.type === "checkbox") {
      if (checked++ < 2) await page.keyboard.press("Space")
      seen.add("checkbox")
    } else if (f.inputMode === "decimal") {
      await page.keyboard.type("5")
      seen.add("number")
    } else if (f.inputMode === "numeric") {
      const part = (Object.keys(PART) as (keyof typeof PART)[]).find((p) => PART[p].test(f.name))
      const value = { day: "4", month: "11", year: YEAR[locale], hour: "14", minute: "30" }
      if (!part) throw new Error(`unknown date part: ${f.name}`)
      await page.keyboard.type(value[part])
      seen.add("date")
    } else if (f.tag === "INPUT") {
      await page.keyboard.type(WORDS[locale])
      seen.add("text")
    }
  }
  throw new Error("never reached the submit button")
}

for (const locale of LOCALES) {
  test.describe(`renderer dev page (${locale})`, () => {
    test(`renders the 9 fields and 9 Settings panels as a ${locale} form (AC25)`, async ({
      page,
    }) => {
      await open(page, locale)
      const form = page.locator(FORM)
      await expect(form).toHaveAttribute("lang", locale)
      await expect(form.getByRole("button", { name: TEXT[locale].submit })).toBeVisible()
      // text + number + date parts are textboxes; textarea is a textbox too
      await expect(form.locator("textarea")).toHaveCount(1)
      await expect(form.getByRole("textbox", { name: PART.day })).toHaveCount(1)
      await expect(form.getByRole("radio", { name: /\d+ (of|จาก) \d+/ })).toHaveCount(5) // rating
      await expect(form.getByRole("combobox")).toHaveCount(1) // dropdown
      await expect(form.getByRole("button", { name: TEXT[locale].choose })).toBeVisible() // file
      expect(await form.getByRole("checkbox").count(), "checkbox options").toBeGreaterThan(1)
      expect(await form.getByRole("radio").count(), "choice + rating radios").toBeGreaterThan(5)
      await expect(page.locator(SETTINGS)).toHaveCount(9)
    })

    test("the fake uploader accepts a file and reports a failing one (AC25)", async ({ page }) => {
      await open(page, locale)
      const t = TEXT[locale]
      const choose = page.locator(FORM).getByRole("button", { name: t.choose })
      const pick = async (name: string) => {
        const chooser = page.waitForEvent("filechooser")
        await choose.click()
        await (await chooser).setFiles({ name, mimeType: "image/png", buffer: Buffer.from("png") })
      }
      await pick("photo.png")
      await expect(page.getByText(t.done)).toBeVisible()
      await pick("fail-photo.png")
      await expect(page.getByText(t.failed)).toBeVisible()
    })

    test("a keyboard-only run fills every field, submits and shows the answers (AC24, AC25)", async ({
      page,
    }) => {
      await open(page, locale)
      const seen = await fillByKeyboard(page, locale)
      expect([...seen].sort()).toEqual(
        ["checkbox", "date", "file", "number", "radio", "select", "text", "textarea"].sort(),
      )
      const answers = page.locator("[aria-live] pre")
      await expect(answers).toContainText("{") // waits for the first submit
      const parsed: unknown = JSON.parse((await answers.textContent()) ?? "")
      expect(Object.keys(parsed as object).length, "one answer per field").toBeGreaterThanOrEqual(9)
    })

    test("the page requests only its own origin (AC27)", async ({ page, baseURL }) => {
      const offenders = trackThirdPartyRequests(page, baseURL)
      await open(page, locale)
      await fillByKeyboard(page, locale)
      await page.waitForLoadState("networkidle")
      expect(offenders, "third-party requests").toEqual([])
    })

    for (const [scope, selector] of [
      ["form", FORM],
      ["Settings", SETTINGS],
    ] as const) {
      test(`axe finds no WCAG 2.1 A/AA violation in the ${scope} section (AC24)`, async ({
        page,
      }) => {
        await open(page, locale)
        await expect(page.locator(selector).first()).toBeVisible()
        const { violations } = await new AxeBuilder({ page })
          .include(selector)
          .withTags(AXE_TAGS)
          .analyze()
        expect(violations.map((v) => `${v.id} x${v.nodes.length}`)).toEqual([])
      })
    }

    test("axe finds no violation in the date fields alone (AC16, AC24)", async ({ page }) => {
      await open(page, locale)
      const dates = page
        .locator(FORM)
        .getByRole("group")
        .filter({ has: page.getByRole("textbox", { name: PART.day }) })
      expect(await dates.count(), "date fields").toBeGreaterThanOrEqual(1)
      await dates.evaluateAll((els) => {
        for (const e of els) e.setAttribute("data-axe-date", "")
      })
      const { violations } = await new AxeBuilder({ page })
        .include("[data-axe-date]")
        .withTags(AXE_TAGS)
        .analyze()
      expect(violations.map((v) => `${v.id} x${v.nodes.length}`)).toEqual([])
    })

    test("every focused control shows a visible focus indicator (AC24)", async ({ page }) => {
      await open(page, locale)
      const bad: string[] = []
      let stops = 0
      for (let i = 0; i < 400; i++) {
        await page.keyboard.press("Tab")
        const result = await page.evaluate(() => {
          const el = document.activeElement
          if (!el || el === document.body) return "end"
          const visible = (e: Element) => {
            const s = getComputedStyle(e)
            return (
              (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0) ||
              s.outlineStyle === "auto" ||
              s.boxShadow !== "none"
            )
          }
          if (!el.closest("[data-songnoi]")) return "outside"
          // a visually hidden input may show the ring on the label that wraps it
          if (visible(el) || (el.closest("label") && visible(el.closest("label") as Element))) {
            return "ok"
          }
          return `${el.tagName.toLowerCase()} ${el.getAttribute("type") ?? ""} "${el.textContent.trim().slice(0, 30)}"`
        })
        if (result === "end") break
        if (result === "outside") continue
        stops++
        if (result !== "ok") bad.push(result)
      }
      expect(stops, "focusable controls reached").toBeGreaterThan(20)
      expect(bad, "controls without a focus indicator").toEqual([])
    })

    test("renderer text has line height 1.75, no ellipsis or nowrap, no clipped text (AC22)", async ({
      page,
    }) => {
      await open(page, locale)
      await expect(page.locator(FORM)).toBeVisible()
      const bad = await page.evaluate(() => {
        const out: string[] = []
        const own = (e: Element) =>
          Array.from(e.childNodes).some((n) => n.nodeType === 3 && (n.textContent ?? "").trim())
        const control = /^(INPUT|TEXTAREA|SELECT|BUTTON)$/
        for (const root of document.querySelectorAll("[data-songnoi]")) {
          for (const e of [root, ...root.querySelectorAll("*")]) {
            if (!own(e) && !control.test(e.tagName)) continue
            // native select: owner-accepted platform limits (plan Nielsen (a)); hidden or
            // visually hidden elements show no text, so they cannot be truncated or clipped
            if (e.tagName === "OPTION" || e.tagName === "SELECT") continue
            const hidden = e instanceof HTMLElement && e.offsetWidth <= 1 && e.offsetHeight <= 1
            if (hidden || (e instanceof HTMLInputElement && e.type === "file")) continue
            const s = getComputedStyle(e)
            const where = `${e.tagName.toLowerCase()} "${e.textContent.trim().slice(0, 25)}"`
            const ratio = parseFloat(s.lineHeight) / parseFloat(s.fontSize)
            if (!(Math.abs(ratio - 1.75) < 0.01)) out.push(`${where}: line-height ${ratio}`)
            if (s.textOverflow === "ellipsis") out.push(`${where}: ellipsis`)
            if (s.whiteSpace === "nowrap") out.push(`${where}: nowrap`)
            const h = e as HTMLElement
            const clips = ["hidden", "clip"].includes(s.overflowY)
            if (clips && h.clientHeight > 1 && h.scrollHeight > h.clientHeight + 1) {
              out.push(`${where}: clipped`)
            }
          }
        }
        return out
      })
      expect(bad).toEqual([])
    })
  })
}

test.describe("Thai text (th)", () => {
  test.use({ viewport: { width: 360, height: 800 } })

  test("a long Thai label wraps in full (AC22)", async ({ page }) => {
    await open(page, "th")
    await expect(page.locator(FORM)).toBeVisible()
    // the longest field label: the first element a control or group names itself by
    const r = await page.evaluate(() => {
      let best: HTMLElement | null = null
      for (const c of document.querySelectorAll("form[data-songnoi] [aria-labelledby]")) {
        const first = c.getAttribute("aria-labelledby")?.split(/\s+/)[0]
        const label = first ? document.getElementById(first) : null
        if (label && (!best || label.textContent.length > best.textContent.length)) {
          best = label
        }
      }
      if (!best) return null
      const s = getComputedStyle(best)
      return {
        length: best.textContent.length,
        lines: best.getBoundingClientRect().height / parseFloat(s.lineHeight),
        overflowX: best.scrollWidth - best.clientWidth,
        ellipsis: s.textOverflow === "ellipsis",
        nowrap: s.whiteSpace === "nowrap",
      }
    })
    expect(r, "a labelled field").not.toBeNull()
    expect(r?.length, "fixture needs a 60+ character Thai label").toBeGreaterThanOrEqual(60)
    expect(r?.lines, "label wraps to 2+ lines").toBeGreaterThanOrEqual(1.9)
    expect(r?.overflowX).toBeLessThanOrEqual(1)
    expect([r?.ellipsis, r?.nowrap]).toEqual([false, false])
  })

  test("a Thai label with stacked marks keeps room above and below (AC22)", async ({ page }) => {
    await open(page, "th")
    const label = page.locator(FORM).getByText("ผู้ที่ตั้งใจ").first()
    await expect(label).toBeVisible()
    const r = await label.evaluate((el) => {
      const s = getComputedStyle(el)
      const chain: string[] = []
      for (
        let e: HTMLElement | null = el as HTMLElement;
        e && e.tagName !== "FORM";
        e = e.parentElement
      ) {
        const cs = getComputedStyle(e)
        const clips = ["hidden", "clip"].includes(cs.overflowY)
        if (clips && e.clientHeight > 1 && e.scrollHeight > e.clientHeight + 1) {
          chain.push(e.tagName.toLowerCase())
        }
      }
      return { ratio: parseFloat(s.lineHeight) / parseFloat(s.fontSize), clipped: chain }
    })
    expect(r.ratio).toBeGreaterThanOrEqual(1.75 - 0.01)
    expect(r.clipped, "clipping ancestors").toEqual([])
  })
})
