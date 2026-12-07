import "server-only"
import { redirect } from "next/navigation"
import { getAdminSession, type AdminSession } from "@/modules/auth/admin/guard"
import { hasOwner } from "@/modules/auth/admin/instance"

/** Page guard (R5): the admin session, else sign-in, or sign-up while no owner exists. */
export async function requireAdminPage(): Promise<AdminSession> {
  const session = await getAdminSession()
  if (session) return session
  redirect((await hasOwner()) ? "/sign-in" : "/sign-up")
}
