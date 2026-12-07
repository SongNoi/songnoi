import { getTranslations } from "next-intl/server"
import { redirect } from "next/navigation"
import { getAdminSession } from "@/modules/auth/admin/guard"
import { hasOwner } from "@/modules/auth/admin/instance"
import { SignInForm } from "./sign-in-form"

/** Owner sign-in (R5): sign-up comes first while no owner exists. */
export default async function SignInPage() {
  if (await getAdminSession()) redirect("/")
  if (!(await hasOwner())) redirect("/sign-up")
  const t = await getTranslations("admin.auth.signIn")
  return (
    <main className="mx-auto max-w-md space-y-6">
      <h1 className="text-3xl font-semibold">{t("title")}</h1>
      <SignInForm />
    </main>
  )
}
