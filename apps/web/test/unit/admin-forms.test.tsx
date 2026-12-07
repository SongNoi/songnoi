import { NextIntlClientProvider } from "next-intl"
import { act, type ReactNode } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, assert, describe, expect, it, vi } from "vitest"
import { userEvent } from "vitest/browser"
import en from "../../messages/en.json"

// S14 (ADR 0016): each admin form ties its field error to the input (aria-invalid +
// aria-describedby), shows it in the role="alert" region and focuses the field. Runs in Chromium
// (vitest.browser.config.ts); the Server Actions are mocked.
const actions = vi.hoisted(() => ({
  createForm: vi.fn(),
  renameForm: vi.fn(),
  deleteForm: vi.fn(),
}))
vi.mock("@/modules/forms/actions", () => actions)
vi.mock("next/navigation", () => ({
  useRouter: () => ({
    replace: vi.fn(),
    push: vi.fn(),
    refresh: vi.fn(),
    back: vi.fn(),
    prefetch: vi.fn(),
  }),
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
}))

const { CreateForm } = await import("@/app/(admin)/(signed-in)/create-form")
const { RenameForm } = await import("@/app/(admin)/(signed-in)/forms/[formId]/rename-form")
const { DeleteFormDialog } =
  await import("@/app/(admin)/(signed-in)/forms/[formId]/delete-form-dialog")
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const mounted: { root: Root; container: HTMLElement }[] = []
function render(node: ReactNode): HTMLElement {
  const container = document.createElement("div")
  document.body.append(container)
  const root = createRoot(container)
  mounted.push({ root, container })
  act(() => {
    root.render(
      <NextIntlClientProvider locale="en" messages={en} timeZone="Asia/Bangkok">
        {node}
      </NextIntlClientProvider>,
    )
  })
  return container
}

afterEach(() => {
  for (const { root, container } of mounted.splice(0)) {
    act(() => {
      root.unmount()
    })
    container.remove()
  }
  vi.clearAllMocks()
})

function textbox(container: HTMLElement): HTMLInputElement {
  const el = container.querySelector<HTMLInputElement>('input[type="text"]')
  assert(el, "text input")
  return el
}

function button(container: HTMLElement, selector: string): HTMLButtonElement {
  const el = container.querySelector<HTMLButtonElement>(selector)
  assert(el, selector)
  return el
}

/** The input is marked invalid, described by `message`, focused, and `message` is announced. */
async function expectFieldError(container: HTMLElement, message: string) {
  const field = textbox(container)
  await expect.poll(() => field.getAttribute("aria-invalid")).toBe("true")
  const described = (field.getAttribute("aria-describedby") ?? "")
    .split(" ")
    .map((id) => document.getElementById(id)?.textContent ?? "")
  expect(described).toContain(message)
  expect(container.querySelector('[role="alert"]')?.textContent).toBe(message)
  expect(document.activeElement).toBe(field)
}

const validation = (details: object) => ({
  ok: false,
  error: { code: "VALIDATION_FAILED", message: "invalid", details },
})

describe("admin forms field errors (S14)", () => {
  it("create: a blank title is a field error and never calls the server", async () => {
    const container = render(<CreateForm />)
    await userEvent.type(textbox(container), "   ")
    await userEvent.click(button(container, 'button[type="submit"]'))
    await expectFieldError(container, en.admin.forms.titleErrors.blank)
    expect(actions.createForm).not.toHaveBeenCalled()
  })

  it("rename: the server's too-long title is a field error", async () => {
    actions.renameForm.mockResolvedValue(validation({ field: "title", reason: "too_long" }))
    const container = render(<RenameForm formId="f1" title="Old" />)
    await userEvent.type(textbox(container), " name")
    await userEvent.click(button(container, 'button[type="submit"]'))
    await expectFieldError(container, en.admin.forms.titleErrors.tooLong)
    expect(actions.renameForm).toHaveBeenCalledWith({ formId: "f1", title: "Old name" })
  })

  it("delete: the server's name mismatch is a field error on the typed name", async () => {
    actions.deleteForm.mockResolvedValue(validation({ reason: "mismatch" }))
    const container = render(<DeleteFormDialog formId="f1" name="Survey" needsName />)
    await userEvent.click(button(container, "button"))
    await userEvent.type(textbox(container), "Survey")
    await userEvent.click(button(container, 'button[type="submit"]'))
    await expectFieldError(container, en.admin.form.delete.mismatch)
    expect(actions.deleteForm).toHaveBeenCalledWith({ formId: "f1", typedName: "Survey" })
  })
})

describe("admin forms other errors (S14)", () => {
  /** `message` is announced, and the input is not marked invalid. */
  async function expectFormError(container: HTMLElement, message: string) {
    const alert = container.querySelector('[role="alert"]')
    await expect.poll(() => alert?.textContent).toBe(message)
    expect(textbox(container).hasAttribute("aria-invalid")).toBe(false)
  }

  it("create: an unexpected error goes to the alert region", async () => {
    actions.createForm.mockResolvedValue({
      ok: false,
      error: { code: "INTERNAL", message: "boom" },
    })
    const container = render(<CreateForm />)
    await userEvent.type(textbox(container), "Survey")
    await userEvent.click(button(container, 'button[type="submit"]'))
    await expectFormError(container, en.admin.errors.generic)
  })

  it("delete: a form that is gone goes to the alert region", async () => {
    actions.deleteForm.mockResolvedValue({
      ok: false,
      error: { code: "NOT_FOUND", message: "gone" },
    })
    const container = render(<DeleteFormDialog formId="f1" name="Survey" needsName />)
    await userEvent.click(button(container, "button"))
    await userEvent.type(textbox(container), "Survey")
    await userEvent.click(button(container, 'button[type="submit"]'))
    await expectFormError(container, en.admin.errors.notFound)
  })
})
