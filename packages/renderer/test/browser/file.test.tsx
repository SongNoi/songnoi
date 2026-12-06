import { act } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { userEvent } from "vitest/browser"
import { createFieldUIRegistry, FormRenderer, type Upload } from "../../src/api"
import { createTranslator, type Locale } from "../../src/core/texts"
import { fileFieldUI } from "../../src/fields/file"
import { en } from "../../src/messages/en"
import { th } from "../../src/messages/th"
import { typedSchema } from "../fixtures/typed-schema"
import { click, submitButton } from "./dom"
import { cleanup, render } from "./render-helper"

// T024: file field with a fake `upload` (AC17) and without (AC18). Texts by key.
afterEach(cleanup)

const registry = createFieldUIRegistry([fileFieldUI])
const MB = 1_000_000

const file = (name: string, type: string, size = 3) =>
  new File([new Uint8Array(size)], name, { type })
const pdf = (name: string) => file(name, "application/pdf")

function mount(opts: {
  config?: Record<string, unknown>
  required?: boolean
  upload?: Upload
  locale?: Locale
}) {
  const locale = opts.locale ?? "en"
  const tx = locale === "th" ? th : en
  const onSubmit = vi.fn<(answers: Record<string, unknown>) => unknown>()
  const schema = typedSchema(registry, [
    {
      fieldId: "docs",
      type: "file",
      label: "Documents",
      ...(opts.required ? { required: true } : {}),
      config: opts.config ?? {},
    },
  ])
  const container = render(
    <FormRenderer
      schema={schema}
      registry={registry}
      locale={locale}
      onSubmit={onSubmit}
      {...(opts.upload ? { upload: opts.upload } : {})}
    />,
  )
  return {
    container,
    onSubmit,
    t: createTranslator(locale),
    tx,
    submit: () => click(submitButton(container, tx["form.submit"])),
    picker: () => container.querySelector<HTMLInputElement>('input[type="file"]'),
    pick: (...files: File[]) =>
      act(async () => {
        const input = container.querySelector<HTMLInputElement>('input[type="file"]')
        if (!input) throw new Error("no file input")
        await userEvent.upload(input, files)
      }),
    status: () => container.querySelector('[role="status"]')?.textContent ?? "",
    remove: (name: string) => {
      const text = createTranslator(locale).text("field.file.remove", { name })
      const button = [...container.querySelectorAll("button")].find(
        (b) => (b.getAttribute("aria-label") ?? b.textContent).trim() === text,
      )
      if (!button) throw new Error(`no remove button "${text}"`)
      return click(button)
    },
    errorText: () => container.querySelector('[aria-live="polite"]')?.textContent.trim() ?? "",
  }
}

/** An upload that resolves each call by hand; `ids` fall back to `id-<name>`. */
function manualUpload() {
  const calls: { file: File; fieldId: string; resolve(id: string): void; reject(): void }[] = []
  const upload: Upload = (f, fieldId) =>
    new Promise<string>((resolve, reject) => {
      calls.push({
        file: f,
        fieldId,
        resolve,
        reject: () => {
          reject(new Error("boom"))
        },
      })
    })
  return { upload, calls }
}
const settle = () =>
  act(async () => {
    await new Promise((r) => setTimeout(r, 0))
  })
const instant: Upload = (f) => Promise.resolve(`id-${f.name}`)

