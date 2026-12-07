import {
  builtInFields,
  countGraphemes,
  createFieldRegistry,
  CURRENT_SCHEMA_VERSION,
  type EarlierVersion,
  type FormSchema,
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

/** R11, R19: the draft title, else the latest readable version's, else the placeholder (language null). */
export function confirmationSource(
  draft: unknown,
  versions: readonly StoredVersion[],
  placeholder: string,
): { name: string; language: string | null } {
  const newestFirst = [...versions].sort((x, y) => y.version - x.version)
  for (const schema of [draft, ...newestFirst.map((v) => v.schema)]) {
    const read = readSchema(schema)
    if (read.ok) return { name: read.schema.meta.title, language: read.schema.meta.language }
  }
  return { name: placeholder, language: null }
}

export const confirmationName = (
  draft: unknown,
  versions: readonly StoredVersion[],
  placeholder: string,
): string => confirmationSource(draft, versions, placeholder).name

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

export type PublishRefusal = (typeof PUBLISH_REFUSALS)[number]

/** The version with the highest number, or undefined for a never-published form. */
export const latestVersion = <V extends StoredVersion>(versions: readonly V[]): V | undefined =>
  versions.reduce<V | undefined>((max, v) => (max && max.version >= v.version ? max : v), undefined)

/**
 * Publish steps 2–5 (R12, R14; plan "Module layout"), shared by the use case and the page's
 * `publishBlocked`: the first refusal, or the parsed draft and every parsed version.
 */
export function publishReadiness(
  draft: unknown,
  versions: readonly StoredVersion[],
):
  | { ok: false; reason: Exclude<PublishRefusal, "history"> }
  | { ok: true; schema: FormSchema; earlier: EarlierVersion[] } {
  const read = readSchema(draft)
  if (!read.ok) return { ok: false, reason: "draft_unreadable" }
  if (read.schema.fields.length === 0) return { ok: false, reason: "no_questions" }
  const earlier: EarlierVersion[] = []
  for (const { version, schema } of versions) {
    const parsed = readSchema(schema)
    if (!parsed.ok) return { ok: false, reason: "version_unreadable" }
    earlier.push({ version, schema: parsed.schema })
  }
  const latest = latestVersion(versions)
  if (latest && sameSchema(read.schema, latest.schema)) return { ok: false, reason: "no_changes" }
  return { ok: true, schema: read.schema, earlier }
}
