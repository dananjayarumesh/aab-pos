<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { salesApi } from '@/api/endpoints'
import type { SaleReceipt } from '@/api/types'
import { formatMoney, formatQuantity, formatRate } from '@/lib/money'
import { ORDER_TYPE_LABELS, PAYMENT_METHOD_LABELS } from '@/lib/sales'

/**
 * A copy of a sale's receipt for printing or "Save as PDF", on A4 (?size=a4) or 80 mm receipt
 * paper (?size=receipt). Opened in its own tab; prints itself once loaded (?noprint=1 skips).
 * Marked COPY, since the original was printed at the till.
 */
const props = defineProps<{ id: string }>()
const route = useRoute()
const size = computed<'a4' | 'receipt'>(() => (route.query.size === 'receipt' ? 'receipt' : 'a4'))

const receipt = ref<SaleReceipt | null>(null)
const error = ref<string | null>(null)
const title = computed(() => receipt.value?.title ?? 'RECEIPT')

// @page can't be scoped or bound, so the paper size is a small style tag for this page only.
const pageStyle = document.createElement('style')

onMounted(async () => {
  pageStyle.textContent =
    size.value === 'receipt'
      ? '@page { size: 80mm auto; margin: 4mm; }'
      : '@page { size: A4; margin: 14mm; }'
  document.head.appendChild(pageStyle)
  try {
    receipt.value = (await salesApi.get(props.id)).receipt
    document.title = `Receipt ${receipt.value.receipt_no} – ${receipt.value.business_name}`
    await nextTick()
    if (!new URLSearchParams(window.location.search).has('noprint')) window.print()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Could not load the sale.'
  }
})
onBeforeUnmount(() => pageStyle.remove())

const payment = (method: string) =>
  PAYMENT_METHOD_LABELS[method as keyof typeof PAYMENT_METHOD_LABELS] ?? method
const taxLabel = (t: SaleReceipt['taxes'][number]) =>
  `${t.name} ${formatRate(t.rate_bps)}${t.on_service_charge ? ' (service charge)' : t.is_inclusive ? ' (incl.)' : ''}`
</script>

