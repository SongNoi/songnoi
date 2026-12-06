import { act } from "react"
import { userEvent } from "vitest/browser"

// Small DOM and interaction helpers for the FormRenderer tests. Interactions are real browser
// events (Playwright through vitest/browser) wrapped in `act` so React flushes before assertions.

type Step = () => Promise<unknown>
const run = (step: Step) =>
  act(async () => {
    await step()
  })

export const click = (el: Element) => run(() => userEvent.click(el))
export const type = (el: Element, text: string) => run(() => userEvent.type(el, text))
export const clear = (el: Element) => run(() => userEvent.clear(el))
export const tab = () => run(() => userEvent.tab())
export const press = (keys: string) => run(() => userEvent.keyboard(keys))

/** The text of the element(s) an `aria-*` id list points at, joined by a space. */
export function textOfIds(el: Element, attribute: string): string {
  return (el.getAttribute(attribute) ?? "")
    .split(/\s+/)
    .filter(Boolean)
    .map((id) => document.getElementById(id)?.textContent ?? "")
    .join(" ")
}

/** All text inputs under `root`, in document order. */
export const inputs = (root: ParentNode): HTMLInputElement[] =>
  [...root.querySelectorAll("input")].filter((input) => input.type === "text")

/** The text input whose accessible name (`aria-labelledby`) is exactly `label`. */
export function inputOf(root: ParentNode, label: string): HTMLInputElement {
  const found = inputs(root).find((input) => textOfIds(input, "aria-labelledby") === label)
  if (!found) throw new Error(`no input named "${label}"`)
  return found
}

/** The always-present `aria-live` container of the field that owns `input`. */
export function liveRegion(input: Element): Element {
  for (let node = input.parentElement; node; node = node.parentElement) {
    const region = node.querySelector('[aria-live="polite"]')
    if (region) return region
  }
  throw new Error("field has no aria-live container")
}

/** The error text currently shown for the field that owns `input`. */
export const errorOf = (input: Element): string => liveRegion(input).textContent.trim()

export function submitButton(root: ParentNode, text: string): HTMLButtonElement {
  const found = [...root.querySelectorAll("button")].find((b) => b.textContent.trim() === text)
  if (!found) throw new Error(`no button "${text}"`)
  return found
}

/** The error summary: the focused element after a failed submit. */
export const focusedSummary = (): HTMLElement => document.activeElement as HTMLElement

export const summaryLinks = (summary: Element): HTMLAnchorElement[] => [
  ...summary.querySelectorAll("a"),
]

/** The `index`th summary link; throws when the summary has fewer. */
export function linkAt(summary: Element, index: number): HTMLAnchorElement {
  const link = summaryLinks(summary)[index]
  if (!link) throw new Error(`summary has no link ${String(index)}`)
  return link
}

// Accessible name and description computed from the DOM (a small accname subset: enough for the
// renderer's markup, T030). Hidden (`aria-hidden`) descendants and embedded controls add no text.
const EMBEDDED = "input, select, textarea"

function contentOf(root: Element, skip?: Element): string {
  const walk = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? ""
    if (!(node instanceof Element)) return ""
    if (node === skip || node.getAttribute("aria-hidden") === "true" || node.matches(EMBEDDED))
      return ""
    return [...node.childNodes].map(walk).join("")
  }
  return [...root.childNodes].map(walk).join("").replace(/\s+/g, " ").trim()
}

function referenced(el: Element, attribute: string): string {
  return (el.getAttribute(attribute) ?? "")
    .split(/\s+/)
    .filter(Boolean)
    .map((id) => {
      const target = document.getElementById(id)
      return target ? contentOf(target) : ""
    })
    .filter(Boolean)
    .join(" ")
}

/** The accessible name: `aria-labelledby`, `aria-label`, `<label>`, `<legend>`, then own content. */
export function accessibleName(el: Element): string {
  const labelled = referenced(el, "aria-labelledby")
  if (labelled) return labelled
  const label = el.getAttribute("aria-label")?.trim()
  if (label) return label
  if (el instanceof HTMLInputElement || el instanceof HTMLSelectElement) {
    const text = [...(el.labels ?? [])].map((l) => contentOf(l, el)).join(" ")
    if (text) return text
  }
  if (el instanceof HTMLFieldSetElement) {
    const legend = el.querySelector(":scope > legend")
    if (legend) return contentOf(legend)
  }
  return el instanceof HTMLButtonElement ? contentOf(el) : ""
}

/** The accessible description: the text of every element `aria-describedby` points at. */
export const accessibleDescription = (el: Element): string => referenced(el, "aria-describedby")

/** `attribute=id` for every `aria-labelledby` / `aria-describedby` id under `root` with no element. */
export function danglingIds(root: ParentNode): string[] {
  return ["aria-labelledby", "aria-describedby"].flatMap((attribute) =>
    [...root.querySelectorAll(`[${attribute}]`)].flatMap((el) =>
      (el.getAttribute(attribute) ?? "")
        .split(/\s+/)
        .filter((id) => id && !document.getElementById(id))
        .map((id) => `${attribute}=${id}`),
    ),
  )
}
