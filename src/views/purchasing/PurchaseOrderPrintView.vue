<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import { purchaseOrdersApi } from '@/api/endpoints'
import type { PurchaseOrder } from '@/api/types'
import { formatMoney, formatQuantity } from '@/lib/money'

/** A4 purchase order to send to the supplier (print or "Save as PDF"). */
const props = defineProps<{ id: string }>()
const po = ref<PurchaseOrder | null>(null)
const error = ref<string | null>(null)
const doc = computed(() => po.value?.document ?? null)

onMounted(async () => {
  try {
    po.value = await purchaseOrdersApi.get(props.id)
    document.title = `${po.value.number} – ${po.value.document?.business_name ?? 'Purchase order'}`
    await nextTick()
    if (!new URLSearchParams(window.location.search).has('noprint')) window.print()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Could not load the purchase order.'
  }
})
</script>

<template>
  <div class="wrap">
    <p v-if="error" class="center err">{{ error }}</p>
    <p v-else-if="!doc" class="center">Loading…</p>
    <article v-else class="sheet" data-test="po-sheet">
      <header class="head">
        <div>
          <h1>{{ doc.business_name }}</h1>
          <div v-if="doc.vat_registration_no">VAT Reg. No: {{ doc.vat_registration_no }}</div>
        </div>
        <div class="right">
          <h2>PURCHASE ORDER</h2>
          <div class="no">{{ doc.number }}</div>
          <div>Date {{ doc.date }}</div>
          <div v-if="doc.expected_on">Delivery by {{ doc.expected_on }}</div>
        </div>
      </header>
      <section class="parties">
        <div>
          <div class="label">Supplier</div>
          <template v-if="doc.supplier">
            <strong>{{ doc.supplier.name }}</strong>
            <div v-if="doc.supplier.contact_person">Attn: {{ doc.supplier.contact_person }}</div>
            <div v-if="doc.supplier.address" class="pre">{{ doc.supplier.address }}</div>
            <div v-if="doc.supplier.phone">Tel: {{ doc.supplier.phone }}</div>
            <div v-if="doc.supplier.tax_registration_no">
              VAT/TIN: {{ doc.supplier.tax_registration_no }}
            </div>
          </template>
        </div>
        <div>
          <div class="label">Deliver to</div>
          <strong>{{ doc.deliver_to.name }}</strong>
          <div v-if="doc.deliver_to.address" class="pre">{{ doc.deliver_to.address }}</div>
          <div v-if="doc.deliver_to.phone">Tel: {{ doc.deliver_to.phone }}</div>
        </div>
      </section>
      <table class="items">
        <thead>
          <tr>
            <th>#</th>
            <th>Item</th>
            <th>Code</th>
            <th class="r">Qty</th>
            <th class="r">Unit cost</th>
            <th class="r">Amount</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(l, i) in doc.lines" :key="i">
            <td>{{ i + 1 }}</td>
            <td>{{ l.name }}</td>
            <td>{{ l.sku }}</td>
            <td class="r">{{ formatQuantity(l.quantity) }}</td>
            <td class="r">{{ formatMoney(l.unit_cost_cents) }}</td>
            <td class="r">{{ formatMoney(l.line_total_cents) }}</td>
          </tr>
        </tbody>
        <tfoot>
          <tr>
            <td colspan="5" class="r"><strong>Total</strong></td>
            <td class="r">
              <strong>{{ formatMoney(doc.total_cents) }}</strong>
            </td>
          </tr>
        </tfoot>
      </table>
      <section v-if="doc.notes" class="notes">
        <div class="label">Notes</div>
        <div class="pre">{{ doc.notes }}</div>
      </section>
      <footer class="sign">
        <div>
          <div class="line" />
          Authorised by{{ doc.prepared_by ? ` (${doc.prepared_by})` : '' }}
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
.wrap {
  background: #f3f4f6;
  min-height: 100vh;
  padding: 24px 16px;
  color: #111827;
  font:
    13px/1.45 system-ui,
    'Segoe UI',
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
  border-bottom: 2px solid #111827;
  padding-bottom: 12px;
}
h1 {
  font-size: 20px;
  margin: 0 0 4px;
}
h2 {
  font-size: 20px;
  letter-spacing: 2px;
  margin: 0;
}
.right {
  text-align: right;
}
.no {
  font-size: 18px;
  font-weight: 700;
  margin: 4px 0;
}
.parties {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 24px;
  margin: 16px 0;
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
}
.items th {
  background: #f3f4f6;
  text-align: left;
  padding: 6px 8px;
}
.items td {
  padding: 6px 8px;
  border-bottom: 1px solid #e5e7eb;
}
.r {
  text-align: right !important;
  font-variant-numeric: tabular-nums;
}
.notes {
  margin-top: 16px;
}
.pre {
  white-space: pre-line;
}
.sign {
  margin-top: 56px;
  width: 50%;
  text-align: center;
  color: #4b5563;
}
.line {
  border-top: 1px dotted #6b7280;
  margin-bottom: 4px;
}
.center {
  text-align: center;
  margin-top: 64px;
}
.err {
  color: #b91c1c;
}
@media print {
  .wrap {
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
