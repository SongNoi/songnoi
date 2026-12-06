import { textField } from "@songnoi/schema"
import { defineFieldUI } from "../api"
import { TextControl } from "./shared/text"

export const textFieldUI = defineFieldUI(textField, {
  Render: (props) => <TextControl {...props} multiline={false} />,
  Settings: () => null, // filled in by the Settings task
})
