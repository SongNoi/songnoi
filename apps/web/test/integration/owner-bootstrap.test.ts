import { setTimeout as sleep } from "node:timers/promises"
import { PrismaPg } from "@prisma/adapter-pg"
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest"
import { ADMIN_BASE_PATH, APP_URL, OWNER, postAuth, RESPONDENT_BASE_PATH } from "./next-request"
import type { Db } from "@/shared/infrastructure/db"
import { TEST_DATABASE_URL } from "./env"

// Owner bootstrap (spec R1–R3, ADR 0014): the first admin sign-up becomes the owner, every later
// one is refused with 403 ADMIN_SIGN_UP_CLOSED, and concurrent first sign-ups leave one owner.
const { PrismaClient } = await import("@/shared/infrastructure/generated/prisma/client")
const { createAdminAuth } = await import("@/modules/auth/admin/instance")
const { createRespondentAuth } = await import("@/modules/auth/respondent/instance")
// AC2 goes through the real allow-listed route, so a guard placed there (plan Risks) is covered.
const { POST: adminAuthRoute } = await import("@/app/api/auth/admin/[...all]/route")
const { getDb } = await import("@/shared/infrastructure/db")

const SIGN_UP = `${ADMIN_BASE_PATH}/sign-up/email`
const PASSWORD = "correct-horse-battery"

/**
 * Barrier on `adminUser.create`: each insert waits until all `expected` inserts have arrived (or
 * 2 s pass), so N open sign-up transactions meet at the `isOwner` unique index together.
 */
const barrier = { expected: 0, arrived: 0, open: (): void => undefined, gate: Promise.resolve() }
function armBarrier(expected: number) {
  barrier.expected = expected
  barrier.arrived = 0
  barrier.gate = new Promise<void>((resolve) => {
    barrier.open = resolve
  })
}
let failAccountCreate = false

const base = new PrismaClient({
  adapter: new PrismaPg({ connectionString: TEST_DATABASE_URL, max: 20 }),
})
const db = base.$extends({
  query: {
    adminUser: {
      async create({ args, query }) {
        barrier.arrived += 1
        if (barrier.arrived >= barrier.expected) barrier.open()
        await Promise.race([barrier.gate, sleep(2_000)])
        return query(args)
      },
    },
    adminAccount: {
      async create({ args, query }) {
        if (failAccountCreate) throw new Error("simulated admin_account insert failure")
        return query(args)
      },
    },
  },
})
// The extended client keeps every model and $transaction; only its static type differs.
const adminAuth = createAdminAuth(db as unknown as Db, {
  APP_URL,
  ADMIN_AUTH_SECRET: "a".repeat(40),
})
const respondentAuth = createRespondentAuth(base, {
  APP_URL,
  RESPONDENT_AUTH_SECRET: "r".repeat(40),
})

async function truncate() {
  await base.$executeRawUnsafe(
    "TRUNCATE admin_user, admin_session, admin_account, admin_verification, respondent_user, respondent_session, respondent_account, respondent_verification CASCADE",
  )
}

interface Counts {
  users: number
  accounts: number
  sessions: number
  workspaces: number
}
async function counts(): Promise<Counts> {
  const [row] = await base.$queryRawUnsafe<[Counts]>(`SELECT
    (SELECT count(*)::int FROM admin_user) AS users,
    (SELECT count(*)::int FROM admin_account) AS accounts,
    (SELECT count(*)::int FROM admin_session) AS sessions,
    (SELECT count(*)::int FROM workspace) AS workspaces`)
  return row
}

/** Exactly one owner: one user with its one credential, one session and one workspace. */
async function expectSingleOwner(email: string) {
  expect(await counts()).toEqual({ users: 1, accounts: 1, sessions: 1, workspaces: 1 })
  const owners = await base.$queryRawUnsafe<{ email: string }[]>(`SELECT u.email FROM admin_user u
    JOIN admin_account a ON a."userId" = u.id
    JOIN admin_session s ON s."userId" = u.id
    JOIN workspace w ON w."ownerId" = u.id`)
  expect(owners).toEqual([{ email }])
}

const signUpBody = (i: number) => ({
  name: `Racer ${i}`,
  email: `racer${i}@example.com`,
  password: PASSWORD,
})

/** N first sign-ups at once on an empty database; asserts the full AC1 invariants. */
async function race(n: number) {
  await truncate()
  armBarrier(n)
  const responses = await Promise.all(
    Array.from({ length: n }, (_, i) => postAuth(adminAuth.handler, SIGN_UP, signUpBody(i))),
  )
  expect(barrier.arrived, "every sign-up reached the admin_user insert").toBe(n)
  const results = await Promise.all(
    responses.map(async (res) => ({
      status: res.status,
      body: (await res.json()) as Record<string, unknown>,
    })),
  )
  const winners = results.filter((r) => r.status === 200)
  const losers = results.filter((r) => r.status !== 200)
  expect(winners, JSON.stringify(results.map((r) => [r.status, r.body.code]))).toHaveLength(1)
  expect(losers.map((r) => [r.status, r.body.code])).toEqual(
    Array.from({ length: n - 1 }, () => [403, "ADMIN_SIGN_UP_CLOSED"]),
  )
  const winner = winners[0]?.body.user as { email: string }
  await expectSingleOwner(winner.email)
}

