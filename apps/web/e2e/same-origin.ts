import type { Page } from "@playwright/test"

/** Records every request to an origin other than the app itself (spec R31, AC27). */
export function trackThirdPartyRequests(page: Page, baseURL: string | undefined) {
  if (!baseURL) throw new Error("baseURL is not configured")
  const appOrigin = new URL(baseURL).origin
  const offenders: string[] = []
  page.on("request", (request) => {
    const url = request.url()
    if (url.startsWith("data:") || url.startsWith("blob:")) return
    if (new URL(url).origin !== appOrigin) offenders.push(url)
  })
  return offenders
}
