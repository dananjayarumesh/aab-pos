<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import { repairsApi } from '@/api/endpoints'
import type { RepairJob } from '@/api/types'
import { formatMoney, formatQuantity } from '@/lib/money'
import { repairStatus } from '@/lib/repairs'

/** A4 job card (customer copy) for printing or "Save as PDF"; prints itself once loaded. */
const props = defineProps<{ id: string }>()

const job = ref<RepairJob | null>(null)
const error = ref<string | null>(null)
const doc = computed(() => job.value?.document ?? null)

onMounted(async () => {
  try {
    job.value = await repairsApi.get(props.id)
    document.title = `${job.value.number} – ${job.value.document?.business_name ?? 'Repair job'}`
    await nextTick()
    if (!new URLSearchParams(window.location.search).has('noprint')) window.print()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Could not load the repair job.'
  }
})
</script>

<template>
  <div class="page-wrap">
    <p v-if="error" class="error">{{ error }}</p>
    <p v-else-if="!doc" class="loading">Loading…</p>
    <article v-else class="sheet" data-test="repair-sheet">
      <header class="head">
        <div>
          <h1 class="biz">{{ doc.business_name }}</h1>
          <div>{{ doc.store.name }}</div>
          <div v-if="doc.store.address" class="pre">{{ doc.store.address }}</div>
          <div v-if="doc.store.phone">Tel: {{ doc.store.phone }}</div>
        </div>
        <div class="head__right">
          <h2 class="title">{{ doc.title }}</h2>
          <div class="number">{{ doc.number }}</div>
          <div>Received {{ doc.received_at }}</div>
          <div v-if="doc.promised_on">Promised for {{ doc.promised_on }}</div>
          <div>Status: {{ repairStatus(doc.status).label }}</div>
        </div>
      </header>

      <table class="grid">
        <tbody>
          <tr>
            <th>Customer</th>
            <td>
              {{ doc.customer.name
              }}<template v-if="doc.customer.phone"> · {{ doc.customer.phone }}</template>
            </td>
          </tr>
          <tr>
            <th>Device</th>
            <td>{{ doc.device }}</td>
          </tr>
          <tr v-if="doc.serial_number">
            <th>Serial / IMEI</th>
            <td>{{ doc.serial_number }}</td>
          </tr>
          <tr>
            <th>Problem reported</th>
            <td class="pre">{{ doc.fault }}</td>
          </tr>
          <tr v-if="doc.accessories">
            <th>Accessories received</th>
            <td>{{ doc.accessories }}</td>
          </tr>
          <tr v-if="doc.condition_notes">
            <th>Condition</th>
            <td class="pre">{{ doc.condition_notes }}</td>
          </tr>
          <tr v-if="doc.estimate_cents !== null">
            <th>Estimate</th>
            <td>{{ formatMoney(doc.estimate_cents) }}</td>
          </tr>
          <tr v-if="doc.received_by">
            <th>Received by</th>
            <td>{{ doc.received_by }}</td>
          </tr>
        </tbody>
      </table>

      <table v-if="doc.lines.length" class="items">
        <thead>
          <tr>
            <th>Parts and labour</th>
            <th class="r">Qty</th>
            <th class="r">Unit price</th>
            <th class="r">Amount</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(l, i) in doc.lines" :key="i">
            <td>{{ l.name }}</td>
            <td class="r">{{ formatQuantity(l.quantity) }}</td>
            <td class="r">{{ formatMoney(l.unit_price_cents) }}</td>
            <td class="r">{{ formatMoney(l.line_total_cents) }}</td>
          </tr>
        </tbody>
      </table>

      <section class="sum">
        <table>
          <tbody>
            <tr v-if="doc.lines.length">
              <th>Total</th>
              <td>{{ formatMoney(doc.total_cents) }}</td>
            </tr>
            <tr>
              <th>Advance paid</th>
              <td>{{ formatMoney(doc.advance_cents) }}</td>
            </tr>
            <tr v-if="doc.lines.length" class="grand">
              <th>Balance to pay</th>
              <td>{{ formatMoney(doc.balance_due_cents) }}</td>
            </tr>
          </tbody>
        </table>
      </section>

      <section v-if="doc.terms" class="block">
        <div class="label">Terms and conditions</div>
        <div class="pre">{{ doc.terms }}</div>
      </section>

      <footer class="sign">
        <div>
          <div class="line" />
          Customer signature
        </div>
        <div>
          <div class="line" />
          For {{ doc.business_name }}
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
.head__right {
  text-align: right;
}
.biz {
  font-size: 20px;
  margin: 0 0 4px;
}
.title {
  font-size: 20px;
  letter-spacing: 2px;
  margin: 0;
}
.number {
  font-size: 22px;
  font-weight: 700;
  margin: 4px 0;
}
.grid {
  width: 100%;
  border-collapse: collapse;
  margin-top: 16px;
}
.grid th {
  width: 180px;
  text-align: left;
  font-weight: 500;
  color: #4b5563;
  vertical-align: top;
  padding: 5px 8px 5px 0;
}
.grid td {
  padding: 5px 0;
  border-bottom: 1px solid #f3f4f6;
}
.items {
  width: 100%;
  border-collapse: collapse;
  margin-top: 16px;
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
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.sum {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}
.sum table {
  min-width: 280px;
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
.label {
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 1px;
  color: #6b7280;
  margin-bottom: 2px;
}
.block {
  margin-top: 20px;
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
