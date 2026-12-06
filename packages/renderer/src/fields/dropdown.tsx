import { dropdownField } from "@songnoi/schema"
import { defineFieldUI } from "../api"
import { OptionsControl, OptionsSettings } from "./shared/options"

export const dropdownFieldUI = defineFieldUI(dropdownField, {
  Render: function DropdownRender(props) {
    return <OptionsControl {...props} kind="dropdown" />
  },
  Settings: function DropdownSettings(props) {
    return <OptionsSettings {...props} limits={false} />
  },
})
