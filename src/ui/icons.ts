import { h, type Component } from 'vue'
import { NIcon } from 'naive-ui'

/** Renders an icon component for menu and dropdown options. */
export function renderIcon(icon: Component) {
  return () => h(NIcon, null, { default: () => h(icon) })
}
