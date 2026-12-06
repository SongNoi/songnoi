import type { FieldUIBinding } from "../api"
import { checkboxFieldUI } from "./checkbox"
import { choiceFieldUI } from "./choice"
import { dateFieldUI } from "./date"
import { dropdownFieldUI } from "./dropdown"
import { fileFieldUI } from "./file"
import { numberFieldUI } from "./number"
import { ratingFieldUI } from "./rating"
import { textFieldUI } from "./text"
import { textareaFieldUI } from "./textarea"

export {
  checkboxFieldUI,
  choiceFieldUI,
  dateFieldUI,
  dropdownFieldUI,
  fileFieldUI,
  numberFieldUI,
  ratingFieldUI,
  textFieldUI,
  textareaFieldUI,
}

/** The built-in field UIs, in the order of the schema's built-ins. */
export const builtInFieldUIs: readonly FieldUIBinding[] = [
  textFieldUI,
  textareaFieldUI,
  numberFieldUI,
  ratingFieldUI,
  choiceFieldUI,
  dropdownFieldUI,
  checkboxFieldUI,
  dateFieldUI,
  fileFieldUI,
]
