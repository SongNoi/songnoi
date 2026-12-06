import { choiceField } from "@songnoi/schema"
import { defineFieldUI } from "../api"
import { OptionsControl } from "./shared/options"

export const choiceFieldUI = defineFieldUI(choiceField, {
  Render: function ChoiceRender(props) {
    return <OptionsControl {...props} kind="choice" />
  },
  Settings: () => null, // filled in by the Settings task
})
