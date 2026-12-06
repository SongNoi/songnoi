import { textareaField } from "@songnoi/schema"
import { defineFieldUI } from "../api"
import { LengthSettings, TextControl } from "./shared/text"

export const textareaFieldUI = defineFieldUI(textareaField, {
  Render: (props) => <TextControl {...props} multiline />,
  Settings: LengthSettings,
})
