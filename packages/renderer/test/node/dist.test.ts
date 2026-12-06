import { existsSync, readdirSync, readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

// Checks the built package. Turbo builds first (`test` depends on `build`).
const root = new URL("../../", import.meta.url)
const read = (path: string) => readFileSync(new URL(path, root), "utf8")
const pkg = JSON.parse(read("package.json")) as {
  type: string
  exports: Record<string, string | { types: string; import: string }>
  peerDependencies: Record<string, string>
  dependencies?: Record<string, string>
}
const entry = pkg.exports["."] as { types: string; import: string }

// Hosts and URLs that may appear in `dist` (none expected: the package makes no network call).
const URL_ALLOW_LIST: string[] = []

describe("built package", () => {
  it("is ESM-only", () => {
    expect(pkg.type).toBe("module")
    expect(Object.keys(entry)).toEqual(["types", "import"])
  })

  it("has React and @songnoi/schema as peers, not dependencies", () => {
    expect(Object.keys(pkg.peerDependencies).sort()).toEqual(["@songnoi/schema", "react"])
    expect(pkg.dependencies ?? {}).toEqual({})
  })

  it("ships type declarations", () => {
    expect(existsSync(fileURLToPath(new URL(entry.types, root)))).toBe(true)
  })

  it("can be imported through its exports map", async () => {
    const mod: unknown = await import(fileURLToPath(new URL(entry.import, root)))
    expect(typeof mod).toBe("object")
    expect(mod).not.toHaveProperty("VERSION")
  })

  it('starts with "use client"', () => {
    expect(read(entry.import).split("\n")[0]).toMatch(/^["']use client["'];?$/)
  })

  it("exports styles.css without a preflight", () => {
    expect(pkg.exports["./styles.css"]).toBe("./dist/styles.css")
    const css = read("dist/styles.css")
    expect(css.length).toBeGreaterThan(0)
    // Signature declarations and selectors of Tailwind's preflight.
    for (const marker of ["box-sizing", "-webkit-text-size-adjust", "::placeholder", "::-webkit-"])
      expect(css, marker).not.toContain(marker)
    expect(css).toContain("[data-songnoi]")
    expect(css).toContain("line-height:1.75")
  })

  it("contains no http(s) URL outside the allow-list", () => {
    const files = readdirSync(new URL("dist/", root)).filter((f) => /\.(js|css)$/.test(f))
    expect(files).toContain("styles.css")
    for (const file of files) {
      const urls = read(`dist/${file}`).match(/https?:\/\/[^\s"'`)\\]+/g) ?? []
      expect(
        urls.filter((u) => !URL_ALLOW_LIST.includes(u)),
        file,
      ).toEqual([])
    }
  })
})
