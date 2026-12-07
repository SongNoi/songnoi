import { execFileSync } from "node:child_process"
import path from "node:path"
import { PrismaPg } from "@prisma/adapter-pg"
import { PrismaClient } from "../src/shared/infrastructure/generated/prisma/client"

const client = (connectionString: string) =>
  new PrismaClient({ adapter: new PrismaPg({ connectionString }) })

// Plan decision 10: e2e runs on its own database, created if missing, migrated and emptied, so
// the serial admin flow always starts from a fresh instance (no owner yet).
export default async function globalSetup() {
  const url = process.env.E2E_DATABASE_URL
  if (!url) throw new Error("E2E_DATABASE_URL is not set (playwright.config.ts sets a default).")
  const name = new URL(url).pathname.slice(1)

  const server = new URL(url)
  server.pathname = "/postgres"
  const admin = client(server.toString())
  try {
    const found = await admin.$queryRaw<
      unknown[]
    >`SELECT 1 FROM pg_database WHERE datname = ${name}`
    if (found.length === 0) await admin.$executeRawUnsafe(`CREATE DATABASE "${name}"`)
  } finally {
    await admin.$disconnect()
  }

  execFileSync("pnpm", ["exec", "prisma", "migrate", "deploy"], {
    cwd: path.resolve(import.meta.dirname, ".."),
    env: { ...process.env, DATABASE_URL: url, CHECKPOINT_DISABLE: "1" },
    stdio: "pipe",
  })

  const db = client(url)
  try {
    // Every app table, whatever later migrations add; the migration history stays.
    await db.$executeRawUnsafe(`DO $$
      DECLARE tables text;
      BEGIN
        SELECT string_agg(format('%I', tablename), ', ') INTO tables
          FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations';
        IF tables IS NOT NULL THEN EXECUTE 'TRUNCATE ' || tables || ' CASCADE'; END IF;
      END $$`)
  } finally {
    await db.$disconnect()
  }
}
