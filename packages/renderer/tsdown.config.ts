import { defineConfig } from "tsdown"

export default defineConfig({
  entry: ["src/index.ts"],
  format: "esm",
  platform: "neutral",
  dts: true,
  clean: true,
  fixedExtension: false,
  // The whole entry is one client module, so a Server Component can mount <FormRenderer> (ADR 0013).
  outputOptions: { banner: '"use client";' },
})
