import { describe, expect, it } from "vitest"
import { parseNumberInput } from "../../src/fields/shared/number-input"

// T018 (AC12, R10): the pure text-to-number conversion behind the `number` part. Contract:
// `{ ok: true, value }` with a JSON number, or `value: undefined` for empty input (unanswered);
// `{ ok: false, error: "invalid" }` for anything else. The result is never a string.

describe("AC12: accepted input becomes a JSON number", () => {
  it.each([
    ["๑๒๓", 123],
    ["1,234.5", 1234.5],
    ["-๐.๕", -0.5],
    ["+7", 7],
    ["  42  ", 42],
    ["0", 0],
    ["1,234,567", 1234567],
    ["๑,๒๓๔.๕๖", 1234.56],
    ["-12.50", -12.5],
    ["007", 7],
  ])("%j gives %j", (text, value) => {
    expect(parseNumberInput(text)).toEqual({ ok: true, value })
  })
})

describe("AC12: empty input is unanswered", () => {
  it.each(["", "   ", "\t\n"])("%j gives undefined", (text) => {
    expect(parseNumberInput(text)).toEqual({ ok: true, value: undefined })
  })
})

describe("AC12: anything else is invalid, never a string", () => {
  it.each([
    "1,2",
    "1e3",
    "12abc",
    "--1",
    "+-1",
    "abc",
    "-",
    "+",
    ".5",
    "5.",
    "1.2.3",
    "1,23,456",
    "1234,567",
    ",123",
    "1,234,",
    "1 000",
    "Infinity",
    "NaN",
    "0x10",
    "1_000",
    "1,234.5,6",
    "๑e๓",
    "1" + "0".repeat(400),
  ])("%j gives invalid", (text) => {
    expect(parseNumberInput(text)).toEqual({ ok: false, error: "invalid" })
  })
})
