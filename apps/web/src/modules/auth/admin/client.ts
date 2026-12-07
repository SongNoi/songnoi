import { createAuthClient } from "better-auth/client"

/** Admin world auth endpoints (ADR 0002). Lives here so browser code never imports `server-only`. */
export const ADMIN_AUTH_BASE_PATH = "/api/auth/admin"

/** Better Auth browser client for the admin world. */
export const adminAuthClient = createAuthClient({
  basePath: ADMIN_AUTH_BASE_PATH,
  // Look `fetch` up per call: Better Auth would otherwise capture the one present at import.
  fetchOptions: { customFetchImpl: (input, init) => fetch(input, init) },
})