describe("AC17: file with an upload function", () => {
  it("shows a picker button in the renderer's language, and a visually hidden native input", () => {
    const form = mount({ upload: instant, config: { maxFiles: 3 } })
    const input = form.picker()
    expect(input?.multiple).toBe(true)
    expect(input?.getAttribute("aria-hidden")).toBe("true")
    expect(input?.tabIndex).toBe(-1)
    const choose = form.t.text("field.file.choose", { n: 3 })
    expect(
      [...form.container.querySelectorAll("button")].map((b) => b.textContent.trim()),
    ).toContain(choose)
  })

  it("is single-file by default and passes allowedTypes as accept", () => {
    const form = mount({
      upload: instant,
      config: { allowedTypes: ["image/*", "application/pdf"] },
    })
    expect(form.picker()?.multiple).toBe(false)
    expect(form.picker()?.accept).toContain("image/*")
    expect(form.picker()?.accept).toContain("application/pdf")
  })

  it("calls upload with the file and the fieldId, and submits the IDs in pick order", async () => {
    const upload = vi.fn<Upload>((f) => Promise.resolve(`id-${f.name}`))
    const form = mount({ upload, config: { maxFiles: 3 } })
    await form.pick(pdf("a.pdf"), pdf("b.pdf"))
    await form.pick(pdf("c.pdf"))
    expect(upload).toHaveBeenCalledTimes(3)
    expect(upload.mock.calls.map(([f, id]) => [f.name, id])).toEqual([
      ["a.pdf", "docs"],
      ["b.pdf", "docs"],
      ["c.pdf", "docs"],
    ])
    await settle()
    await form.submit()
    expect(form.onSubmit).toHaveBeenCalledWith({ docs: ["id-a.pdf", "id-b.pdf", "id-c.pdf"] })
  })

  it("keeps pick order even when a later upload finishes first", async () => {
    const { upload, calls } = manualUpload()
    const form = mount({ upload, config: { maxFiles: 2 } })
    await form.pick(pdf("a.pdf"), pdf("b.pdf"))
    expect(calls.map((c) => c.file.name)).toEqual(["a.pdf", "b.pdf"])
    await act(async () => {
      calls[1]?.resolve("id-b")
      await Promise.resolve()
    })
    await act(async () => {
      calls[0]?.resolve("id-a")
      await Promise.resolve()
    })
    await form.submit()
    expect(form.onSubmit).toHaveBeenCalledWith({ docs: ["id-a", "id-b"] })
  })

  it("removing a file drops its ID, shows no delete call, and keeps the others", async () => {
    const upload = vi.fn<Upload>((f) => Promise.resolve(`id-${f.name}`))
    const form = mount({ upload, config: { maxFiles: 3 } })
    await form.pick(pdf("a.pdf"), pdf("b.pdf"))
    await settle()
    expect(form.container.textContent).toContain("a.pdf")
    await form.remove("a.pdf")
    expect(form.container.textContent).not.toContain("a.pdf")
    expect(form.container.textContent).toContain("b.pdf")
    await form.submit()
    expect(form.onSubmit).toHaveBeenCalledWith({ docs: ["id-b.pdf"] })
    expect(upload).toHaveBeenCalledTimes(2)
  })

  it("removing the only file leaves an optional field without a key", async () => {
    const form = mount({ upload: instant })
    await form.pick(pdf("a.pdf"))
    await settle()
    await form.remove("a.pdf")
    await form.submit()
    expect(form.onSubmit).toHaveBeenCalledWith({})
  })

  it("refuses picks beyond maxFiles before upload (counting the kept files), naming the file", async () => {
    const upload = vi.fn<Upload>((f) => Promise.resolve(`id-${f.name}`))
    const form = mount({ upload, config: { maxFiles: 2 } })
    await form.pick(pdf("a.pdf"))
    await form.pick(pdf("b.pdf"), pdf("c.pdf"))
    expect(upload.mock.calls.map(([f]) => f.name)).toEqual(["a.pdf", "b.pdf"])
    expect(form.status()).toContain(form.t.text("field.file.too_many", { name: "c.pdf" }))
    await settle()
    await form.submit()
    expect(form.onSubmit).toHaveBeenCalledWith({ docs: ["id-a.pdf", "id-b.pdf"] })
  })

  it("refuses a file over maxSize before upload, with the limit in MB", async () => {
    const upload = vi.fn<Upload>((f) => Promise.resolve(`id-${f.name}`))
    const form = mount({ upload, config: { maxFiles: 2, maxSize: MB } })
    await form.pick(file("big.pdf", "application/pdf", 2 * MB), pdf("small.pdf"))
    expect(upload.mock.calls.map(([f]) => f.name)).toEqual(["small.pdf"])
    expect(form.status()).toContain(
      form.t.text("field.file.too_large", { name: "big.pdf", max: 1 }),
    )
  })

  it("refuses a file over maxSize 2_000_000 with a 2 MB limit (MB is 10^6 bytes)", async () => {
    const upload = vi.fn<Upload>((f) => Promise.resolve(`id-${f.name}`))
    const form = mount({ upload, config: { maxFiles: 2, maxSize: 2_000_000 } })
    await form.pick(file("big.pdf", "application/pdf", 2_000_001), pdf("small.pdf"))
    expect(upload.mock.calls.map(([f]) => f.name)).toEqual(["small.pdf"])
    expect(form.status()).toContain(
      form.t.text("field.file.too_large", { name: "big.pdf", max: 2 }),
    )
  })

  it("refuses a type outside allowedTypes (exact and type/* match) before upload", async () => {
    const upload = vi.fn<Upload>((f) => Promise.resolve(`id-${f.name}`))
    const form = mount({
      upload,
      config: { maxFiles: 3, allowedTypes: ["image/*", "application/pdf"] },
    })
    await form.pick(file("notes.txt", "text/plain"), file("pic.png", "image/png"), pdf("doc.pdf"))
    expect(upload.mock.calls.map(([f]) => f.name)).toEqual(["pic.png", "doc.pdf"])
    expect(form.status()).toContain(form.t.text("field.file.wrong_type", { name: "notes.txt" }))
  })

  it("calls upload for nothing when every pick is refused", async () => {
    const upload = vi.fn<Upload>(() => Promise.resolve("x"))
    const form = mount({ upload, config: { allowedTypes: ["image/*"] } })
    await form.pick(pdf("a.pdf"))
    expect(upload).not.toHaveBeenCalled()
    expect(form.status()).toContain(form.t.text("field.file.wrong_type", { name: "a.pdf" }))
    await form.submit()
    expect(form.onSubmit).toHaveBeenCalledWith({})
  })

  it("shows the uploading state while pending and the uploaded state when done", async () => {
    const { upload, calls } = manualUpload()
    const form = mount({ upload })
    await form.pick(pdf("a.pdf"))
    expect(form.container.textContent).toContain(en["field.file.uploading"])
    await act(async () => {
      calls[0]?.resolve("id-a")
      await Promise.resolve()
    })
    expect(form.container.textContent).not.toContain(en["field.file.uploading"])
    expect(form.container.textContent).toContain(en["field.file.done"])
  })

  it("refuses submit while an upload is pending, with a message at the field, then submits once done", async () => {
    const { upload, calls } = manualUpload()
    const form = mount({ upload })
    await form.pick(pdf("a.pdf"))
    await form.submit()
    expect(form.onSubmit).not.toHaveBeenCalled()
    expect(form.errorText()).toBe(en["input.upload_pending"])

    await act(async () => {
      calls[0]?.resolve("id-a")
      await Promise.resolve()
    })
    await form.submit()
    expect(form.onSubmit).toHaveBeenCalledWith({ docs: ["id-a"] })
  })

  it.each([
    ["a rejection", (calls: ReturnType<typeof manualUpload>["calls"]) => calls[0]?.reject()],
    ["an empty ID", (calls: ReturnType<typeof manualUpload>["calls"]) => calls[0]?.resolve("")],
  ])("%s shows the failed text and adds no ID", async (_name, finish) => {
    const { upload, calls } = manualUpload()
    const form = mount({ upload })
    await form.pick(pdf("a.pdf"))
    await act(async () => {
      finish(calls)
      await Promise.resolve()
    })
    expect(form.container.textContent).toContain(en["field.file.failed"])
    expect(form.container.textContent).not.toContain(en["field.file.uploading"])
    await form.submit()
    expect(form.onSubmit).toHaveBeenCalledWith({})
  })

  it("a failed upload does not block submit of the other files, and a required field with only failures says required", async () => {
    const upload: Upload = (f) =>
      f.name === "bad.pdf" ? Promise.reject(new Error("x")) : Promise.resolve(`id-${f.name}`)
    const form = mount({ upload, required: true, config: { maxFiles: 2 } })
    await form.pick(pdf("bad.pdf"))
    await settle()
    await form.submit()
    expect(form.onSubmit).not.toHaveBeenCalled()
    expect(form.errorText()).toBe(form.t.issue({ code: "required", params: {}, path: [] }))
    await form.pick(pdf("ok.pdf"))
    await settle()
    await form.submit()
    expect(form.onSubmit).toHaveBeenCalledWith({ docs: ["id-ok.pdf"] })
  })

  it("shows Thai file names and the Thai remove and uploading text in a th chrome", async () => {
    const { upload } = manualUpload()
    const form = mount({ upload, locale: "th" })
    await form.pick(pdf("รายงาน.pdf"))
    expect(form.container.textContent).toContain("รายงาน.pdf")
    expect(form.container.textContent).toContain(th["field.file.uploading"])
    await form.remove("รายงาน.pdf")
    expect(form.container.textContent).not.toContain("รายงาน.pdf")
  })
})

describe("AC18: file without an upload function", () => {
  it("shows the unavailable notice and no picker", () => {
    const form = mount({})
    expect(form.container.textContent).toContain(en["field.file.unavailable"])
    expect(form.picker()).toBeNull()
  })

  it("shows the notice in Thai in a th chrome", () => {
    const form = mount({ locale: "th" })
    expect(form.container.textContent).toContain(th["field.file.unavailable"])
  })

  it("a required file field blocks submit with required", async () => {
    const form = mount({ required: true })
    await form.submit()
    expect(form.onSubmit).not.toHaveBeenCalled()
    expect(form.errorText()).toBe(form.t.issue({ code: "required", params: {}, path: [] }))
  })

  it("an optional file field submits without the key", async () => {
    const form = mount({})
    await form.submit()
    expect(form.onSubmit).toHaveBeenCalledWith({})
  })
})
