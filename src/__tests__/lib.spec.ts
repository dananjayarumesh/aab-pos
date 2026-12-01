import { describe, expect, it } from 'vitest'
import { centsToRupees, formatMoney, formatRate, percentToBps, rupeesToCents } from '@/lib/money'
import { addDays, daysUntil, todayInColombo } from '@/lib/dates'
import { can } from '@/lib/permissions'

describe('money', () => {
  it('formats cents as LKR', () => {
    expect(formatMoney(125050)).toBe('Rs 1,250.50')
    expect(formatMoney(0)).toBe('Rs 0.00')
    expect(formatMoney(null)).toBe('—')
  })

  it('converts between rupees and cents without float drift', () => {
    expect(rupeesToCents(19.99)).toBe(1999)
    expect(rupeesToCents(0.1 + 0.2)).toBe(30)
    expect(rupeesToCents(null)).toBeNull()
    expect(centsToRupees(125050)).toBe(1250.5)
  })

  it('formats and converts rates', () => {
    expect(formatRate(1800)).toBe('18%')
    expect(formatRate(1250)).toBe('12.5%')
    expect(percentToBps(18)).toBe(1800)
    expect(percentToBps(2.5)).toBe(250)
  })
})

describe('dates', () => {
  it('uses the Asia/Colombo calendar day', () => {
    // 20:00 UTC on 1 Dec is 01:30 on 2 Dec in Colombo (+05:30).
    expect(todayInColombo(new Date('2026-12-01T20:00:00Z'))).toBe('2026-12-02')
    expect(todayInColombo(new Date('2026-12-01T18:00:00Z'))).toBe('2026-12-01')
  })

  it('adds days across month ends', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
  })

  it('counts days until a date', () => {
    expect(daysUntil('2026-12-08T00:00:00Z', new Date('2026-12-01T00:00:00Z'))).toBe(7)
  })
})

describe('permissions', () => {
  it('follows the roles table', () => {
    expect(can('owner', 'tenant.manage')).toBe(true)
    expect(can('manager', 'tenant.manage')).toBe(false)
    expect(can('manager', 'catalog.manage')).toBe(true)
    expect(can('cashier', 'catalog.manage')).toBe(false)
    expect(can('cashier', 'catalog.view')).toBe(true)
    expect(can('cashier', 'reports.view')).toBe(false)
    expect(can('cashier', 'customers.manage')).toBe(true)
    expect(can('cashier', 'customers.delete')).toBe(false)
    expect(can(null, 'catalog.view')).toBe(false)
  })

  it('covers the business modules', () => {
    for (const capability of [
      'staff.manage',
      'stores.manage',
      'devices.manage',
      'printers.manage',
      'tenant.manage',
    ] as const) {
      expect(can('owner', capability)).toBe(true)
      expect(can('manager', capability)).toBe(false)
    }
    expect(can('manager', 'stock.manage')).toBe(true)
    expect(can('cashier', 'stock.manage')).toBe(false)
    expect(can('cashier', 'stock.view')).toBe(true)
    expect(can('manager', 'labels.manage')).toBe(true)
    expect(can('cashier', 'labels.manage')).toBe(false)
    expect(can('manager', 'devices.view')).toBe(false)
  })

  it('allows only viewing when the tenant is read-only', () => {
    expect(can('owner', 'catalog.manage', 'expired')).toBe(false)
    expect(can('owner', 'catalog.view', 'expired')).toBe(true)
    expect(can('owner', 'reports.view', 'expired')).toBe(true)
    expect(can('owner', 'catalog.manage', 'trial')).toBe(true)
    expect(can('owner', 'stock.manage', 'expired')).toBe(false)
    expect(can('owner', 'stock.view', 'expired')).toBe(true)
    expect(can('owner', 'staff.view', 'expired')).toBe(true)
    expect(can('owner', 'settings.view', 'expired')).toBe(true)
  })
})

describe('roundQuantity', () => {
  it('keeps 3 decimals for weighed items and whole units otherwise', async () => {
    const { roundQuantity } = await import('@/lib/money')
    expect(roundQuantity(1.23456, 'weight')).toBe(1.235)
    expect(roundQuantity(2.4, 'each')).toBe(2)
    expect(roundQuantity(2.6)).toBe(3)
  })
})
