/**
 * Sale totals, matching the API's TotalsCalculator exactly (rules in fixtures/README.md,
 * pinned by fixtures/totals.json). The server recomputes every sale and rejects a mismatch,
 * so this must stay in lockstep with the PHP version. Integer cents only: rationals are rounded
 * half-up with BigInt, never with floats.
 */

export interface TaxInput {
  rate_bps: number
  is_inclusive: boolean
}

export interface DiscountInput {
  type: 'percent' | 'fixed'
  /** Basis points for percent, cents for fixed. */
  value: number
}

export interface LineInput {
  unit_price_cents: number
  /** Decimal string with up to 3 decimals, e.g. "1.235". */
  quantity: string
  taxes: TaxInput[]
  discount?: DiscountInput | null
}

/** Dine-in service charge: a % of the pre-tax amount, with its own taxes added on top. */
export interface ServiceChargeInput {
  rate_bps: number
  taxes: { rate_bps: number }[]
}

export interface ServiceChargeTotals {
  service_charge_cents: number
  taxes_cents: number[]
  total_cents: number
}

export interface Totals {
  subtotal_cents: number
  discount_cents: number
  service_charge_cents: number
  tax_cents: number
  total_cents: number
  rounding_cents: number
  amount_due_cents: number
}

export interface LineTotals {
  gross_cents: number
  discount_cents: number
  tax_cents: number
  line_total_cents: number
  taxes_cents: number[]
}

/** Round numerator/denominator half-up (both non-negative). */
export function roundDiv(numerator: bigint, denominator: bigint): bigint {
  return (2n * numerator + denominator) / (2n * denominator)
}

/** "1.235" → 1235n (thousandths). */
export function toMilli(quantity: string): bigint {
  const match = /^(\d+)(?:\.(\d{1,3}))?$/.exec(quantity.trim())
  if (!match) {
    throw new Error(`Invalid quantity "${quantity}"`)
  }
  return BigInt(match[1]!) * 1000n + BigInt((match[2] ?? '').padEnd(3, '0'))
}

/** 1235n → "1.235" */
export function fromMilli(milli: bigint): string {
  const whole = milli / 1000n
  const frac = (milli % 1000n).toString().padStart(3, '0')
  return `${whole}.${frac}`
}

function discountOf(discount: DiscountInput | null | undefined, amount: bigint): bigint {
  if (!discount || amount === 0n) {
    return 0n
  }
  return discount.type === 'percent'
    ? roundDiv(amount * BigInt(discount.value), 10000n)
    : BigInt(Math.min(discount.value, Number(amount)))
}

/** Splits the cart discount over lines in proportion to their net amounts (largest remainder). */
function allocate(cartDiscount: bigint, net: bigint[]): bigint[] {
  const total = net.reduce((a, b) => a + b, 0n)
  const allocation = net.map(() => 0n)

  if (cartDiscount === 0n || total === 0n) {
    return allocation
  }

  const remainders = net.map((amount, i) => {
    const product = cartDiscount * amount
    allocation[i] = product / total
    return product % total
  })

  let left = cartDiscount - allocation.reduce((a, b) => a + b, 0n)
  const order = net
    .map((_, i) => i)
    .sort((a, b) =>
      remainders[b]! > remainders[a]! ? 1 : remainders[b]! < remainders[a]! ? -1 : a - b,
    )

  for (const i of order) {
    if (left <= 0n) break
    allocation[i]! += 1n
    left -= 1n
  }

  return allocation
}

function taxesOf(
  taxable: bigint,
  rates: TaxInput[],
): { taxes: bigint[]; lineTax: bigint; exclusive: bigint; base: bigint } {
  const inclusiveBps = rates.reduce((sum, r) => sum + (r.is_inclusive ? r.rate_bps : 0), 0)
  const base = roundDiv(taxable * 10000n, BigInt(10000 + inclusiveBps))
  const inclusiveTotal = taxable - base

  let lastInclusive = -1
  rates.forEach((r, j) => {
    if (r.is_inclusive) lastInclusive = j
  })

  let given = 0n
  let exclusive = 0n
  const taxes = rates.map((rate, j) => {
    let amount: bigint
    if (rate.is_inclusive) {
      amount =
        j === lastInclusive
          ? inclusiveTotal - given
          : roundDiv(base * BigInt(rate.rate_bps), 10000n)
      given += amount
    } else {
      amount = roundDiv(base * BigInt(rate.rate_bps), 10000n)
      exclusive += amount
    }
    return amount
  })

  return { taxes, lineTax: inclusiveTotal + exclusive, exclusive, base }
}

export function calculateTotals(
  lines: LineInput[],
  cartDiscount: DiscountInput | null | undefined,
  hasCash: boolean,
  serviceCharge: ServiceChargeInput | null = null,
): { totals: Totals; lines: LineTotals[]; service_charge: ServiceChargeTotals | null } {
  const gross = lines.map((l) => roundDiv(BigInt(l.unit_price_cents) * toMilli(l.quantity), 1000n))
  const lineDiscount = lines.map((l, i) => discountOf(l.discount, gross[i]!))
  const net = gross.map((g, i) => g - lineDiscount[i]!)
  const allocation = allocate(
    discountOf(
      cartDiscount,
      net.reduce((a, b) => a + b, 0n),
    ),
    net,
  )

  let subtotal = 0n
  let discount = 0n
  let tax = 0n
  let total = 0n
  let serviceBase = 0n

  const out: LineTotals[] = lines.map((line, i) => {
    const taxable = net[i]! - allocation[i]!
    const { taxes, lineTax, exclusive, base } = taxesOf(taxable, line.taxes)
    serviceBase += base
    const lineTotal = taxable + exclusive

    subtotal += gross[i]!
    discount += lineDiscount[i]! + allocation[i]!
    tax += lineTax
    total += lineTotal

    return {
      gross_cents: Number(gross[i]),
      discount_cents: Number(lineDiscount[i]! + allocation[i]!),
      tax_cents: Number(lineTax),
      line_total_cents: Number(lineTotal),
      taxes_cents: taxes.map(Number),
    }
  })

  let service: ServiceChargeTotals | null = null
  let serviceAmount = 0n
  if (serviceCharge) {
    serviceAmount = roundDiv(serviceBase * BigInt(serviceCharge.rate_bps), 10000n)
    const taxes = serviceCharge.taxes.map((t) =>
      roundDiv(serviceAmount * BigInt(t.rate_bps), 10000n),
    )
    const serviceTax = taxes.reduce((a, b) => a + b, 0n)
    tax += serviceTax
    total += serviceAmount + serviceTax
    service = {
      service_charge_cents: Number(serviceAmount),
      taxes_cents: taxes.map(Number),
      total_cents: Number(serviceAmount + serviceTax),
    }
  }

  const rounding = hasCash ? roundDiv(total, 100n) * 100n - total : 0n

  return {
    totals: {
      subtotal_cents: Number(subtotal),
      discount_cents: Number(discount),
      service_charge_cents: Number(serviceAmount),
      tax_cents: Number(tax),
      total_cents: Number(total),
      rounding_cents: Number(rounding),
      amount_due_cents: Number(total + rounding),
    },
    lines: out,
    service_charge: service,
  }
}