afterAll(async () => {
  armBarrier(0)
  failAccountCreate = false
  await truncate()
  await base.$disconnect()
  await getDb().$disconnect()
})

describe("race: concurrent first sign-ups (AC1)", () => {
  it.each([2, 10])(
    "AC1: N = %i concurrent first sign-ups give one owner, 3 rounds",
    async (n) => {
      for (let round = 0; round < 3; round++) await race(n)
    },
    30_000,
  )

  it(
    "AC1 reliability: N = 10, fresh database per iteration",
    { repeats: 20, timeout: 30_000 },
    async () => {
      await race(10)
    },
  )

  it(
    "AC1 reliability: N = 2, fresh database per iteration",
    { repeats: 20, timeout: 30_000 },
    async () => {
      await race(2)
    },
  )
})

describe("sign-up with no owner yet: validation and failure (AC4 server part, R2)", () => {
  beforeEach(async () => {
    armBarrier(0)
    failAccountCreate = false
    await truncate()
  })

  it.each([
    ["a blank name", { ...OWNER, name: "   " }],
    ["an invalid email", { ...OWNER, email: "not-an-email" }],
    ["a 7-character password", { ...OWNER, password: "a".repeat(7) }],
    ["a 129-character password", { ...OWNER, password: "a".repeat(129) }],
  ])("AC4 (server): %s gives 400 VALIDATION_FAILED and writes nothing", async (_case, body) => {
    const res = await postAuth(adminAuth.handler, SIGN_UP, body)
    expect(res.status).toBe(400)
    expect(((await res.json()) as { code?: string }).code).toBe("VALIDATION_FAILED")
    expect(await counts()).toEqual({ users: 0, accounts: 0, sessions: 0, workspaces: 0 })
  })

  it("R2: a failing credential insert leaves no admin and no workspace, and is not a 200", async () => {
    failAccountCreate = true
    const res = await postAuth(adminAuth.handler, SIGN_UP, OWNER)
    expect(res.status).not.toBe(200)
    expect(await counts()).toEqual({ users: 0, accounts: 0, sessions: 0, workspaces: 0 })
  })
})

describe("second sign-up with an owner present (AC2)", () => {
  let before: Counts

  beforeAll(async () => {
    armBarrier(0)
    failAccountCreate = false
    await truncate()
    const res = await postAuth(adminAuth.handler, SIGN_UP, OWNER)
    expect(res.status, await res.clone().text()).toBe(200)
    before = await counts()
    expect(before).toEqual({ users: 1, accounts: 1, sessions: 1, workspaces: 1 })
  })

  const json = (body: unknown) => ({ contentType: "application/json", body: JSON.stringify(body) })
  const intruder = { name: "Intruder", email: "intruder@example.com", password: PASSWORD }

  it.each<[string, { contentType?: string; body?: string }]>([
    ["a valid body", json(intruder)],
    ["a blank name", json({ ...intruder, name: "" })],
    ["a bad email", json({ ...intruder, email: "not-an-email" })],
    ["a 7-character password", json({ ...intruder, password: "a".repeat(7) })],
    ["{} as JSON", json({})],
    ["a zero-length JSON body", { contentType: "application/json", body: "" }],
    ["no body and no content-type", {}],
  ])(
    "AC2: %s gives 403 ADMIN_SIGN_UP_CLOSED and changes nothing",
    async (_case, { contentType, body }) => {
      const headers: Record<string, string> = { origin: APP_URL }
      if (contentType) headers["content-type"] = contentType
      const res = await adminAuthRoute(
        new Request(`${APP_URL}${SIGN_UP}`, { method: "POST", headers, body }),
      )
      const text = await res.text()
      expect(res.status, text).toBe(403)
      expect((JSON.parse(text) as { code?: string }).code).toBe("ADMIN_SIGN_UP_CLOSED")
      expect(text).not.toMatch(/invit/i)
      expect(await counts()).toEqual(before)
    },
  )

  it("AC2: respondent sign-up still succeeds", async () => {
    const res = await postAuth(respondentAuth.handler, `${RESPONDENT_BASE_PATH}/sign-up/email`, {
      name: "Respondent",
      email: "respondent@example.com",
      password: PASSWORD,
    })
    expect(res.status, await res.clone().text()).toBe(200)
  })
})
