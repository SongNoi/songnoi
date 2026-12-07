import { getTranslations } from "next-intl/server"
import { redirect } from "next/navigation"
import { getAdminSession } from "@/modules/auth/admin/guard"
import { hasOwner } from "@/modules/auth/admin/instance"
import { SignUpForm } from "./sign-up-form"

/** Owner sign-up (R1): only while no owner exists (R3). */
export default async function SignUpPage() {
  if (await getAdminSession()) redirect("/")
  if (await hasOwner()) redirect("/sign-in")
  const t = await getTranslations("admin.auth.signUp")
  return (
    <main className="mx-auto max-w-md space-y-6">
      <h1 className="text-3xl font-semibold">{t("title")}</h1>
      <p className="text-neutral-600">{t("intro")}</p>
      <SignUpForm />
    </main>
  )
}
