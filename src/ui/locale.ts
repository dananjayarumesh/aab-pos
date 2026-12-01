import { createLocale, enUS } from 'naive-ui'

/** English, without the library's generic "Please Input" / "Please Select" placeholders. */
export const locale = createLocale(
  {
    Input: { placeholder: '' },
    InputNumber: { placeholder: '' },
    Select: { placeholder: '' },
    Cascader: { placeholder: '' },
  },
  enUS,
)
