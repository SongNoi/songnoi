import type { ComponentType } from "react"
import { describe, expectTypeOf, it } from "vitest"
import { type numberField, ratingField, textField, type FieldAnswer } from "@songnoi/schema"
import {
  defineFieldUI,
  type ChartProps,
  type FieldUIBinding,
  type RenderProps,
  type SettingsProps,
} from "../../src/api"

// T008 — type tests for `defineFieldUI` (AC1, R1). Proven by `pnpm typecheck` (`tsc --noEmit`;
// the package tsconfig includes `test`). Vitest does not run `*.test-d.ts` (its include is
// `test/node/**/*.test.ts`, typecheck mode is off), so every assertion is a compile-time check and
// a `@ts-expect-error` with no error fails the typecheck too. Uses the schema's built-in
// `ratingField` through its public export, as a plugin would.

interface RatingConfig {
  max: number
  icon: "star" | "heart"
}
type RatingRender = RenderProps<RatingConfig, number>

const Rating: ComponentType<RatingRender> = () => null
const TextChart: ComponentType<ChartProps<{ maxLength?: number }>> = () => null
const RatingSettings: ComponentType<SettingsProps<RatingConfig>> = () => null
const RatingChart: ComponentType<ChartProps<RatingConfig>> = () => null
const TextRender: ComponentType<RenderProps<{ maxLength?: number }, string>> = () => null
const TextSettings: ComponentType<SettingsProps<{ maxLength?: number }>> = () => null

describe("AC1: defineFieldUI binds parts to the field's config and answer types", () => {
  it("a matching Render and Settings compile, with and without Chart", () => {
    const withoutChart = defineFieldUI(ratingField, { Render: Rating, Settings: RatingSettings })
    const withChart = defineFieldUI(ratingField, {
      Render: Rating,
      Settings: RatingSettings,
      Chart: RatingChart,
    })
    expectTypeOf(withoutChart.field).toEqualTypeOf<typeof ratingField>()
    expectTypeOf(withChart.field).toEqualTypeOf<typeof ratingField>()
  })

  it("a binding widens into a FieldUIBinding[] list without casts", () => {
    const rating = defineFieldUI(ratingField, { Render: Rating, Settings: RatingSettings })
    const text = defineFieldUI(textField, { Render: TextRender, Settings: TextSettings })
    const list: FieldUIBinding[] = [rating, text]
    expectTypeOf(list).toEqualTypeOf<FieldUIBinding[]>()
  })

  it("a Render for another answer type is a compile error", () => {
    defineFieldUI(ratingField, {
      // @ts-expect-error a string-answer Render does not fit a number-answer field
      Render: TextRender,
      Settings: RatingSettings,
    })
  })

  it("a Settings for another config type is a compile error", () => {
    defineFieldUI(ratingField, {
      Render: Rating,
      // @ts-expect-error a text config does not fit the rating config
      Settings: TextSettings,
    })
  })

  it("a Render for another config type is a compile error", () => {
    const NumberRender: ComponentType<RenderProps<{ integer: boolean }, number>> = () => null
    defineFieldUI(ratingField, {
      // @ts-expect-error the answer type matches but the config does not
      Render: NumberRender,
      Settings: RatingSettings,
    })
  })

  it("a Chart for another config type is a compile error", () => {
    defineFieldUI(ratingField, {
      Render: Rating,
      Settings: RatingSettings,
      // @ts-expect-error a text-config Chart does not fit the rating config
      Chart: TextChart,
    })
  })

  it("the Render and Settings parts are required", () => {
    // @ts-expect-error Settings is missing
    defineFieldUI(ratingField, { Render: Rating })
    // @ts-expect-error Render is missing
    defineFieldUI(ratingField, { Settings: RatingSettings })
  })

  it("the number field's binding takes number answers only", () => {
    expectTypeOf<FieldAnswer<typeof numberField>>().toEqualTypeOf<number>()
  })
})

describe("AC1: RenderProps of a rating-like binding", () => {
  it("RenderProps<C, A> has the documented members", () => {
    expectTypeOf<RatingRender["fieldId"]>().toEqualTypeOf<string>()
    expectTypeOf<RatingRender["config"]>().toEqualTypeOf<RatingConfig>()
    expectTypeOf<RatingRender["value"]>().toEqualTypeOf<number | undefined>()
    expectTypeOf<RatingRender["locale"]>().toEqualTypeOf<"en" | "th">()
    expectTypeOf<RatingRender["language"]>().toEqualTypeOf<string>()
    expectTypeOf<RatingRender["invalid"]>().toEqualTypeOf<boolean>()
    expectTypeOf<RatingRender["required"]>().toEqualTypeOf<boolean>()
    expectTypeOf<RatingRender["ids"]>().toEqualTypeOf<{
      input: string
      label: string
      describedBy: string | undefined
    }>()
    expectTypeOf<RatingRender["upload"]>().toEqualTypeOf<
      ((file: File, fieldId: string) => Promise<string>) | undefined
    >()
    expectTypeOf<RatingRender["onBlur"]>().toEqualTypeOf<() => void>()
  })

  it("onChange takes the answer or undefined and an optional input error key", () => {
    expectTypeOf<RatingRender["onChange"]>().parameters.toEqualTypeOf<
      [
        value: number | undefined,
        inputError?: "invalid" | "invalid_date" | "be_year" | "upload_pending",
      ]
    >()
    expectTypeOf<RatingRender["onChange"]>().returns.toBeVoid()
  })

  it("the answer type comes from the field definition", () => {
    expectTypeOf<FieldAnswer<typeof ratingField>>().toEqualTypeOf<number>()
  })
})

describe("AC1: SettingsProps and ChartProps", () => {
  it("SettingsProps works on a draft: Partial of the config", () => {
    expectTypeOf<SettingsProps<RatingConfig>["value"]>().toEqualTypeOf<Partial<RatingConfig>>()
    expectTypeOf<SettingsProps<RatingConfig>["onChange"]>().parameters.toEqualTypeOf<
      [candidate: Partial<RatingConfig>]
    >()
    expectTypeOf<SettingsProps<RatingConfig>["locale"]>().toEqualTypeOf<"en" | "th">()
  })

  it("ChartProps carries the config and the locale", () => {
    expectTypeOf<ChartProps<RatingConfig>["config"]>().toEqualTypeOf<RatingConfig>()
    expectTypeOf<ChartProps<RatingConfig>["locale"]>().toEqualTypeOf<"en" | "th">()
  })
})
