"use client"

import { useTranslations } from "next-intl"
import { useRouter } from "next/navigation"
import { useEffect, useId, useRef, useState, useTransition } from "react"
import { publishForm } from "@/modules/forms/actions"
import type { FormPage } from "@/modules/forms/queries"
import type { AppError } from "@/shared/kernel/app-error"
import { submitClass } from "../../../auth-field"

const camel = (s: string) => s.replace(/_(\w)/g, (_, c: string) => c.toUpperCase())

interface HistoryIssue {
  code: string
  params: Record<string, unknown>
  label: string | null
}

type Outcome =
  { kind: "published"; version: number } | { kind: "failed"; key: string; issues: HistoryIssue[] }

/** The `admin.*` key for a failed publish, plus the history issues to list (R12–R14). */
function failure(error: AppError): Outcome {
  const details = (error.details ?? {}) as { reason?: unknown; issues?: HistoryIssue[] }
  if (error.code === "VALIDATION_FAILED" && typeof details.reason === "string") {
    return {
      kind: "failed",
      key: `form.publish.refused.${camel(details.reason)}`,
      issues: details.issues ?? [],
    }
  }
  const key =
    error.code === "CONFLICT"
      ? "form.publish.conflict"
      : error.code === "NOT_FOUND"
        ? "errors.notFound"
        : "errors.generic"
  return { kind: "failed", key, issues: [] }
}

/**
 * Publish (R12–R14, R19): disabled with its reason as visible text tied by `aria-describedby`;
 * a refusal lists each history issue by question label.
 */
export function PublishButton({
  formId,
  blocked,
}: {
  formId: string
  blocked: FormPage["publishBlocked"]
}) {
  const t = useTranslations("admin")
  const router = useRouter()
  const id = useId()
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const [pending, startTransition] = useTransition()

  // A later rename (or other change) makes "published vN" stale (Nielsen 1), but the
  // null -> "no_changes" change our own publish causes must keep its message.
  const ownPublish = useRef(false)
  useEffect(() => {
    if (ownPublish.current) ownPublish.current = false
    else setOutcome(null)
  }, [blocked])

  function publish() {
    setOutcome(null)
    startTransition(async () => {
      const result = await publishForm({ formId })
      ownPublish.current = result.ok
      setOutcome(
        result.ok ? { kind: "published", version: result.data.version } : failure(result.error),
      )
      // The status, version list and blocked reason all change, or may have (a lost race).
      router.refresh()
    })
  }

  const issueText = ({ code, params, label }: HistoryIssue) =>
    t(`form.publish.issues.${code}`, {
      ...params,
      properties: Array.isArray(params.properties) ? params.properties.join(", ") : "",
      label: label ?? t("form.publish.issues.formLabel"),
    })

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={publish}
        disabled={blocked !== null || pending}
        aria-describedby={blocked ? `${id}-blocked` : undefined}
        className={submitClass}
      >
        {pending ? t("form.publish.pending") : t("form.publish.button")}
      </button>
      {blocked && (
        <p id={`${id}-blocked`} className="text-sm text-neutral-700">
          {t(`form.publish.blocked.${camel(blocked)}`)}
        </p>
      )}
      {/* Always present, so each outcome is announced when it appears (R19). */}
      <p role="status" className="text-sm text-green-800">
        {outcome?.kind === "published"
          ? t("form.publish.success", { version: outcome.version })
          : null}
      </p>
      <div role="alert" className="text-sm text-red-800">
        {outcome?.kind === "failed" && (
          <>
            <p>{t(outcome.key)}</p>
            {outcome.issues.length > 0 && (
              <ul className="list-disc ps-5">
                {outcome.issues.map((issue, i) => (
                  <li key={i} className="break-words">
                    {issueText(issue)}
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>
    </div>
  )
}
