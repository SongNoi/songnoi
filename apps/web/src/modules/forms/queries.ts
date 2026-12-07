import "server-only"
import { getDb } from "@/shared/infrastructure/db"
import {
  confirmationSource,
  formStatus,
  publishReadiness,
  type PublishRefusal,
  readSchema,
  type StoredVersion,
} from "./domain/form"

// Read side (CQRS-lite, ADR 0005): Prisma directly, every schema through readSchema (R8).
// View models never carry raw JSON.

export type StatusKey =
  "draftOnly" | "published" | "publishedChanges" | "draftUnreadable" | "publishedDraftUnreadable"

/** An `admin.forms.status.*` key and its `{version}` (R9). */
export interface FormStatusView {
  key: StatusKey
  version?: number
}

function statusView(draft: unknown, latest: StoredVersion | undefined): FormStatusView {
  const status = formStatus(draft, latest)
  if (status.kind === "draft_only") {
    return { key: readSchema(draft).ok ? "draftOnly" : "draftUnreadable" }
  }
  const key =
    status.changes === null
      ? "publishedDraftUnreadable"
      : status.changes
        ? "publishedChanges"
        : "published"
  return { key, version: status.version }
}

/** Title and language of the draft, or the placeholder when it cannot be read (R8). */
function draftView(draft: unknown, placeholder: string) {
  const read = readSchema(draft)
  return read.ok
    ? { title: read.schema.meta.title, language: read.schema.meta.language, unreadable: false }
    : { title: placeholder, language: null, unreadable: true }
}

export interface FormListRow {
  id: string
  title: string
  /** `meta.language`, or null when the draft cannot be read (the placeholder is in the UI locale). */
  language: string | null
  unreadable: boolean
  status: FormStatusView
  updatedAt: Date
}

/** Every form in the owner's workspace, most recently updated first (R9). */
export async function listForms(ownerId: string, placeholder: string): Promise<FormListRow[]> {
  const forms = await getDb().form.findMany({
    where: { workspace: { ownerId } },
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      draftSchema: true,
      updatedAt: true,
      versions: { select: { version: true, schema: true }, orderBy: { version: "desc" }, take: 1 },
    },
  })
  return forms.map(({ id, draftSchema, updatedAt, versions }) => ({
    id,
    ...draftView(draftSchema, placeholder),
    status: statusView(draftSchema, versions[0]),
    updatedAt,
  }))
}

export interface FormPage extends Omit<FormListRow, "updatedAt"> {
  /** Null when the draft cannot be read. */
  questionCount: number | null
  /** The name the delete dialog shows and the owner types (R11). */
  confirmName: string
  /** `meta.language` of the schema `confirmName` came from; null for the placeholder (R19). */
  confirmLanguage: string | null
  hasVersions: boolean
  /** Newest first; the placeholder title for a version that cannot be read (R16). */
  versions: { version: number; title: string; language: string | null; publishedAt: Date }[]
  /** Why Publish is disabled, in publish step order (R12, R14); history is checked on publish. */
  publishBlocked: Exclude<PublishRefusal, "history"> | null
}

/** One form for its page, or null when it does not exist in the owner's workspace (R17). */
export async function getFormPage(
  ownerId: string,
  formId: string,
  placeholder: string,
): Promise<FormPage | null> {
  const form = await getDb().form.findFirst({
    where: { id: formId, workspace: { ownerId } },
    select: {
      id: true,
      draftSchema: true,
      versions: {
        select: { version: true, schema: true, publishedAt: true },
        orderBy: { version: "desc" },
      },
    },
  })
  if (!form) return null
  const ready = publishReadiness(form.draftSchema, form.versions)
  const read = readSchema(form.draftSchema)
  const confirm = confirmationSource(form.draftSchema, form.versions, placeholder)
  return {
    id: form.id,
    ...draftView(form.draftSchema, placeholder),
    status: statusView(form.draftSchema, form.versions[0]),
    questionCount: read.ok ? read.schema.fields.length : null,
    confirmName: confirm.name,
    confirmLanguage: confirm.language,
    hasVersions: form.versions.length > 0,
    versions: form.versions.map(({ version, schema, publishedAt }) => {
      const v = readSchema(schema)
      return v.ok
        ? { version, title: v.schema.meta.title, language: v.schema.meta.language, publishedAt }
        : { version, title: placeholder, language: null, publishedAt }
    }),
    publishBlocked: ready.ok ? null : ready.reason,
  }
}
