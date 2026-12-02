import { describe, expect, it } from 'vitest'
import type { StocktakeLine } from '@/api/types'
import { findLineByCode } from '@/lib/stocktakes'

const line = (id: string, sku: string, barcodes: string[]): StocktakeLine => ({
  variant_id: id,
  name: id,
  sku,
  barcodes,
  unit_type: 'each',
  expected_quantity: '1.000',
  counted_quantity: null,
  variance: null,
  variance_cents: null,
  adjusted_quantity: null,
})

describe('findLineByCode', () => {
  const lines = [line('a', 'RICE-5', ['4791234567890']), line('b', '4791234567890X', ['111'])]
  it('matches a barcode before a SKU', () =>
    expect(findLineByCode(lines, ' 4791234567890 ')?.variant_id).toBe('a'))
  it('falls back to the SKU, ignoring case', () =>
    expect(findLineByCode(lines, 'rice-5')?.variant_id).toBe('a'))
  it('returns null for unknown or empty codes', () => {
    expect(findLineByCode(lines, 'nope')).toBeNull()
    expect(findLineByCode(lines, '  ')).toBeNull()
  })
})
