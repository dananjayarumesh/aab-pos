import type { GlobalThemeOverrides } from 'naive-ui'

/** AdminLTE-style look: dark sidebar, white top bar, blue accent. */
export const themeOverrides: GlobalThemeOverrides = {
  common: {
    primaryColor: '#2563eb',
    primaryColorHover: '#3b82f6',
    primaryColorPressed: '#1d4ed8',
    primaryColorSuppl: '#3b82f6',
    borderRadius: '6px',
    fontFamily:
      'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, "Noto Sans Sinhala", sans-serif',
  },
  Layout: {
    siderColorInverted: '#1f2937',
    headerColor: '#ffffff',
  },
  Menu: {
    itemColorActiveInverted: '#2563eb',
    itemColorActiveHoverInverted: '#1d4ed8',
  },
}
