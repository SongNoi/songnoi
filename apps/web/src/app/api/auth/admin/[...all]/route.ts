import {
  ADMIN_AUTH_BASE_PATH,
  getAdminAuth,
  hasOwner,
  signUpClosedResponse,
} from "@/modules/auth/admin/instance"

// Resolved per request so the build never needs auth secrets.
export const GET = (req: Request) => getAdminAuth().handler(req)

export async function POST(req: Request) {
  // Better Auth answers 400 to an empty or untyped body before its hooks run, so the owner check
  // must come first here too: once an owner exists, every sign-up gets 403 (AC2, plan Risks).
  if (new URL(req.url).pathname === `${ADMIN_AUTH_BASE_PATH}/sign-up/email` && (await hasOwner())) {
    return signUpClosedResponse()
  }
  return getAdminAuth().handler(req)
}
