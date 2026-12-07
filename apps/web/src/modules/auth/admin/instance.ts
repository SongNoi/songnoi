import "server-only"
import { betterAuth } from "better-auth"
import { prismaAdapter } from "better-auth/adapters/prisma"
import { APIError, createAuthMiddleware, isAPIError } from "better-auth/api"
import { nextCookies } from "better-auth/next-js"
import { getEnv, type Env } from "@/env"
import { getDb, type Db } from "@/shared/infrastructure/db"
import { ADMIN_AUTH_BASE_PATH } from "./client"
import { ownerSignUpInput } from "./sign-up-input"

/** Admin world (form creators). Separate path, cookie prefix, secret and tables (ADR 0002). */
export { ADMIN_AUTH_BASE_PATH }
export const ADMIN_COOKIE_PREFIX = "songnoi_admin"

export const ADMIN_SIGN_UP_CLOSED = "ADMIN_SIGN_UP_CLOSED"
export const ADMIN_SIGN_UP_CLOSED_MESSAGE =
  "Admin sign-up is closed: this SongNoi instance already has an owner."

/** The MVP has exactly one admin, the owner (spec R2, ADR 0014). */
export async function hasOwner(db: Db = getDb()): Promise<boolean> {
  return (await db.adminUser.findFirst({ select: { id: true } })) !== null
}

const closedBody = { code: ADMIN_SIGN_UP_CLOSED, message: ADMIN_SIGN_UP_CLOSED_MESSAGE }
const closed = () => new APIError("FORBIDDEN", closedBody)
/** The 403 as a ready response, for places where a thrown APIError would keep another status. */
export const signUpClosedResponse = () => Response.json(closedBody, { status: 403 })

/**
 * Only the first sign-up becomes the admin (the owner). The database guarantees it (unique
 * `isOwner` + trigger-created workspace, ADR 0014); the hooks only map the outcome to 403.
 */
export function createAdminAuth(
  db: Db,
  env: Pick<Env, "APP_URL" | "ADMIN_AUTH_SECRET">,
  options: { rateLimit?: boolean; trustProxyHeaders?: boolean } = {},
) {
  return betterAuth({
    appName: "SongNoi",
    baseURL: env.APP_URL,
    basePath: ADMIN_AUTH_BASE_PATH,
    secret: env.ADMIN_AUTH_SECRET,
    // transaction: user, credential, session and the trigger's workspace commit or fail together.
    database: prismaAdapter(db, { provider: "postgresql", transaction: true }),
    emailAndPassword: { enabled: true, minPasswordLength: 8, maxPasswordLength: 128 },
    rateLimit: { enabled: options.rateLimit },
    user: { modelName: "adminUser" },
    session: { modelName: "adminSession" },
    account: { modelName: "adminAccount" },
    verification: { modelName: "adminVerification" },
    advanced: {
      cookiePrefix: ADMIN_COOKIE_PREFIX,
      // No header read = no client IP: Better Auth then keys the limiter on one shared bucket
      // ("no-trusted-ip", or 127.0.0.1 in dev/test). disableIpTracking would skip limiting (R5).
      ipAddress: { ipAddressHeaders: options.trustProxyHeaders ? ["x-forwarded-for"] : [] },
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path !== "/sign-up/email") return
        // Owner first, before the body is looked at: any body gets the same 403 (R3, AC2).
        if (await hasOwner(db)) throw closed()
        if (!ownerSignUpInput.safeParse(ctx.body).success) {
          throw new APIError("BAD_REQUEST", {
            code: "VALIDATION_FAILED",
            message: "Enter a name, a valid email and a password of 8 to 128 characters.",
          })
        }
      }),
      after: createAuthMiddleware(async (ctx) => {
        // A race loser's insert failed on the unique index once the winner committed (ADR 0014).
        // Returned, not thrown: Better Auth would keep the endpoint's 422 status on an APIError.
        if (
          ctx.path === "/sign-up/email" &&
          isAPIError(ctx.context.returned) &&
          (await hasOwner(db))
        )
          return signUpClosedResponse()
      }),
    },
    plugins: [nextCookies()], // last, so sign-out from a Server Action clears the cookie
    telemetry: { enabled: false },
  })
}

export type AdminAuth = ReturnType<typeof createAdminAuth>

let instance: AdminAuth | undefined

/** Created on first use so `next build` does not need secrets or a database. */
export function getAdminAuth(): AdminAuth {
  const env = getEnv()
  instance ??= createAdminAuth(getDb(), env, { trustProxyHeaders: env.TRUST_PROXY_HEADERS })
  return instance
}
