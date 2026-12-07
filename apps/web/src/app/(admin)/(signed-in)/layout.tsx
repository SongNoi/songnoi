import Link from "next/link"
import { getTranslations } from "next-intl/server"
import type { ReactNode } from "react"
import { requireAdminPage } from "../require-admin-page"
import { SignOutButton } from "./sign-out-button"

/** Every page in here needs the admin session (R5). */
export default async function SignedInLayout({ children }: { children: ReactNode }) {
  await requireAdminPage()
  const t = await getTranslations()
  return (
    <>
      <nav
        aria-label={t("admin.nav.label")}
        className="mb-8 flex flex-wrap items-center gap-x-6 gap-y-3 border-b border-neutral-200 pb-4"
      >
        <span className="text-lg font-semibold">{t("common.appName")}</span>
        <Link href="/" className="underline-offset-4 hover:underline">
          {t("admin.forms.title")}
        </Link>
        <SignOutButton />
      </nav>
      {children}
    </>
  )
}
