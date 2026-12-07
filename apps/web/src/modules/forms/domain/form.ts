import {
  builtInFields,
  countGraphemes,
  createFieldRegistry,
  CURRENT_SCHEMA_VERSION,
  type IssueCode,
  parseFormSchema,
} from "@songnoi/schema"

// Pure form rules (spec 003; plan "Module layout"). Imports only zod and @songnoi/schema.

export const fieldRegistry = createFieldRegistry(builtInFields)

/** Every stored schema (draft or version) is read only through this (R8). */
export const readSchema = (raw: unknown) => parseFormSchema(raw, fieldRegistry)

/** The stored form of a title or a typed confirmation name (R6, R10, R11). */
export const normalizeName = (s: string) => s.trim().normalize("NFC")

export const MAX_TITLE_GRAPHEMES = 200

/** Checked on the normalised title, so the length counts what is stored (R6, R10). */
export function titleProblem(title: string): "blank" | "too_long" | undefined {
  const name = normalizeName(title)
  if (name === "") return "blank"
  if (countGraphemes(name) > MAX_TITLE_GRAPHEMES) return "too_long"
  return undefined
}

export function newDraft(title: string, language: string) {
  return { schemaVersion: CURRENT_SCHEMA_VERSION, meta: { title, language }, fields: [] }
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v)
const record = (v: unknown) => (isRecord(v) ? v : {})

/** A copy of the raw draft with only `meta.title` replaced; never the parsed output. */
export function withTitle(raw: unknown, title: string): Record<string, unknown> {
  return { ...record(raw), meta: { ...record(record(raw).meta), title } }
}

/** Recursive JSON equality; jsonb reorders object keys, so JSON.stringify would be unsafe. */
export function sameSchema(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (Array.isArray(a)) {
    return Array.isArray(b) && a.length === b.length && a.every((v, i) => sameSchema(v, b[i]))
  }
  if (!isRecord(a) || !isRecord(b)) return false
  const keys = Object.keys(a)
  return (
    keys.length === Object.keys(b).length &&
    keys.every((k) => Object.hasOwn(b, k) && sameSchema(a[k], b[k]))
  )
}

export interface StoredVersion {
  version: number
  schema: unknown
}

export type FormStatus =
  { kind: "draft_only" } | { kind: "published"; version: number; changes: boolean | null }

/**
 * The readable draft, as parsed, against the latest version's raw stored data (R9, spec N1);
 * `changes` is null when the draft cannot be read.
 */
export function formStatus(draft: unknown, latest: StoredVersion | undefined): FormStatus {
  if (!latest) return { kind: "draft_only" }
  const parsed = readSchema(draft)
  return {
    kind: "published",
    version: latest.version,
    changes: parsed.ok ? !sameSchema(parsed.schema, latest.schema) : null,
  }
}

/** R11: the draft title, else the latest readable version's title, else the placeholder. */
export function confirmationName(
  draft: unknown,
  versions: readonly StoredVersion[],
  placeholder: string,
): string {
  const fromDraft = readSchema(draft)
  if (fromDraft.ok) return fromDraft.schema.meta.title
  const newestFirst = [...versions].sort((x, y) => y.version - x.version)
  for (const { schema } of newestFirst) {
    const read = readSchema(schema)
    if (read.ok) return read.schema.meta.title
  }
  return placeholder
}

/** Every code checkVersionHistory can return; the UI has a message for each (R12). */
export const PUBLISH_ISSUE_CODES = [
  "field_type_changed",
  "field_kind_changed",
  "field_config_incompatible",
  "unknown_field_type",
  "invalid",
  "duplicate",
] as const satisfies readonly IssueCode[]

/** Why publish refuses (R12, R14). */
export const PUBLISH_REFUSALS = [
  "draft_unreadable",
  "no_questions",
  "no_changes",
  "version_unreadable",
  "history",
] as const
