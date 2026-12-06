import { dropdownField } from "@songnoi/schema"
import { defineFieldUI } from "../api"
import { OptionsControl } from "./shared/options"

export const dropdownFieldUI = defineFieldUI(dropdownField, {
  Render: function DropdownRender(props) {
    return <OptionsControl {...props} kind="dropdown" />
  },
  Settings: () => null, // filled in by the Settings task
})
