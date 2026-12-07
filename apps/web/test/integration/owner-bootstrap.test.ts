import { setTimeout as sleep } from "node:timers/promises"
import { PrismaPg } from "@prisma/adapter-pg"
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest"
import {
  ADMIN_BASE_PATH,
  APP_URL,
  authCookie,
  OWNER,
  postAuth,
  RESPONDENT_BASE_PATH,
  setRequest,
} from "./next-request"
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

describe("sign-in, rate limit and sign-out (AC6, R5)", () => {
  const SIGN_IN = `${ADMIN_BASE_PATH}/sign-in/email`
  const wrongPassword = { email: OWNER.email, password: "wrong-password-123" }
  const unknownEmail = { email: "nobody@example.com", password: OWNER.password }

  const outcome = async (res: Response) => {
    const body = (await res.json()) as { code?: string; message?: string }
    return { status: res.status, code: body.code, message: body.message }
  }

  /** The URL a Next.js `redirect()` error points to (digest `NEXT_REDIRECT;type;url;status;`). */
  async function redirectTarget(promise: Promise<unknown>) {
    const error = await promise.then(
      () => null,
      (e: unknown) => e,
    )
    const digest = (error as { digest?: unknown } | null)?.digest
    expect(typeof digest, `expected a redirect, got ${String(error)}`).toBe("string")
    expect(digest as string).toMatch(/^NEXT_REDIRECT;/)
    return (digest as string).split(";").slice(2, -2).join(";")
  }

  beforeAll(async () => {
    armBarrier(0)
    failAccountCreate = false
    await truncate()
    const res = await postAuth(adminAuth.handler, SIGN_UP, OWNER)
    expect(res.status, await res.clone().text()).toBe(200)
  })

  it("AC6: an unknown email and a wrong password give the same status, code and message", async () => {
    const wrong = await outcome(await postAuth(adminAuth.handler, SIGN_IN, wrongPassword))
    const unknown = await outcome(await postAuth(adminAuth.handler, SIGN_IN, unknownEmail))
    expect(wrong.status).toBe(401)
    expect(wrong.code).toEqual(expect.any(String))
    expect(wrong.message).toEqual(expect.any(String))
    expect(unknown).toEqual(wrong)
    // Control: the right credentials do sign in.
    expect((await postAuth(adminAuth.handler, SIGN_IN, OWNER)).status).toBe(200)
  })

  const limitedAuth = (options: { trustProxyHeaders?: boolean } = {}) =>
    createAdminAuth(
      db as unknown as Db,
      { APP_URL, ADMIN_AUTH_SECRET: "a".repeat(40) },
      { rateLimit: true, ...options },
    )
  const from = (ip: string) => ({ "x-forwarded-for": ip })

  it("AC6 (T041): with rateLimit on and no trusted-proxy opt-in, a new x-forwarded-for per attempt still gets 429 by the 4th", async () => {
    const limited = limitedAuth()
    for (let i = 1; i <= 3; i++) {
      const res = await postAuth(limited.handler, SIGN_IN, wrongPassword, from(`198.51.100.${i}`))
      expect(res.status, `attempt ${i}`).toBe(401)
    }
    const fourth = await postAuth(limited.handler, SIGN_IN, wrongPassword, from("198.51.100.4"))
    expect(fourth.status).toBe(429)
    expect(Number(fourth.headers.get("X-Retry-After"))).toBeGreaterThan(0)
  })

  it("AC6: with rateLimit and trustProxyHeaders on, the 4th sign-in in 10 s from one x-forwarded-for gives 429", async () => {
    const limited = limitedAuth({ trustProxyHeaders: true })
    for (let i = 1; i <= 3; i++) {
      const res = await postAuth(limited.handler, SIGN_IN, wrongPassword, from("203.0.113.7"))
      expect(res.status, `attempt ${i}`).toBe(401)
    }
    const fourth = await postAuth(limited.handler, SIGN_IN, wrongPassword, from("203.0.113.7"))
    expect(fourth.status).toBe(429)
    // The sign-in form shows "wait N s" from this header (R5).
    expect(Number(fourth.headers.get("X-Retry-After"))).toBeGreaterThan(0)
    // With the opt-in the bucket is per forwarded address: another one is not limited.
    const other = await postAuth(limited.handler, SIGN_IN, wrongPassword, from("203.0.113.8"))
    expect(other.status).toBe(401)
  })

  it("AC6: signOut ends the admin session; requireAdminPage() then redirects to /sign-in", async () => {
    const { getAdminAuth } = await import("@/modules/auth/admin/instance")
    const { signOut } = await import("@/modules/owner/actions")
    const { requireAdminPage } = await import("@/app/(admin)/require-admin-page")
    // A cookie signed with the app's own secret, as a browser would hold it.
    const cookie = await authCookie(getAdminAuth().handler, SIGN_IN, OWNER)

    setRequest({ cookie })
    const session = await requireAdminPage()
    expect(session.user.email).toBe(OWNER.email)

    const result = await signOut(undefined)
    expect(result.ok, JSON.stringify(result)).toBe(true)
    expect(await getAdminAuth().api.getSession({ headers: new Headers({ cookie }) })).toBeNull()

    setRequest({ cookie })
    expect(await redirectTarget(requireAdminPage())).toBe("/sign-in")
  })

  it("AC6 (cross-world): signOut with only a respondent session is refused and ends nothing", async () => {
    const { getAdminAuth } = await import("@/modules/auth/admin/instance")
    const { signOut } = await import("@/modules/owner/actions")
    const adminCookie = await authCookie(getAdminAuth().handler, SIGN_IN, OWNER)
    const respondentCookie = await authCookie(
      respondentAuth.handler,
      `${RESPONDENT_BASE_PATH}/sign-up/email`,
      { name: "Respondent", email: "signout-respondent@example.com", password: PASSWORD },
    )

    setRequest({ cookie: respondentCookie })
    const result = await signOut(undefined)
    expect(result).toMatchObject({ ok: false, error: { code: "UNAUTHORIZED" } })
    const still = await getAdminAuth().api.getSession({
      headers: new Headers({ cookie: adminCookie }),
    })
    expect(still?.user.email).toBe(OWNER.email)
  })

  it("AC6: with no session and no owner yet, requireAdminPage() redirects to /sign-up", async () => {
    const { requireAdminPage } = await import("@/app/(admin)/require-admin-page")
    await truncate()
    setRequest({ cookie: "" })
    expect(await redirectTarget(requireAdminPage())).toBe("/sign-up")
  })
})
