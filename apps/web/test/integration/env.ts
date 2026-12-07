import { randomBytes } from "node:crypto"
import { vi } from "vitest"

// Integration tests run outside Next: stub its server-only marker and point the app at the
// migrated test database.
vi.mock("server-only", () => ({}))

export const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? "postgresql://songnoi:songnoi@localhost:5432/songnoi_test"

Object.assign(process.env, {
  DATABASE_URL: TEST_DATABASE_URL,
  APP_URL: "http://localhost:3000",
  // Generated per run so no secret-shaped literal sits in the repo (gitleaks).
  ADMIN_AUTH_SECRET: randomBytes(32).toString("hex"),
  RESPONDENT_AUTH_SECRET: randomBytes(32).toString("hex"),
  LOG_LEVEL: "error",
})

/** Creates the database named in `url` when it is missing (scratch and shadow databases). */
export async function ensureDatabase(url: string) {
  const { createDb } = await import("@/shared/infrastructure/db")
  const name = new URL(url).pathname.slice(1)
  const server = new URL(url)
  server.pathname = "/postgres"
  const db = createDb(server.toString())
  try {
    const found = await db.$queryRaw<unknown[]>`SELECT 1 FROM pg_database WHERE datname = ${name}`
    if (found.length === 0) await db.$executeRawUnsafe(`CREATE DATABASE "${name}"`)
  } finally {
    await db.$disconnect()
  }
}
