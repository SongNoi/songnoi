// Text-to-date conversion of the `date` part (spec R12). Pure; only the `includeTime` step reads
// the viewer's local zone.

export interface DateParts {
  day: string
  month: string
  year: string
  hour?: string
  minute?: string
}

export type DateInput =
  { ok: true; value: string | undefined } | { ok: false; error: "invalid_date" | "be_year" }

const toAscii = (text: string) =>
  text.trim().replace(/[๐-๙]/g, (digit) => String(digit.charCodeAt(0) - 0x0e50))
const pad = (n: number, width: number) => String(n).padStart(width, "0")

/** Thai forms ask for the Buddhist Era year (BE = CE + 543); everything else is Gregorian. */
export const isBuddhistEra = (language: string) => language.split("-")[0] === "th"

/**
 * Empty parts are unanswered; any other gap or non-digit is `invalid_date`. In a Thai form a year
 * below 2400 is `be_year` (a Gregorian year typed by habit). `includeTime` builds the instant from
 * the local wall time and returns it as `…Z`.
 */
export function parseDateInput(
  parts: DateParts,
  options: { language: string; includeTime: boolean },
): DateInput {
  const texts = [parts.day, parts.month, parts.year]
  if (options.includeTime) texts.push(parts.hour ?? "", parts.minute ?? "")
  const cleaned = texts.map(toAscii)
  if (cleaned.every((text) => text === "")) return { ok: true, value: undefined }
  if (!cleaned.every((text) => /^\d+$/.test(text))) return { ok: false, error: "invalid_date" }
  const [day = 0, month = 0, shown = 0, hour = 0, minute = 0] = cleaned.map(Number)
  const era = isBuddhistEra(options.language)
  if (era && shown < 2400) return { ok: false, error: "be_year" }
  const year = era ? shown - 543 : shown

  // Calendar check in UTC, so the process zone cannot move the day.
  const calendar = new Date(0)
  calendar.setUTCFullYear(year, month - 1, day)
  const real =
    year >= 1 &&
    year <= 9999 &&
    calendar.getUTCFullYear() === year &&
    calendar.getUTCMonth() === month - 1 &&
    calendar.getUTCDate() === day
  if (!real) return { ok: false, error: "invalid_date" }
  if (!options.includeTime)
    return { ok: true, value: `${pad(year, 4)}-${pad(month, 2)}-${pad(day, 2)}` }

  if (hour > 23 || minute > 59) return { ok: false, error: "invalid_date" }
  const local = new Date(0)
  local.setFullYear(year, month - 1, day) // setFullYear, not the constructor: years 1-99 keep their value
  local.setHours(hour, minute, 0, 0)
  return { ok: true, value: local.toISOString() }
}
