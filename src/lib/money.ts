/** LKR amounts travel as integer cents. These helpers convert at the UI edges only. */

const formatter = new Intl.NumberFormat('en-LK', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

/** 125050 → "Rs 1,250.50" */
export function formatMoney(cents: number | null | undefined): string {
  if (cents === null || cents === undefined) {
    return '—'
  }

  return `Rs ${formatter.format(cents / 100)}`
}

/** 125050 → 1250.5 (for number inputs) */
export function centsToRupees(cents: number | null | undefined): number | null {
  return cents === null || cents === undefined ? null : cents / 100
}

/** 1250.5 → 125050. Rounds to the nearest cent so float input errors never leak through. */
export function rupeesToCents(rupees: number | null | undefined): number | null {
  return rupees === null || rupees === undefined || Number.isNaN(rupees)
    ? null
    : Math.round(rupees * 100)
}

/** 1800 bps → "18%" / 1250 → "12.5%" */
export function formatRate(bps: number): string {
  return `${Number((bps / 100).toFixed(2))}%`
}

/** 18 (%) → 1800 bps */
export function percentToBps(percent: number | null | undefined): number | null {
  return percent === null || percent === undefined ? null : Math.round(percent * 100)
}
