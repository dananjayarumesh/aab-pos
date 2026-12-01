import { createDiscreteApi } from 'naive-ui'
import { ApiError } from '@/api/client'
import { locale } from './locale'
import { themeOverrides } from './theme'

/**
 * App-wide feedback (toasts, confirm dialogs, page loading bar). Screens call these helpers
 * instead of the UI library, so swapping the library only touches this file.
 */
const { message, dialog, loadingBar } = createDiscreteApi(['message', 'dialog', 'loadingBar'], {
  configProviderProps: { themeOverrides, locale },
})

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    return error.message
  }

  return 'Something went wrong. Please try again.'
}

export function notifySuccess(text: string): void {
  message.success(text)
}

export function notifyError(error: unknown): void {
  message.error(errorMessage(error), { duration: 6000, closable: true })
}

export function notifyInfo(text: string): void {
  message.info(text)
}

export interface ConfirmOptions {
  title: string
  content: string
  positiveText?: string
  negativeText?: string
  danger?: boolean
}

/** Resolves true when the user confirms. */
export function confirmAction(options: ConfirmOptions): Promise<boolean> {
  return new Promise((resolve) => {
    const show = options.danger === false ? dialog.info : dialog.warning
    show({
      title: options.title,
      content: options.content,
      positiveText: options.positiveText ?? 'Delete',
      negativeText: options.negativeText ?? 'Cancel',
      onPositiveClick: () => resolve(true),
      onNegativeClick: () => resolve(false),
      onClose: () => resolve(false),
      onMaskClick: () => resolve(false),
    })
  })
}

export const pageLoading = {
  start: () => loadingBar.start(),
  finish: () => loadingBar.finish(),
  error: () => loadingBar.error(),
}
