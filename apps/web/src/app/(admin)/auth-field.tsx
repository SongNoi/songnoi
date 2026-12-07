import type { ReactNode } from "react"

/** A labelled auth input whose hint and error are tied to it by `aria-describedby` (R19). */
export function AuthField({
  id,
  name,
  label,
  type,
  autoComplete,
  hint,
  error,
}: {
  id: string
  name: string
  label: string
  type: "text" | "email" | "password"
  autoComplete: string
  hint?: string
  error?: string
}) {
  const hintId = hint ? `${id}-hint` : undefined
  const errorId = error ? `${id}-error` : undefined
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-sm font-medium">
        {label}
      </label>
      <input
        id={id}
        name={name}
        type={type}
        autoComplete={autoComplete}
        aria-invalid={error ? true : undefined}
        aria-describedby={[hintId, errorId].filter(Boolean).join(" ") || undefined}
        className="w-full rounded-md border border-neutral-400 bg-white px-3 py-2 aria-invalid:border-red-700"
      />
      {hint && (
        <p id={hintId} className="text-sm text-neutral-600">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  )
}

/** Always present, so screen readers announce messages as they appear (R19). */
export function AlertSummary({ children }: { children?: ReactNode }) {
  return (
    <div role="alert" className="text-red-800">
      {children}
    </div>
  )
}

export const submitClass =
  "rounded-md bg-neutral-900 px-4 py-2 font-medium text-white disabled:opacity-60"
