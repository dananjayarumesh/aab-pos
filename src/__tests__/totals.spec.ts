import { describe, expect, it } from 'vitest'
import fixtures from '../../fixtures/totals.json'
import {
  calculateTotals,
  type DiscountInput,
  type LineInput,
  type ServiceChargeInput,
} from '@/lib/totals'

interface Cart {
  name: string
  has_cash: boolean
  lines: LineInput[]
  cart_discount?: DiscountInput
  service_charge?: ServiceChargeInput
  expected: { totals: unknown; lines: unknown; service_charge: unknown }
}

// Quotation previews use the API's totals rules; the shared fixtures pin them.
describe('calculateTotals matches the API fixtures', () => {
  const carts = (fixtures as { carts: Cart[] }).carts

  it('has about fifty carts', () => {
    expect(carts.length).toBeGreaterThanOrEqual(50)
  })

  it.each(carts.map((c) => [c.name, c] as const))('%s', (_name, cart) => {
    const result = calculateTotals(
      cart.lines,
      cart.cart_discount ?? null,
      cart.has_cash,
      cart.service_charge ?? null,
    )
    expect(result.totals).toEqual(cart.expected.totals)
    expect(result.lines).toEqual(cart.expected.lines)
    expect(result.service_charge).toEqual(cart.expected.service_charge)
  })
})
