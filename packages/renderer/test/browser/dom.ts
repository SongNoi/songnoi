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
