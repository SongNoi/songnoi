import type { ReactElement } from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"

// Tell React it runs under a test runner so `act` flushes effects and updates.
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const mounted: { root: Root; container: HTMLElement }[] = []

/** Renders `ui` into a fresh container with `createRoot` and returns the container. */
export function render(ui: ReactElement): HTMLElement {
  const container = document.createElement("div")
  document.body.append(container)
  const root = createRoot(container)
  mounted.push({ root, container })
  act(() => {
    root.render(ui)
  })
  return container
}

/** Unmounts everything `render` mounted; call from `afterEach`. */
export function cleanup(): void {
  for (const { root, container } of mounted.splice(0)) {
    act(() => {
      root.unmount()
    })
    container.remove()
  }
}
