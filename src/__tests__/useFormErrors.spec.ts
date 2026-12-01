import { describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/api/client'

const notifyError = vi.fn()
vi.mock('@/ui/feedback', () => ({ notifyError: (e: unknown) => notifyError(e) }))

const { useFormErrors } = await import('@/composables/useFormErrors')

describe('useFormErrors', () => {
  it('keeps validation errors on the form and lists the ones not shown inline', () => {
    const form = useFormErrors()
    const handled = form.handle(
      new ApiError(422, 'validation_failed', 'Invalid', {
        name: ['Name is required.'],
        'variants.0.sku': ['SKU taken.'],
      }),
    )

    expect(handled).toBe(true)
    expect(form.feedback('name')).toBe('Name is required.')
    expect(form.status('name')).toBe('error')
    expect(form.status('price_cents')).toBeUndefined()
    expect(form.unmatched(['name'])).toEqual(['SKU taken.'])
    expect(notifyError).not.toHaveBeenCalled()
  })

  it('shows other errors as a toast', () => {
    const form = useFormErrors()
    const error = new ApiError(422, 'limit_reached', 'Your plan allows 1 store(s).')

    expect(form.handle(error)).toBe(false)
    expect(notifyError).toHaveBeenCalledWith(error)
    expect(form.errors.value).toEqual({})
  })
})
