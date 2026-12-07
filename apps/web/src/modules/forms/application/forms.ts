import { checkVersionHistory, type FormSchema, generateId } from "@songnoi/schema"
import { AppException } from "@/shared/kernel/app-error"
import {
  confirmationName,
  newDraft,
  fieldRegistry,
  latestVersion,
  normalizeName,
  publishReadiness,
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

/** Every method but `addVersion` is scoped to the owner's workspace; publish finds the form first. */
export interface FormRepository {
  workspaceIdOf(ownerId: string): Promise<string>
  insert(f: {
    workspaceId: string
    slug: string
    draftSchema: unknown
  }): Promise<{ id: string } | "slug_taken">
  find(ownerId: string, formId: string): Promise<StoredForm | null>
  saveDraft(ownerId: string, formId: string, draftSchema: unknown): Promise<boolean>
  /**
   * The foreign-key cascade removes every version with the form. With `onlyUnpublished`, a form
   * that has a version is kept and `"published"` returned, so a racing publish wins (R11).
   */
  remove(ownerId: string, formId: string, onlyUnpublished?: boolean): Promise<boolean | "published">
  /** Stores version `version` and touches the form's `updatedAt`; `"conflict"` if it exists (R13). */
  addVersion(
    formId: string,
    version: number,
    schema: FormSchema,
    at: Date,
  ): Promise<"ok" | "conflict">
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
  const mismatch = () =>
    new AppException("VALIDATION_FAILED", "The typed name does not match.", {
      field: "confirmName",
      reason: "mismatch",
    })
  const form = await findOrThrow(forms, input.ownerId, input.formId)
  const unpublished = form.versions.length === 0
  if (!unpublished) {
    const name = confirmationName(form.draftSchema, form.versions, input.placeholder)
    if (normalizeName(input.typedName ?? "") !== normalizeName(name)) throw mismatch()
  }
  const removed = await forms.remove(input.ownerId, input.formId, unpublished)
  // Published after the read: the typed name is now required.
  if (removed === "published") throw mismatch()
  if (!removed) throw notFound()
}

/**
 * Publishes the draft as version n + 1 (R12–R14). Writes nothing until `addVersion`; every
 * refusal is VALIDATION_FAILED with a `PUBLISH_REFUSALS` reason.
 */
export async function publishForm(
  input: { ownerId: string; formId: string },
  { forms }: FormDeps,
): Promise<{ version: number }> {
  const form = await findOrThrow(forms, input.ownerId, input.formId)
  const ready = publishReadiness(form.draftSchema, form.versions)
  if (!ready.ok) {
    throw new AppException("VALIDATION_FAILED", "The draft cannot be published.", {
      reason: ready.reason,
    })
  }
  const history = checkVersionHistory(ready.earlier, ready.schema, fieldRegistry)
  if (!history.ok) {
    const labelOf = (fieldId: unknown) =>
      ready.schema.fields.find((f) => f.fieldId === fieldId)?.label ?? null
    throw new AppException("VALIDATION_FAILED", "The draft conflicts with an earlier version.", {
      reason: "history",
      issues: history.issues.map(({ code, params }) => ({
        code,
        params,
        // A form-level issue (no fieldId) is named by `publish.issues.formLabel` in the UI.
        label: "fieldId" in params ? labelOf(params.fieldId) : null,
      })),
    })
  }
  const version = (latestVersion(form.versions)?.version ?? 0) + 1
  const added = await forms.addVersion(form.id, version, ready.schema, new Date())
  if (added === "conflict") throw new AppException("CONFLICT", "Another publish won; try again.")
  return { version }
}
