import { playwright } from "@vitest/browser-playwright"
import { defineConfig } from "vitest/config"

// Chromium project: `test/browser/**`. Set PLAYWRIGHT_CHROMIUM_PATH to use a preinstalled browser;
// CI installs its own. The zone is the one the renderer targets; the browser locale is a tripwire
// (neither `en` nor `th`), so code that reads the environment instead of its `locale` prop fails.
export default defineConfig({
  test: {
    name: "chromium",
    include: ["test/browser/**/*.test.{ts,tsx}"],
    browser: {
      enabled: true,
      headless: true,
      instances: [{ browser: "chromium" }],
      provider: playwright({
        ...(process.env.PLAYWRIGHT_CHROMIUM_PATH
          ? { launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH } }
          : {}),
        contextOptions: { locale: "de-DE", timezoneId: "Asia/Bangkok" },
      }),
    },
  },
})
