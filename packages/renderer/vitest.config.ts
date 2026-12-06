import { defineConfig } from "vitest/config"

// Node project: `test/node/**`. The Chromium project lives in vitest.browser.config.ts.
export default defineConfig({
  test: {
    name: "node",
    include: ["test/node/**/*.test.ts"],
    // UTC-11 on purpose: any accidental use of the process time zone shows up in the date tests.
    env: { TZ: "Pacific/Pago_Pago" },
  },
})
