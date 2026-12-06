// Text-to-number conversion of the `number` part (spec R10). Pure.

export type NumberInput = { ok: true; value: number | undefined } | { ok: false; error: "invalid" }

// Integer part: plain digits or groups of three; then an optional fraction (digits required).
const SHAPE = /^[+-]?(\d{1,3}(,\d{3})+|\d+)(\.\d+)?$/

/** Trims, reads Thai digits, drops grouping commas. Empty is unanswered; anything else is invalid. */
export function parseNumberInput(text: string): NumberInput {
  const trimmed = text.trim()
  if (trimmed === "") return { ok: true, value: undefined }
  const ascii = trimmed.replace(/[๐-๙]/g, (digit) => String(digit.charCodeAt(0) - 0x0e50))
  if (!SHAPE.test(ascii)) return { ok: false, error: "invalid" }
  const value = Number(ascii.replaceAll(",", ""))
  return Number.isFinite(value) ? { ok: true, value } : { ok: false, error: "invalid" }
}
