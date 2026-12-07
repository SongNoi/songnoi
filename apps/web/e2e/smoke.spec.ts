import { expect, test } from "@playwright/test"

import { trackThirdPartyRequests } from "./same-origin"

// Runs on /sign-in, which answers whether or not an owner exists (no owner: it leads to
// /sign-up, under the same layout), so these tests never depend on admin.spec.ts (decision 10).
test("admin pages render in English by default", async ({ page, baseURL }) => {
  const offenders = trackThirdPartyRequests(page, baseURL)
  await page.goto("/sign-in")
  await expect(page.locator("html")).toHaveAttribute("lang", "en")
  expect(offenders, "third-party requests").toEqual([])
})

test("switching to Thai updates <html lang> and is remembered", async ({ page, baseURL }) => {
  const offenders = trackThirdPartyRequests(page, baseURL)
  await page.goto("/sign-in")
  await page.getByRole("combobox").selectOption("th")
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
