import { checkboxField } from "@songnoi/schema"
import { defineFieldUI } from "../api"
import { OptionsControl, OptionsSettings } from "./shared/options"

export const checkboxFieldUI = defineFieldUI(checkboxField, {
  Render: function CheckboxRender(props) {
    return <OptionsControl {...props} kind="checkbox" />
  },
  Settings: function CheckboxSettings(props) {
    return <OptionsSettings {...props} limits />
  },
})
