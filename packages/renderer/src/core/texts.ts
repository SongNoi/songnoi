import type { Issue } from "@songnoi/schema"
import { en } from "../messages/en"
import { th } from "../messages/th"

/** The two shipped languages (R15). */
export type Locale = "en" | "th"

/** A key of the shipped text tables, e.g. `"form.submit"` or `"issue.required"`. */
export type MessageKey = keyof typeof en

/** The shape of a shipped table: every key, plain text. */
export type RendererMessages = Record<MessageKey, string>

/** Host overrides per locale; keys it leaves out keep the shipped text. */
export type MessageOverrides = Partial<Record<Locale, Partial<Record<MessageKey, string>>>>

type ParamValue = string | number | null | undefined | readonly (string | number)[]
/** Values a message can interpolate. */
export type MessageParams = Readonly<Record<string, ParamValue>>

/** What parts receive as `t`. */
export interface Translator {
  /** The text for `key`, with `{param}` placeholders filled from `params`. */
  text(key: MessageKey, params?: MessageParams): string
  /** The text for a schema issue, by its code. */
  issue(issue: Issue): string
}

// Compile-time check: every catalogue code has a text.
export type IssueMessageKey = `issue.${Issue["code"]}` extends MessageKey
  ? `issue.${Issue["code"]}`
  : never

const tables: Record<Locale, RendererMessages> = { en, th }

/** Builds a `Translator` for `locale`, applying `overrides` on top of the shipped table. */
export function createTranslator(locale: Locale, overrides: MessageOverrides = {}): Translator {
  const table: Record<string, string> = { ...tables[locale] }
  const own = overrides[locale]
  if (own) {
    for (const [key, text] of Object.entries(own)) {
      if (Object.hasOwn(table, key) && typeof text === "string") table[key] = text
    }
  }
  const numbers = new Intl.NumberFormat(locale, { numberingSystem: "latn" })
  const plurals = new Intl.PluralRules(locale)
  const lists = new Intl.ListFormat(locale, { type: "conjunction" })

  const show = (value: ParamValue): string => {
    if (typeof value === "number") return numbers.format(value)
    if (Array.isArray(value)) return lists.format(value.map((item: string | number) => show(item)))
    return typeof value === "string" ? value : ""
  }

  // Matching `}` for the `{` at `open`, or -1.
  const close = (s: string, open: number): number => {
    for (let depth = 0, i = open; i < s.length; i++) {
      if (s[i] === "{") depth++
      else if (s[i] === "}" && --depth === 0) return i
    }
    return -1
  }

  const format = (template: string, params: MessageParams, hash?: string): string => {
    let out = ""
    for (let i = 0; i < template.length; i++) {
      const ch = template.charAt(i)
      if (ch === "#" && hash !== undefined) out += hash
      else if (ch !== "{") out += ch
      else {
        const end = close(template, i)
        if (end < 0) {
          out += template.slice(i)
          break
        }
        out += expand(template.slice(i + 1, end), params)
        i = end
      }
    }
    return out
  }

  // `name` or `name, plural, one {…} other {…}`
  const expand = (inner: string, params: MessageParams): string => {
    const head = /^\s*([\w.]+)\s*(?:,\s*plural\s*,)?/.exec(inner)
    if (!head) return ""
    const name = head[1] ?? ""
    const value = Object.hasOwn(params, name) ? params[name] : undefined
    if (!/,\s*plural\s*,/.test(head[0])) return show(value)
    const count = typeof value === "number" ? value : 0
    const branches: Record<string, string> = {}
    const rest = inner.slice(head[0].length)
    for (let i = 0; i < rest.length;) {
      const open = rest.indexOf("{", i)
      if (open < 0) break
      const end = close(rest, open)
      if (end < 0) break
      branches[rest.slice(i, open).trim()] = rest.slice(open + 1, end)
      i = end + 1
    }
    const chosen = branches[plurals.select(count)] ?? branches.other ?? ""
    return format(chosen, params, numbers.format(count))
  }

  const text = (key: MessageKey, params: MessageParams = {}): string =>
    format(table[key] ?? "", params)

  return { text, issue: (issue) => text(`issue.${issue.code}`, issue.params) }
}
