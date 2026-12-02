<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import { quotationsApi } from '@/api/endpoints'
import type { Quotation } from '@/api/types'
import { formatMoney, formatQuantity, formatRate } from '@/lib/money'

/**
 * A4 quotation for printing or "Save as PDF" (opened in its own tab, prints itself once loaded).
 * Plain HTML and CSS only, so the browser's print engine lays it out.
 */
const props = defineProps<{ id: string }>()

const quote = ref<Quotation | null>(null)
const error = ref<string | null>(null)
const doc = computed(() => quote.value?.document ?? null)

onMounted(async () => {
  try {
    quote.value = await quotationsApi.get(props.id)
    document.title = `${quote.value.number} – ${quote.value.document?.business_name ?? 'Quotation'}`
    await nextTick()
    if (!new URLSearchParams(window.location.search).has('noprint')) window.print()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Could not load the quotation.'
  }
})

const warranty = (months: number | null): string =>
  !months
    ? ''
    : months % 12 === 0
      ? `${months / 12} year${months === 12 ? '' : 's'} warranty`
      : `${months} months warranty`
</script>

<template>
  <div class="page-wrap">
    <p v-if="error" class="error">{{ error }}</p>
    <p v-else-if="!doc" class="loading">Loading…</p>
    <article v-else class="sheet" data-test="quotation-sheet">
      <header class="head">
        <div>
          <h1 class="biz">{{ doc.business_name }}</h1>
          <div>{{ doc.store.name }}</div>
          <div v-if="doc.store.address" class="pre">{{ doc.store.address }}</div>
          <div v-if="doc.store.phone">Tel: {{ doc.store.phone }}</div>
          <div v-if="doc.vat_registration_no">VAT Reg. No: {{ doc.vat_registration_no }}</div>
        </div>
        <div class="head__right">
          <h2 class="title">{{ doc.title }}</h2>
          <table class="meta">
            <tbody>
              <tr>
                <th>Quotation No</th>
                <td>{{ doc.number }}</td>
              </tr>
              <tr>
                <th>Date</th>
                <td>{{ doc.date }}</td>
              </tr>
              <tr>
                <th>Valid until</th>
                <td>{{ doc.valid_until }}</td>
              </tr>
              <tr v-if="doc.prepared_by">
                <th>Prepared by</th>
                <td>{{ doc.prepared_by }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </header>

      <section v-if="doc.customer" class="to">
        <div class="label">Quotation for</div>
        <div class="to__name">{{ doc.customer.name }}</div>
        <div v-if="doc.customer.address" class="pre">{{ doc.customer.address }}</div>
        <div v-if="doc.customer.phone">Tel: {{ doc.customer.phone }}</div>
        <div v-if="doc.customer.email">{{ doc.customer.email }}</div>
        <div v-if="doc.customer.tax_registration_no">
          VAT/TIN: {{ doc.customer.tax_registration_no }}
        </div>
      </section>

      <table class="items">
        <thead>
          <tr>
            <th class="n">#</th>
            <th>Description</th>
            <th class="r">Qty</th>
            <th class="r">Unit price (Rs)</th>
            <th class="r">Discount (Rs)</th>
            <th class="r">Amount (Rs)</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(line, i) in doc.lines" :key="i">
            <td class="n">{{ i + 1 }}</td>
            <td>
              <div>{{ line.name }}</div>
              <div class="sub">
                {{ line.sku
                }}<template v-if="line.warranty_months">
                  · {{ warranty(line.warranty_months) }}</template
                >
              </div>
            </td>
            <td class="r">{{ formatQuantity(line.quantity) }}</td>
            <td class="r">{{ formatMoney(line.unit_price_cents).replace('Rs ', '') }}</td>
            <td class="r">
              {{ line.discount_cents ? formatMoney(line.discount_cents).replace('Rs ', '') : '' }}
            </td>
            <td class="r">{{ formatMoney(line.line_total_cents).replace('Rs ', '') }}</td>
          </tr>
        </tbody>
      </table>

      <section class="sum">
        <table>
          <tbody>
            <tr>
              <th>Subtotal</th>
              <td>{{ formatMoney(doc.subtotal_cents) }}</td>
            </tr>
            <tr v-if="doc.discount_cents">
              <th>Discount</th>
              <td>−{{ formatMoney(doc.discount_cents) }}</td>
            </tr>
            <tr v-for="tax in doc.taxes" :key="tax.name">
              <th>
                {{ tax.name }} {{ formatRate(tax.rate_bps)
                }}{{ tax.is_inclusive ? ' (included)' : '' }}
              </th>
              <td>{{ formatMoney(tax.tax_cents) }}</td>
            </tr>
            <tr class="grand">
              <th>Total</th>
              <td>{{ formatMoney(doc.total_cents) }}</td>
            </tr>
          </tbody>
        </table>
      </section>

      <section v-if="doc.notes" class="block">
        <div class="label">Notes</div>
        <div class="pre">{{ doc.notes }}</div>
      </section>
      <section v-if="doc.terms" class="block">
        <div class="label">Terms and conditions</div>
        <div class="pre">{{ doc.terms }}</div>
      </section>

      <footer class="sign">
        <div>
          <div class="line" />
          Authorised signature
        </div>
        <div>
          <div class="line" />
          Customer acceptance
        </div>
      </footer>
    </article>
  </div>
</template>

<style scoped>
@page {
  size: A4;
  margin: 14mm;
}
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
  max-width: 210mm;
  margin: 0 auto;
  padding: 16mm 14mm;
  box-shadow: 0 1px 4px rgb(0 0 0 / 0.12);
}
.head {
  display: flex;
  justify-content: space-between;
  gap: 24px;
  border-bottom: 2px solid #111827;
  padding-bottom: 12px;
}
.biz {
  font-size: 20px;
  margin: 0 0 4px;
}
.title {
  font-size: 22px;
  letter-spacing: 2px;
  margin: 0 0 8px;
  text-align: right;
}
.meta th {
  text-align: left;
  font-weight: 500;
  color: #4b5563;
  padding-right: 12px;
}
.to {
  margin: 16px 0;
}
.to__name {
  font-weight: 600;
  font-size: 15px;
}
.label {
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 1px;
  color: #6b7280;
  margin-bottom: 2px;
}
.items {
  width: 100%;
  border-collapse: collapse;
  margin-top: 12px;
}
.items th {
  background: #f3f4f6;
  text-align: left;
  font-weight: 600;
  padding: 6px 8px;
  border-bottom: 1px solid #d1d5db;
}
.items td {
  padding: 6px 8px;
  border-bottom: 1px solid #e5e7eb;
  vertical-align: top;
}
.items tr {
  break-inside: avoid;
}
.r {
  text-align: right !important;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.n {
  width: 24px;
  color: #6b7280;
}
.sub {
  font-size: 11px;
  color: #6b7280;
}
.sum {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}
.sum table {
  min-width: 300px;
  font-variant-numeric: tabular-nums;
}
.sum th {
  text-align: left;
  font-weight: 500;
  padding: 3px 12px 3px 0;
}
.sum td {
  text-align: right;
}
.grand th,
.grand td {
  font-weight: 700;
  font-size: 15px;
  border-top: 2px solid #111827;
  padding-top: 6px;
}
.block {
  margin-top: 16px;
  break-inside: avoid;
}
.pre {
  white-space: pre-line;
}
.sign {
  display: flex;
  justify-content: space-between;
  gap: 48px;
  margin-top: 56px;
  break-inside: avoid;
}
.sign > div {
  flex: 1;
  text-align: center;
  color: #4b5563;
}
.sign .line {
  border-top: 1px dotted #6b7280;
  margin-bottom: 4px;
}
.loading,
.error {
  text-align: center;
  margin-top: 64px;
}
.error {
  color: #b91c1c;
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
}
</style>
