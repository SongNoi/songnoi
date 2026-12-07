import { test as base } from "@playwright/test"

let testsInWorker = 0

/**
 * Better Auth rate-limits sign-in and sign-up to 3 requests per 10 s per client IP, keyed on the
 * first `x-forwarded-for` entry. Each test's browser context sends its own address, so each test
 * has its own bucket against the production build (plan "Tests and tools", E2E). No env flag or
 * production change is involved.
 */
export const test = base.extend({
  extraHTTPHeaders: async ({ extraHTTPHeaders }, provide, testInfo) => {
    testsInWorker += 1
    const ip = `10.${testInfo.workerIndex % 256}.${testsInWorker % 256}.1`
    await provide({ ...extraHTTPHeaders, "x-forwarded-for": ip })
  },
})

export { expect } from "@playwright/test"
