import { textareaField } from "@songnoi/schema"
import { defineFieldUI } from "../api"
import { TextControl } from "./shared/text"

export const textareaFieldUI = defineFieldUI(textareaField, {
  Render: (props) => <TextControl {...props} multiline />,
  Settings: () => null, // filled in by the Settings task
})
