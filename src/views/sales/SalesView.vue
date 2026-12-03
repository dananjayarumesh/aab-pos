<script setup lang="ts">
import { computed, h, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { refDebounced } from '@vueuse/core'
import {
  NButton,
  NCard,
  NDataTable,
  NDatePicker,
  NDescriptions,
  NDescriptionsItem,
  NDrawer,
  NDrawerContent,
  NEmpty,
  NInput,
  NSelect,
  NSpace,
  NSpin,
  NTag,
  type DataTableColumns,
} from 'naive-ui'
import { api, listAll } from '@/api'
import { salesApi, type SaleFilters } from '@/api/endpoints'
import type { SaleDetail, SaleSummary, User } from '@/api/types'
import CursorPager from '@/components/CursorPager.vue'
import PageHeader from '@/components/PageHeader.vue'
import StoreSelect from '@/components/StoreSelect.vue'
import { useCursorList } from '@/composables/useCursorList'
import { addDays, formatDateTime, todayInColombo } from '@/lib/dates'
import { saveBlob } from '@/lib/download'
import { formatMoney, formatQuantity } from '@/lib/money'
import {
  ORDER_TYPE_LABELS,
  PAYMENT_METHOD_LABELS,
  REFUND_METHOD_LABELS,
  parseReceiptNo,
  paymentMethodsFor,
  paymentSummary,
} from '@/lib/sales'
import { useAuthStore } from '@/stores/auth'
import { notifyError } from '@/ui/feedback'

/** Completed sales: find a bill, see what was sold and refunded, reprint it, export the list. */
const auth = useAuthStore()
const router = useRouter()

// Business dates (YYYY-MM-DD, Asia/Colombo); the picker works in local timestamps.
const today = todayInColombo()
const toTimestamp = (ymd: string) => new Date(`${ymd}T00:00:00`).getTime()
const toYmd = (ts: number) => {
  const d = new Date(ts)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const range = ref<[number, number]>([toTimestamp(addDays(today, -29)), toTimestamp(today)])
const receiptText = ref('')
const receiptTyped = refDebounced(receiptText, 300)
const receiptNo = computed(() => parseReceiptNo(receiptTyped.value))
const storeId = ref<string | null>(null)
const userId = ref<string | null>(null)
const paymentMethod = ref<string | null>(null)
const orderType = ref<string | null>(null)
const returned = ref<0 | 1 | null>(null)

const staff = ref<User[]>([])
const staffOptions = computed(() => staff.value.map((u) => ({ label: u.name, value: u.id })))
const paymentOptions = computed(() =>
  paymentMethodsFor(auth.hasFeature).map((m) => ({ label: PAYMENT_METHOD_LABELS[m], value: m })),
)
const orderTypeOptions = Object.entries(ORDER_TYPE_LABELS).map(([value, label]) => ({
  label,
  value,
}))
const returnedOptions = [
  { label: 'With a return', value: 1 },
  { label: 'No returns', value: 0 },
]

const filters = computed<SaleFilters>(() => ({
  // A receipt number searches every date.
  from: receiptNo.value ? null : toYmd(range.value[0]),
  to: receiptNo.value ? null : toYmd(range.value[1]),
  receipt_no: receiptNo.value,
  store_id: storeId.value,
  user_id: userId.value,
  payment_method: paymentMethod.value,
  order_type: orderType.value,
  returned: returned.value,
}))

const list = useCursorList<SaleSummary>(salesApi.list, () => ({ ...filters.value }))

onMounted(async () => {
  void list.load()
  // Only owners can list staff (for the cashier filter).
  if (auth.can('staff.view')) staff.value = await listAll<User>(api, '/users').catch(() => [])
})

const exporting = ref(false)
async function exportCsv(): Promise<void> {
  exporting.value = true
  try {
    const { blob, filename } = await salesApi.csv(filters.value)
    saveBlob(blob, filename ?? 'sales.csv')
  } catch (e) {
    notifyError(e)
  } finally {
    exporting.value = false
  }
}

const columns: DataTableColumns<SaleSummary> = [
  { title: 'Date', key: 'completed_at', render: (row) => formatDateTime(row.completed_at) },
  { title: 'Receipt', key: 'receipt_no', render: (row) => h('strong', `#${row.receipt_no}`) },
  {
    title: 'Store / till',
    key: 'store',
    render: (row) =>
      h('div', [
        h('div', row.store.name ?? '—'),
        h('div', { class: 'muted', style: 'font-size: 12px' }, row.device.name ?? ''),
      ]),
  },
  { title: 'Cashier', key: 'user', render: (row) => row.user.name ?? '—' },
  {
    title: 'Customer',
    key: 'customer',
    render: (row) =>
      row.customer
        ? h('div', [
            h('div', row.customer.name ?? '—'),
            h('div', { class: 'muted', style: 'font-size: 12px' }, row.customer.phone ?? ''),
          ])
        : '—',
  },
  {
    title: 'Paid by',
    key: 'payments',
    render: (row) =>
      h('div', [
        h('div', paymentSummary(row.payments)),
        row.order_type
          ? h(
              'div',
              { class: 'muted', style: 'font-size: 12px' },
              ORDER_TYPE_LABELS[row.order_type],
            )
          : null,
      ]),
  },
  {
    title: 'Total',
    key: 'amount_due_cents',
    align: 'right',
    render: (row) =>
      h('div', [
        h('div', { style: 'font-weight: 600' }, formatMoney(row.amount_due_cents)),
        row.refunded_cents
          ? h(
              NTag,
              { size: 'small', type: 'warning', bordered: false },
              () => `Refunded ${formatMoney(row.refunded_cents)}`,
            )
          : null,
      ]),
  },
]

// ---- One sale ----
const showSale = ref(false)
const sale = ref<SaleDetail | null>(null)
const loadingSale = ref(false)

async function openSale(row: SaleSummary): Promise<void> {
  showSale.value = true
  sale.value = null
  loadingSale.value = true
  try {
    sale.value = await salesApi.get(row.id)
  } catch (e) {
    showSale.value = false
    notifyError(e)
  } finally {
    loadingSale.value = false
  }
}

const rowProps = (row: SaleSummary) => ({
  style: 'cursor: pointer',
  'data-test': 'sale-row',
  onClick: () => void openSale(row),
})

/** Opens the print page in a new tab: A4 or 80 mm receipt paper. */
function print(size: 'a4' | 'receipt'): void {
  if (!sale.value) return
  const { href } = router.resolve({
    name: 'sale-print',
    params: { id: sale.value.id },
    query: { size },
  })
  window.open(href, '_blank')
}

const returnedLabel = (q: string) => (Number(q) > 0 ? `${formatQuantity(q)} returned` : null)
</script>

<template>
  <PageHeader title="Sales" subtitle="Every completed sale. Click one to see it or print a copy.">
    <template #actions>
      <NButton :loading="exporting" data-test="sales-csv" @click="exportCsv">Download CSV</NButton>
    </template>
  </PageHeader>

  <NCard>
    <div class="toolbar">
      <NInput
        v-model:value="receiptText"
        clearable
        placeholder="Receipt no."
        style="width: 150px"
        data-test="receipt-search"
      />
      <NDatePicker
        v-model:value="range"
        type="daterange"
        :clearable="false"
        :disabled="!!receiptNo"
        style="width: 280px"
      />
      <StoreSelect
        v-model="storeId"
        clearable
        :placeholder="auth.role === 'owner' ? 'All stores' : 'All my stores'"
        style="width: 180px"
      />
      <NSelect
        v-if="staffOptions.length"
        v-model:value="userId"
        :options="staffOptions"
        clearable
        filterable
        placeholder="All cashiers"
        style="width: 180px"
      />
      <NSelect
        v-model:value="paymentMethod"
        :options="paymentOptions"
        clearable
        placeholder="Any payment"
        style="width: 190px"
      />
      <NSelect
        v-if="auth.hasFeature('dine_in')"
        v-model:value="orderType"
        :options="orderTypeOptions"
        clearable
        placeholder="Any order type"
        style="width: 160px"
      />
      <NSelect
        v-model:value="returned"
        :options="returnedOptions"
        clearable
        placeholder="Returns: any"
        style="width: 160px"
      />
    </div>
    <p v-if="receiptNo" class="muted" style="margin-top: 0">
      Searching every date for receipt #{{ receiptNo }}.
    </p>
    <NDataTable
      :columns="columns"
      :data="list.rows.value"
      :loading="list.loading.value"
      :row-props="rowProps"
      :bordered="false"
    />
    <CursorPager
      :has-prev="!!list.prevCursor.value"
      :has-next="!!list.nextCursor.value"
      :loading="list.loading.value"
      @prev="list.prev"
      @next="list.next"
    />
  </NCard>

  <NDrawer v-model:show="showSale" :width="560" placement="right">
    <NDrawerContent
      :title="sale ? `Receipt #${sale.receipt_no}` : 'Sale'"
      closable
      :native-scrollbar="false"
    >
      <NSpin v-if="loadingSale" style="width: 100%; padding: 40px 0" />
      <template v-else-if="sale">
        <NSpace style="margin-bottom: 16px">
          <NButton type="primary" data-test="print-a4" @click="print('a4')">Print A4</NButton>
          <NButton data-test="print-receipt" @click="print('receipt')"
            >Print receipt (80 mm)</NButton
          >
        </NSpace>

        <NDescriptions :column="1" label-placement="left" size="small" bordered>
          <NDescriptionsItem label="Date">{{
            formatDateTime(sale.completed_at)
          }}</NDescriptionsItem>
          <NDescriptionsItem label="Store / till"
            >{{ sale.store.name }} · {{ sale.device.name }}</NDescriptionsItem
          >
          <NDescriptionsItem label="Cashier">{{ sale.user.name }}</NDescriptionsItem>
          <NDescriptionsItem v-if="sale.customer" label="Customer"
            >{{ sale.customer.name
            }}{{ sale.customer.phone ? ` · ${sale.customer.phone}` : '' }}</NDescriptionsItem
          >
          <NDescriptionsItem v-if="sale.order_type" label="Order type">{{
            ORDER_TYPE_LABELS[sale.order_type]
          }}</NDescriptionsItem>
          <NDescriptionsItem v-if="sale.receipt.quotation_number" label="Quotation">{{
            sale.receipt.quotation_number
          }}</NDescriptionsItem>
          <NDescriptionsItem v-if="sale.receipt.repair" label="Repair job">{{
            sale.receipt.repair.number
          }}</NDescriptionsItem>
        </NDescriptions>

        <h3 class="section">Items</h3>
        <table class="lines">
          <tbody>
            <tr v-for="line in sale.lines" :key="line.id">
              <td>
                <div>{{ line.name }}</div>
                <div class="muted small">
                  {{ formatQuantity(line.quantity) }} × {{ formatMoney(line.unit_price_cents) }}
                  <template v-if="line.discount_cents">
                    · discount {{ formatMoney(line.discount_cents) }}</template
                  >
                </div>
                <div v-for="m in line.modifiers" :key="m.name" class="muted small">
                  + {{ m.name }}
                </div>
                <div v-if="line.note" class="muted small">Note: {{ line.note }}</div>
                <div v-if="line.serials.length" class="muted small">
                  Serial: {{ line.serials.join(', ') }}
                </div>
                <NTag
                  v-if="returnedLabel(line.returned_quantity)"
                  size="small"
                  type="warning"
                  :bordered="false"
                  >{{ returnedLabel(line.returned_quantity) }}</NTag
                >
              </td>
              <td class="num">{{ formatMoney(line.line_total_cents) }}</td>
            </tr>
          </tbody>
        </table>

        <table class="totals">
          <tbody>
            <tr>
              <td>Subtotal</td>
              <td class="num">{{ formatMoney(sale.subtotal_cents) }}</td>
            </tr>
            <tr v-if="sale.discount_cents">
              <td>Discount</td>
              <td class="num">−{{ formatMoney(sale.discount_cents) }}</td>
            </tr>
            <tr v-if="sale.service_charge_cents">
              <td>Service charge</td>
              <td class="num">{{ formatMoney(sale.service_charge_cents) }}</td>
            </tr>
            <tr>
              <td>Tax</td>
              <td class="num">{{ formatMoney(sale.tax_cents) }}</td>
            </tr>
            <tr v-if="sale.rounding_cents">
              <td>Rounding</td>
              <td class="num">{{ formatMoney(sale.rounding_cents) }}</td>
            </tr>
            <tr class="grand">
              <td>Total</td>
              <td class="num">{{ formatMoney(sale.amount_due_cents) }}</td>
            </tr>
          </tbody>
        </table>

        <h3 class="section">Payments</h3>
        <table class="totals">
          <tbody>
            <tr v-for="(p, i) in sale.payments" :key="i">
              <td>
                {{ PAYMENT_METHOD_LABELS[p.method] ?? p.method }}
                <span v-if="p.change_cents" class="muted small">
                  (tendered {{ formatMoney(p.tendered_cents) }}, change
                  {{ formatMoney(p.change_cents) }})</span
                >
              </td>
              <td class="num">{{ formatMoney(p.amount_cents) }}</td>
            </tr>
          </tbody>
        </table>

        <h3 class="section">Returns</h3>
        <NEmpty v-if="!sale.returns.length" description="No returns" size="small" />
        <div v-for="r in sale.returns" :key="r.id" class="return" data-test="sale-return">
          <div class="return__head">
            <strong>{{ formatMoney(r.refund_cents) }}</strong>
            <span>{{ REFUND_METHOD_LABELS[r.refund_method] ?? r.refund_method }}</span>
          </div>
          <div class="muted small">
            {{ formatDateTime(r.completed_at) }} · approved by {{ r.approved_by ?? '—'
            }}{{ r.reason ? ` · ${r.reason}` : '' }}
          </div>
        </div>
      </template>
    </NDrawerContent>
  </NDrawer>
</template>

<style scoped>
.section {
  margin: 20px 0 8px;
  font-size: 15px;
}
.small {
  font-size: 12px;
}
.lines,
.totals {
  width: 100%;
  border-collapse: collapse;
}
.lines td {
  padding: 8px 0;
  border-bottom: 1px solid #f3f4f6;
  vertical-align: top;
}
.totals td {
  padding: 4px 0;
}
.num {
  text-align: right;
  white-space: nowrap;
  padding-left: 12px;
}
.grand td {
  font-weight: 700;
  font-size: 16px;
  border-top: 1px solid #e5e7eb;
  padding-top: 8px;
}
.return {
  padding: 8px 0;
  border-bottom: 1px solid #f3f4f6;
}
.return__head {
  display: flex;
  justify-content: space-between;
}
</style>
