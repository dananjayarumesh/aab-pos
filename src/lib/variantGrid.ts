import type { Item, Variant } from '@/api/types'

/**
 * An item's variants as a grid: rows are the first option's values (e.g. sizes), columns the
 * second's (e.g. colours), in the order they first appear. Same rules as the till's copy.
 */
export interface VariantGrid {
  rowName: string
  colName: string | null
  rows: string[]
  cols: string[]
  cell: (row: string, col: string) => Variant | undefined
}

export function isGridItem(item: Item): boolean {
  const variants = (item.variants ?? []).filter((v) => v.is_active)
  return (
    variants.length > 1 &&
    variants.every((v) => v.option_values && Object.keys(v.option_values).length > 0)
  )
}

export function variantGrid(item: Item): VariantGrid | null {
  if (!isGridItem(item)) return null
  const variants = (item.variants ?? []).filter((v) => v.is_active)
  const [rowName, colName = null] = Object.keys(variants[0]!.option_values ?? {})
  const key = (v: Variant) =>
    `${v.option_values?.[rowName!] ?? ''}\u0000${colName ? (v.option_values?.[colName] ?? '') : ''}`
  const rows: string[] = []
  const cols: string[] = []
  for (const v of variants) {
    const r = v.option_values?.[rowName!] ?? ''
    if (!rows.includes(r)) rows.push(r)
    const c = colName ? (v.option_values?.[colName] ?? '') : ''
    if (!cols.includes(c)) cols.push(c)
  }
  const index = new Map(variants.map((v) => [key(v), v]))
  return {
    rowName: rowName!,
    colName,
    rows,
    cols,
    cell: (row, col) => index.get(`${row}\u0000${col}`),
  }
}
