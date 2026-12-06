import { checkboxField } from "@songnoi/schema"
import { defineFieldUI } from "../api"
import { OptionsControl } from "./shared/options"

export const checkboxFieldUI = defineFieldUI(checkboxField, {
  Render: function CheckboxRender(props) {
    return <OptionsControl {...props} kind="checkbox" />
  },
  Settings: () => null, // filled in by the Settings task
})