<template>
  <div class="page-wrap" :class="`page-wrap--${size}`">
    <p v-if="error" class="error">{{ error }}</p>
    <p v-else-if="!receipt" class="loading">Loading…</p>
    <article v-else class="sheet" :class="`sheet--${size}`" data-test="receipt-sheet">
      <header class="head">
        <div>
          <h1 class="biz">{{ receipt.business_name }}</h1>
          <div>{{ receipt.store.name }}</div>
          <div v-if="receipt.store.address" class="pre">{{ receipt.store.address }}</div>
          <div v-if="receipt.store.phone">Tel: {{ receipt.store.phone }}</div>
          <div v-if="receipt.vat_registration_no">
            VAT Reg. No: {{ receipt.vat_registration_no }}
          </div>
          <div v-if="receipt.header" class="pre">{{ receipt.header }}</div>
        </div>
        <div class="head__right">
          <h2 class="title">{{ title }}</h2>
          <div class="copy" data-test="copy-mark">COPY</div>
          <table class="meta">
            <tbody>
              <tr>
                <th>Receipt No</th>
                <td>{{ receipt.receipt_no }}</td>
              </tr>
              <tr>
                <th>Date</th>
                <td>{{ receipt.completed_at }}</td>
              </tr>
              <tr v-if="receipt.cashier">
                <th>Cashier</th>
                <td>{{ receipt.cashier }}</td>
              </tr>
              <tr v-if="receipt.order_type">
                <th>Order</th>
                <td>
                  {{ receipt.order_name ?? ORDER_TYPE_LABELS[receipt.order_type] }}
                </td>
              </tr>
              <tr v-if="receipt.quotation_number">
                <th>Quotation</th>
                <td>{{ receipt.quotation_number }}</td>
              </tr>
              <tr v-if="receipt.repair">
                <th>Repair job</th>
                <td>{{ receipt.repair.number }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </header>

      <section v-if="receipt.customer" class="to">
        <div class="label">Customer</div>
        <div class="to__name">{{ receipt.customer.name }}</div>
        <div v-if="receipt.customer.address" class="pre">{{ receipt.customer.address }}</div>
        <div v-if="receipt.customer.phone">Tel: {{ receipt.customer.phone }}</div>
        <div v-if="receipt.customer.tax_registration_no">
          VAT/TIN: {{ receipt.customer.tax_registration_no }}
        </div>
      </section>

      <table class="items">
        <thead>
          <tr>
            <th>Item</th>
            <th class="num">Qty</th>
            <th class="num">Price</th>
            <th class="num">Amount</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(line, i) in receipt.lines" :key="i">
            <td>
              <div>{{ line.name }}</div>
              <div v-for="m in line.modifiers" :key="m.name" class="sub">
                + {{ m.name }}{{ m.price_cents ? ` (${formatMoney(m.price_cents)})` : '' }}
              </div>
              <div v-if="line.note" class="sub">{{ line.note }}</div>
              <div v-for="p in line.promotions" :key="p.name" class="sub">
                {{ p.name }} −{{ formatMoney(p.discount_cents) }}
              </div>
              <div
                v-if="line.discount_cents && !line.promotions.length"
                class="sub"
                data-test="line-discount"
              >
                Discount −{{ formatMoney(line.discount_cents) }}
              </div>
              <div v-if="line.serials.length" class="sub">S/N: {{ line.serials.join(', ') }}</div>
              <div v-if="line.warranty_until" class="sub">
                Warranty until {{ line.warranty_until }}
              </div>
            </td>
            <td class="num">{{ formatQuantity(line.quantity) }}</td>
            <td class="num">{{ formatMoney(line.unit_price_cents) }}</td>
            <td class="num">{{ formatMoney(line.line_total_cents) }}</td>
          </tr>
        </tbody>
      </table>

      <table class="totals">
        <tbody>
          <tr>
            <th>Subtotal</th>
            <td class="num">{{ formatMoney(receipt.subtotal_cents) }}</td>
          </tr>
          <tr v-if="receipt.discount_cents">
            <th>Discount</th>
            <td class="num">−{{ formatMoney(receipt.discount_cents) }}</td>
          </tr>
          <tr v-if="receipt.service_charge_cents">
            <th>
              Service charge{{
                receipt.service_charge_bps ? ` ${formatRate(receipt.service_charge_bps)}` : ''
              }}
            </th>
            <td class="num">{{ formatMoney(receipt.service_charge_cents) }}</td>
          </tr>
          <tr v-for="(t, i) in receipt.taxes" :key="`tax-${i}`">
            <th>{{ taxLabel(t) }}</th>
            <td class="num">{{ formatMoney(t.tax_cents) }}</td>
          </tr>
          <tr v-if="receipt.rounding_cents">
            <th>Rounding</th>
            <td class="num">{{ formatMoney(receipt.rounding_cents) }}</td>
          </tr>
          <tr class="grand">
            <th>Total</th>
            <td class="num">{{ formatMoney(receipt.amount_due_cents) }}</td>
          </tr>
          <tr v-for="(p, i) in receipt.payments" :key="`pay-${i}`">
            <th>{{ payment(p.method) }}</th>
            <td class="num">{{ formatMoney(p.amount_cents) }}</td>
          </tr>
          <tr v-for="(p, i) in receipt.payments.filter((x) => x.change_cents)" :key="`chg-${i}`">
            <th>Change</th>
            <td class="num">{{ formatMoney(p.change_cents) }}</td>
          </tr>
          <tr v-if="receipt.account">
            <th>Account balance</th>
            <td class="num">{{ formatMoney(receipt.account.balance_cents) }}</td>
          </tr>
          <tr v-for="v in receipt.vouchers" :key="v.code_end">
            <th>Voucher …{{ v.code_end }} left</th>
            <td class="num">{{ formatMoney(v.balance_cents) }}</td>
          </tr>
        </tbody>
      </table>

      <section v-if="receipt.repair" class="note">
        Repair {{ receipt.repair.number }}: {{ receipt.repair.device }}
        <template v-if="receipt.repair.warranty_until">
          · repair warranty until {{ receipt.repair.warranty_until }}</template
        >
      </section>
      <footer v-if="receipt.footer" class="foot pre">{{ receipt.footer }}</footer>
    </article>
  </div>
</template>

<style scoped>
.page-wrap {
  background: #f3f4f6;
  min-height: 100vh;
  padding: 24px 16px;
  color: #111827;
  font:
    13px/1.45 system-ui,
    'Segoe UI',
    'Nirmala UI',
    'Noto Sans Sinhala',
    'Noto Sans Tamil',
    sans-serif;
}
.sheet {
  background: #fff;
  margin: 0 auto;
  box-shadow: 0 1px 4px rgb(0 0 0 / 0.12);
}
.sheet--a4 {
  max-width: 210mm;
  padding: 16mm 14mm;
}
.sheet--receipt {
  width: 72mm;
  padding: 4mm;
  font-size: 11px;
}
.head {
  display: flex;
  justify-content: space-between;
  gap: 24px;
  border-bottom: 2px solid #111827;
  padding-bottom: 12px;
}
.sheet--receipt .head {
  flex-direction: column;
  gap: 6px;
  text-align: center;
  border-bottom-width: 1px;
  padding-bottom: 6px;
}
.biz {
  font-size: 20px;
  margin: 0 0 4px;
}
.sheet--receipt .biz {
  font-size: 15px;
}
.title {
  font-size: 22px;
  letter-spacing: 2px;
  margin: 0;
  text-align: right;
}
.sheet--receipt .title {
  font-size: 14px;
  text-align: center;
}
.copy {
  text-align: right;
  font-weight: 700;
  letter-spacing: 3px;
  color: #6b7280;
  margin-bottom: 8px;
}
.sheet--receipt .copy {
  text-align: center;
  margin-bottom: 2px;
}
.meta th {
  text-align: left;
  font-weight: 500;
  color: #4b5563;
  padding-right: 12px;
}
.sheet--receipt .meta {
  margin: 0 auto;
}
.to {
  margin: 16px 0;
}
.sheet--receipt .to {
  margin: 8px 0;
}
.to__name {
  font-weight: 600;
}
.label {
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 1px;
  color: #6b7280;
}
.items,
.totals {
  width: 100%;
  border-collapse: collapse;
  margin-top: 12px;
}
.items th {
  text-align: left;
  font-weight: 600;
  padding: 6px 4px;
  border-bottom: 1px solid #111827;
}
.items th.num {
  text-align: right;
}
.items td {
  padding: 5px 4px;
  border-bottom: 1px solid #e5e7eb;
  vertical-align: top;
}
.sheet--receipt .items th:nth-child(3),
.sheet--receipt .items td:nth-child(3) {
  display: none; /* price: shown as qty × amount is enough on narrow paper */
}
.items tr {
  break-inside: avoid;
}
.totals {
  max-width: 320px;
  margin-left: auto;
}
.sheet--receipt .totals {
  max-width: none;
}
.totals th {
  text-align: left;
  font-weight: 400;
  padding: 2px 4px;
}
.totals td {
  padding: 2px 4px;
}
.grand th,
.grand td {
  font-weight: 700;
  font-size: 1.15em;
  border-top: 1px solid #111827;
  padding-top: 6px;
}
.num {
  text-align: right;
  white-space: nowrap;
}
.sub {
  font-size: 0.9em;
  color: #4b5563;
}
.pre {
  white-space: pre-line;
}
.note {
  margin-top: 12px;
}
.foot {
  margin-top: 16px;
  text-align: center;
  color: #4b5563;
}
.error,
.loading {
  text-align: center;
  padding: 40px;
}
@media print {
  .page-wrap {
    background: none;
    padding: 0;
  }
  .sheet {
    box-shadow: none;
    padding: 0;
    max-width: none;
  }
  .sheet--receipt {
    width: auto;
  }
}
</style>
