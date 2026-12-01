import { ref } from 'vue'
import { ApiError, type FieldErrors } from '@/api/client'
import { notifyError } from '@/ui/feedback'

/**
 * Server-side validation errors for a form. Inline fields read `feedback()`/`status()`;
 * anything not shown inline is listed by `unmatched()`.
 */
export function useFormErrors() {
  const errors = ref<FieldErrors>({})
  const message = ref<string | null>(null)

  function clear(): void {
    errors.value = {}
    message.value = null
  }

  function feedback(field: string): string | undefined {
    return errors.value[field]?.[0]
  }

  function status(field: string): 'error' | undefined {
    return errors.value[field] ? 'error' : undefined
  }

  /** Messages for fields that aren't displayed inline (e.g. `variants.0.sku`). */
  function unmatched(inline: string[]): string[] {
    return Object.entries(errors.value)
      .filter(([field]) => !inline.includes(field))
      .flatMap(([, messages]) => messages)
  }

  /**
   * Shows an API error on the form. Validation errors (422) with fields stay on the form;
   * everything else becomes a toast. Returns true when the error was a validation error.
   */
  function handle(error: unknown): boolean {
    clear()

    if (error instanceof ApiError && error.status === 422 && Object.keys(error.fields).length > 0) {
      errors.value = error.fields
      message.value = error.message
      return true
    }

    notifyError(error)
    return false
  }

  return { errors, message, clear, feedback, status, unmatched, handle }
}
