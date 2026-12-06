import type { FieldUIBinding } from "../api"
import { numberFieldUI } from "./number"
import { ratingFieldUI } from "./rating"
import { textFieldUI } from "./text"
import { textareaFieldUI } from "./textarea"

export { numberFieldUI, ratingFieldUI, textFieldUI, textareaFieldUI }

/** The built-in field UIs, in the order of the schema's built-ins (more are added task by task). */
export const builtInFieldUIs: readonly FieldUIBinding[] = [
  textFieldUI,
  textareaFieldUI,
  numberFieldUI,
  ratingFieldUI,
]
