import { expect, test } from "@playwright/test"

import { trackThirdPartyRequests } from "./same-origin"

test("home page renders in English by default", async ({ page, baseURL }) => {
  const offenders = trackThirdPartyRequests(page, baseURL)
  await page.goto("/")
  await expect(page.locator("html")).toHaveAttribute("lang", "en")
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Welcome to SongNoi")
  expect(offenders, "third-party requests").toEqual([])
})

test("switching to Thai updates the UI and <html lang>", async ({ page, baseURL }) => {
  const offenders = trackThirdPartyRequests(page, baseURL)
  await page.goto("/")
  await page.getByRole("combobox").selectOption("th")
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("ยินดีต้อนรับสู่ SongNoi")
  await expect(page.locator("html")).toHaveAttribute("lang", "th")

  // The choice is remembered (cookie set by the setLocale Server Action).
  await page.reload()
  await expect(page.locator("html")).toHaveAttribute("lang", "th")
  expect(offenders, "third-party requests").toEqual([])
})

// The dev page is compiled only by `next dev` (plan: Dev page); the production build has no route.
test("the renderer dev page answers 404 in the production build (AC25)", async ({ request }) => {
  for (const path of ["/dev/renderer", "/dev/renderer?locale=th"]) {
    expect((await request.get(path)).status(), path).toBe(404)
  }
})
