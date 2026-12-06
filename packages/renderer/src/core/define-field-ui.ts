import type { ComponentType, ReactNode } from "react"
import type { FieldAnswer, FieldConfig, FieldDefinition, Issue } from "@songnoi/schema"
import type { Locale, Translator } from "./texts"

// The typed binding between a field definition and its React parts (spec R1; ADR 0007).

/**
 * Uploads a file for the field and resolves to its stored file ID. The renderer does not
 * check the ID: it is untrusted and is validated when the form is submitted.
 */
export type Upload = (file: File, fieldId: string) => Promise<string>

/** Input a part cannot turn into an answer; the renderer shows the matching message. */
export type InputErrorKey = "invalid" | "invalid_date" | "be_year" | "upload_pending"

/** Props of a field's `Render` part. `C` is the parsed config, `A` the answer type. */
export interface RenderProps<C, A> {
  fieldId: string
  config: C
  value: A | undefined
  onChange(value: A | undefined, inputError?: InputErrorKey): void
  /**
   * Report blur explicitly. Call it when focus leaves the control without a DOM `blur` reaching
   * the field wrapper, for example when the control opens a popover rendered in a portal.
   * Without it, "touched" (and so error display on blur) stays wrong.
   */
  onBlur(): void
  /** Chrome language. */
  locale: Locale
  /** Form language (`meta.language`); drives the date era. */
  language: string
  t: Translator
  invalid: boolean
  required: boolean
  ids: { input: string; label: string; describedBy: string | undefined }
  upload: Upload | undefined
}

/** A settings draft is type-shaped only: its values may break config rules. */
export type SettingsDraft<C> = Partial<C>

/** Props of a field's `Settings` part. */
export interface SettingsProps<C> {
  value: SettingsDraft<C>
  onChange(candidate: SettingsDraft<C>): void
  locale: Locale
  t: Translator
  /** Config issues, paths relative to the config. */
  issues: readonly Issue[]
}

/** Props of a field's optional `Chart` part (008 extends it). */
export interface ChartProps<C> {
  config: C
  locale: Locale
}

// Bivariant part type: `ComponentType<P>` is strict in `P`, so a typed binding would not widen into
// `FieldUIBinding`. The method form (as `FieldDefinition` uses) compares parameters bivariantly.
type Part<P> = ComponentType<P> | { bivarianceHack(props: P): ReactNode }["bivarianceHack"]

/** A field definition and its UI parts, as stored in a registry. */
export interface FieldUIBinding<D extends FieldDefinition = FieldDefinition> {
  readonly field: D
  readonly Render: Part<RenderProps<FieldConfig<D>, FieldAnswer<D>>>
  readonly Settings: Part<SettingsProps<FieldConfig<D>>>
  readonly Chart?: Part<ChartProps<FieldConfig<D>>> | undefined
}

/** The parts `defineFieldUI` takes; each is typed from the field's config and answer types. */
export interface FieldUIParts<D extends FieldDefinition> {
  Render: ComponentType<RenderProps<FieldConfig<D>, FieldAnswer<D>>>
  Settings: ComponentType<SettingsProps<FieldConfig<D>>>
  Chart?: ComponentType<ChartProps<FieldConfig<D>>>
}

/** Binds `field` to its React parts. Returns a frozen binding. */
export function defineFieldUI<D extends FieldDefinition>(
  field: D,
  parts: FieldUIParts<D>,
): FieldUIBinding<D> {
  return Object.freeze({ field, ...parts })
}
