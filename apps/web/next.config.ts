import type { NextConfig } from "next"
import path from "node:path"
import { PHASE_DEVELOPMENT_SERVER } from "next/constants"
import createNextIntlPlugin from "next-intl/plugin"
import { loadRootEnv } from "./load-root-env"

loadRootEnv()

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts")

const config: NextConfig = {
  output: "standalone",
  // Trace from the monorepo root so workspace packages land in the standalone output.
  outputFileTracingRoot: path.join(import.meta.dirname, "../.."),
  // Workspace packages ship ESM; let Next compile them alongside the app.
  transpilePackages: ["@songnoi/schema", "@songnoi/renderer"],
  poweredByHeader: false,
}

// `*.dev.tsx` pages (the renderer dev page) are compiled by `next dev` only, so a production build
// has no such route and answers 404.
export default (phase: string) =>
  withNextIntl(
    phase === PHASE_DEVELOPMENT_SERVER
      ? { ...config, pageExtensions: ["dev.tsx", "tsx", "ts", "jsx", "js"] }
      : config,
  )
