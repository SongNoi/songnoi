import { textField } from "@songnoi/schema"
import { defineFieldUI } from "../api"
import { LengthSettings, TextControl } from "./shared/text"

export const textFieldUI = defineFieldUI(textField, {
  Render: (props) => <TextControl {...props} multiline={false} />,
  Settings: LengthSettings,
})
