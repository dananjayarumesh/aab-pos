import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { parseReceiptNo, paymentMethodsFor, paymentSummary } from '@/lib/sales'
import SalesView from '@/views/sales/SalesView.vue'
import SalePrintView from '@/views/sales/SalePrintView.vue'
import { useAuthStore } from '@/stores/auth'
import { jsonResponse, mockApi, tenant, user } from './helpers'

afterEach(() => vi.unstubAllGlobals())

describe('sales helpers', () => {
  it('reads typed receipt numbers', () => {
    expect(parseReceiptNo(' 123 ')).toBe(123)
    expect(parseReceiptNo('#00042')).toBe(42)
    expect(parseReceiptNo('')).toBeNull()
    expect(parseReceiptNo('0')).toBeNull()
    expect(parseReceiptNo('12a')).toBeNull()
  })

  it('offers only the payment methods the business can take', () => {
    const has = (keys: string[]) => (k: string) => keys.includes(k)
    expect(paymentMethodsFor(has([]))).toEqual(['cash', 'card', 'other'])
    expect(paymentMethodsFor(has(['customer_accounts', 'repairs', 'exchanges']))).toEqual([
      'cash',
      'card',
      'other',
      'account',
      'advance',
      'voucher',
    ])
  })

  it('summarises payments by method once each', () =>
    expect(paymentSummary([{ method: 'cash' }, { method: 'card' }, { method: 'cash' }])).toBe(
      'Cash + Card',
    ))
})

const row = {
  id: 's1',
  receipt_no: 42,
  completed_at: '2026-12-03T06:00:00Z',
  store: { id: 'st1', name: 'Main store' },
  device: { id: 'd1', name: 'Till 1' },
  user: { id: 'u2', name: 'Kamal' },
  customer: { id: 'c1', name: 'Nimal', phone: '0771234567' },
  order_type: null,
  line_count: 1,
  subtotal_cents: 10000,
  discount_cents: 0,
  service_charge_cents: 0,
  tax_cents: 1525,
  total_cents: 10000,
  rounding_cents: 0,
  amount_due_cents: 10000,
  payments: [{ method: 'cash', amount_cents: 10000 }],
  refunded_cents: 2500,
}

const receipt = {
  business_name: 'Tech Hub',
  vat_registration_no: '123456789-7000',
  title: 'TAX INVOICE',
  store: { name: 'Main store', address: null, phone: null },
  header: null,
  footer: 'Thank you',
  receipt_no: 42,
  completed_at: '2026-12-03 11:30',
  cashier: 'Kamal',
  order_type: null,
  order_name: null,
  quotation_number: null,
  repair: null,
  customer: { name: 'Nimal', phone: null, address: null, tax_registration_no: 'TIN-9' },
  lines: [
    {
      name: 'USB-C charger',
      sku: 'CHG',
      quantity: '2.000',
      unit_price_cents: 5000,
      discount_cents: 0,
      line_total_cents: 10000,
      serials: ['SN1', 'SN2'],
      warranty_months: 12,
      warranty_until: '2027-12-03',
      modifiers: [],
      note: null,
      promotions: [],
    },
  ],
  subtotal_cents: 10000,
  discount_cents: 0,
  service_charge_cents: 0,
  service_charge_bps: null,
  tax_cents: 1525,
  total_cents: 10000,
  rounding_cents: 0,
  amount_due_cents: 10000,
  taxes: [{ name: 'VAT', rate_bps: 1800, is_inclusive: true, tax_cents: 1525 }],
  account: null,
  vouchers: [],
  payments: [
    {
      method: 'cash',
      amount_cents: 10000,
      tendered_cents: 10000,
      change_cents: 0,
      reference: null,
    },
  ],
}

const detail = {
  ...row,
  lines: [
    {
      id: 'l1',
      name: 'USB-C charger',
      sku: 'CHG',
      quantity: '2.000',
      returned_quantity: '1.000',
      unit_price_cents: 5000,
      discount_cents: 0,
      tax_cents: 1525,
      line_total_cents: 10000,
      serials: ['SN1', 'SN2'],
      modifiers: [],
      note: null,
    },
  ],
  payments: receipt.payments,
  returns: [
    {
      id: 'r1',
      completed_at: '2026-12-03T07:00:00Z',
      refund_method: 'cash',
      refund_cents: 2500,
      reason: 'Faulty',
      approved_by: 'Sunil',
      lines: [],
    },
  ],
  receipt,
}

function setup(path: string) {
  setActivePinia(createPinia())
  const auth = useAuthStore()
  auth.$patch({
    user: user({ role: 'manager' }),
    tenant: tenant({ features: ['customer_accounts'] }),
  } as never)
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/sales', name: 'sales', component: SalesView },
      { path: '/sales/:id/print', name: 'sale-print', component: SalePrintView, props: true },
    ],
  })
  return { router, path }
}

describe('SalesView', () => {
  beforeEach(() => {
    window.matchMedia ??= (() => ({
      matches: false,
      addEventListener() {},
      removeEventListener() {},
    })) as unknown as typeof window.matchMedia
  })

  it('lists sales for the last 30 days and opens one with its returns', async () => {
    const { fetchMock } = mockApi({
      'GET /sales': () =>
        jsonResponse(200, { data: [row], meta: { next_cursor: null, prev_cursor: null } }),
      'GET /sales/s1': () => jsonResponse(200, { data: detail }),
      'GET /stores': () => jsonResponse(200, { data: [], meta: { next_cursor: null } }),
    })
    const { router } = setup('/sales')
    await router.push('/sales')
    const wrapper = mount(SalesView, { global: { plugins: [router] }, attachTo: document.body })
    await flushPromises()

    const url = fetchMock.mock.calls
      .map((c) => new URL(String(c[0])))
      .find((u) => u.pathname === '/v1/sales')!
    expect(url.searchParams.get('from')).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(url.searchParams.get('to')).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(url.searchParams.has('receipt_no')).toBe(false)

    expect(wrapper.text()).toContain('#42')
    expect(wrapper.text()).toContain('Refunded')

    await wrapper.find('[data-test="sale-row"]').trigger('click')
    await flushPromises()
    expect(document.body.textContent).toContain('1 returned')
    expect(document.body.textContent).toContain('approved by Sunil')
    wrapper.unmount()
  })
})

describe('SalePrintView', () => {
  it('prints the receipt as a marked copy on A4 or 80 mm paper', async () => {
    mockApi({ 'GET /sales/s1': () => jsonResponse(200, { data: detail }) })
    const print = vi.fn()
    vi.stubGlobal('print', print)
    const { router } = setup('/sales/s1/print')
    await router.push('/sales/s1/print?size=receipt')
    const wrapper = mount(SalePrintView, { props: { id: 's1' }, global: { plugins: [router] } })
    await flushPromises()

    const sheet = wrapper.find('[data-test="receipt-sheet"]')
    expect(sheet.classes()).toContain('sheet--receipt')
    expect(sheet.text()).toContain('TAX INVOICE')
    expect(wrapper.find('[data-test="copy-mark"]').text()).toBe('COPY')
    expect(sheet.text()).toContain('VAT/TIN: TIN-9')
    expect(sheet.text()).toContain('S/N: SN1, SN2')
    expect(sheet.text()).toContain('Warranty until 2027-12-03')
    expect(document.head.innerHTML).toContain('size: 80mm auto')
    expect(print).toHaveBeenCalled()

    wrapper.unmount()
    expect(document.head.innerHTML).not.toContain('size: 80mm auto')
  })
})
