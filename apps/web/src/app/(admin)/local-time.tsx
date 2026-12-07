"use client"

import { useLocale } from "next-intl"
import { useSyncExternalStore } from "react"

// The zone and locale never change while the page is open, so there is nothing to subscribe to.
const noSubscribe = () => () => undefined

/**
 * A time in the viewer's zone, formatted for the UI locale (`th` shows Buddhist Era years, R18).
 * The server snapshot is a UTC fallback, so hydration never mismatches.
 */
export function LocalTime({ iso }: { iso: string }) {
  const locale = useLocale()
  const text = useSyncExternalStore(
    noSubscribe,
    () =>
      new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(
        new Date(iso),
      ),
    () => `${iso.slice(0, 16).replace("T", " ")} UTC`,
  )
  return <time dateTime={iso}>{text}</time>
}
