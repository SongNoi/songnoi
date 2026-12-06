import { choiceField } from "@songnoi/schema"
import { defineFieldUI } from "../api"
import { OptionsControl, OptionsSettings } from "./shared/options"

export const choiceFieldUI = defineFieldUI(choiceField, {
  Render: function ChoiceRender(props) {
    return <OptionsControl {...props} kind="choice" />
  },
  Settings: function ChoiceSettings(props) {
    return <OptionsSettings {...props} limits={false} />
  },
})
