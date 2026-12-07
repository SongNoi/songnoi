import { fileURLToPath } from "node:url"
import { playwright } from "@vitest/browser-playwright"
import { defineConfig } from "vitest/config"

// Chromium project for client component tests (`test/unit/**/*.test.tsx`), set up like
// packages/renderer. Set PLAYWRIGHT_CHROMIUM_PATH to use a preinstalled browser.
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  // tsconfig keeps `jsx: preserve` for Next; Vite must compile JSX itself.
  oxc: { jsx: { runtime: "automatic" } },
  // Pre-bundle React so a cold cache does not re-optimise mid-run ("Failed to fetch dynamically
  // imported module").
  optimizeDeps: {
    include: ["react", "react-dom/client", "react/jsx-runtime", "react/jsx-dev-runtime"],
  },
  test: {
    name: "chromium",
    include: ["test/unit/**/*.test.tsx"],
    browser: {
      enabled: true,
      headless: true,
      instances: [{ browser: "chromium" }],
      provider: playwright(
        process.env.PLAYWRIGHT_CHROMIUM_PATH
          ? { launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH } }
          : {},
      ),
    },
  },
})
