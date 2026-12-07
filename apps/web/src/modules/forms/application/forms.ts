import { generateId } from "@songnoi/schema"
import { AppException } from "@/shared/kernel/app-error"
import {
  confirmationName,
  newDraft,
  normalizeName,
  readSchema,
  titleProblem,
  withTitle,
} from "../domain/form"

// Forms use cases (plan "Module layout"): plain functions with an injected repository port.

export interface StoredForm {
  id: string
  draftSchema: unknown
  versions: { version: number; schema: unknown; publishedAt: Date }[]
}

/** Every method is scoped to the owner's workspace; `addVersion` arrives with publish (T035). */
export interface FormRepository {
  workspaceIdOf(ownerId: string): Promise<string>
  insert(f: {
    workspaceId: string
    slug: string
    draftSchema: unknown
  }): Promise<{ id: string } | "slug_taken">
  find(ownerId: string, formId: string): Promise<StoredForm | null>
  saveDraft(ownerId: string, formId: string, draftSchema: unknown): Promise<boolean>
  /** The foreign-key cascade removes every version with the form. */
  remove(ownerId: string, formId: string): Promise<boolean>
}

export interface FormDeps {
  forms: FormRepository
}

const SLUG_ATTEMPTS = 3

const notFound = () => new AppException("NOT_FOUND", "Form not found.")

/** The stored title (R6, R10), or VALIDATION_FAILED on `title`. */
function validTitle(title: string): string {
  const reason = titleProblem(title)
  if (reason)
    throw new AppException("VALIDATION_FAILED", "Invalid title.", { field: "title", reason })
  return normalizeName(title)
}

async function findOrThrow(forms: FormRepository, ownerId: string, formId: string) {
  const form = await forms.find(ownerId, formId)
  if (!form) throw notFound()
  return form
}

export async function createForm(
  input: { ownerId: string; title: string; language: string },
  { forms }: FormDeps,
): Promise<{ id: string }> {
  const draftSchema = newDraft(validTitle(input.title), input.language)
  const workspaceId = await forms.workspaceIdOf(input.ownerId)
  // R7: a slug collision is retried with a fresh id and never reaches the owner.
  for (let attempt = 0; attempt < SLUG_ATTEMPTS; attempt++) {
    const result = await forms.insert({ workspaceId, slug: generateId(), draftSchema })
    if (result !== "slug_taken") return result
  }
  throw new AppException("INTERNAL", "Could not create the form.")
}

export async function renameForm(
  input: { ownerId: string; formId: string; title: string },
  { forms }: FormDeps,
): Promise<void> {
  const title = validTitle(input.title)
  const form = await findOrThrow(forms, input.ownerId, input.formId)
  if (!readSchema(form.draftSchema).ok) {
    throw new AppException("VALIDATION_FAILED", "The draft cannot be read.", {
      reason: "draft_unreadable",
    })
  }
  const saved = await forms.saveDraft(
    input.ownerId,
    input.formId,
    withTitle(form.draftSchema, title),
  )
  if (!saved) throw notFound()
}

export async function deleteForm(
  input: { ownerId: string; formId: string; typedName?: string; placeholder: string },
  { forms }: FormDeps,
): Promise<void> {
  const form = await findOrThrow(forms, input.ownerId, input.formId)
  if (form.versions.length > 0) {
    const name = confirmationName(form.draftSchema, form.versions, input.placeholder)
    if (normalizeName(input.typedName ?? "") !== normalizeName(name)) {
      throw new AppException("VALIDATION_FAILED", "The typed name does not match.", {
        field: "confirmName",
        reason: "mismatch",
      })
    }
  }
  if (!(await forms.remove(input.ownerId, input.formId))) throw notFound()
}
