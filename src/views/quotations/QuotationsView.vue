<script setup lang="ts">
import { computed, h, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { refDebounced } from '@vueuse/core'
import { NButton, NCard, NDataTable, NInput, NSelect, NTag, type DataTableColumns } from 'naive-ui'
import { quotationsApi } from '@/api/endpoints'
import type { Quotation, QuotationStatus } from '@/api/types'
import CursorPager from '@/components/CursorPager.vue'
import PageHeader from '@/components/PageHeader.vue'
import StoreSelect from '@/components/StoreSelect.vue'
import { useCursorList } from '@/composables/useCursorList'
import { formatDate } from '@/lib/dates'
import { formatMoney } from '@/lib/money'
import { QUOTATION_STATUS_OPTIONS, quotationStatus } from '@/lib/quotations'
import { useAuthStore } from '@/stores/auth'

/** Quotations: search by number or customer, filter by status and store. */
const auth = useAuthStore()
const router = useRouter()
const canManage = computed(() => auth.can('quotations.manage'))

const search = ref('')
const q = refDebounced(search, 300)
const status = ref<QuotationStatus | null>(null)
const storeId = ref<string | null>(null)

const list = useCursorList<Quotation>(quotationsApi.list, () => ({
  q: q.value.trim(),
  status: status.value,
  store_id: storeId.value,
}))
onMounted(() => list.load())

const open = (row: Quotation) => router.push({ name: 'quotation-edit', params: { id: row.id } })

const columns: DataTableColumns<Quotation> = [
  {
    title: 'Number',
    key: 'number',
    render: (row) => h('span', { style: 'font-weight: 600' }, row.number),
  },
  { title: 'Date', key: 'created_at', render: (row) => formatDate(row.created_at) },
  {
    title: 'Customer',
    key: 'customer',
    render: (row) =>
      row.customer
        ? h('div', [
            h('div', row.customer.name),
            h('div', { class: 'muted', style: 'font-size: 12px' }, row.customer.phone ?? ''),
          ])
        : h('span', { class: 'muted' }, 'Walk-in'),
  },
  { title: 'Store', key: 'store_name', render: (row) => row.store_name ?? '—' },
  { title: 'Valid until', key: 'valid_until' },
  {
    title: 'Status',
    key: 'status',
    render: (row) => {
      const s = quotationStatus(row.status)
      return h(NTag, { size: 'small', bordered: false, type: s.type }, () =>
        row.status === 'converted' && row.receipt_no ? `${s.label} · #${row.receipt_no}` : s.label,
      )
    },
  },
  {
    title: 'Total',
    key: 'total_cents',
    align: 'right',
    render: (row) => formatMoney(row.total_cents),
  },
]

const rowProps = (row: Quotation) => ({ style: 'cursor: pointer', onClick: () => open(row) })
</script>

<template>
  <PageHeader title="Quotations" subtitle="Price quotes for customers, sold later at any till.">
    <template #actions>
      <NButton
        v-if="canManage"
        type="primary"
        data-test="new-quote"
        @click="router.push({ name: 'quotation-create' })"
        >New quotation</NButton
      >
    </template>
  </PageHeader>

  <NCard>
    <div class="toolbar">
      <NInput
        v-model:value="search"
        clearable
        placeholder="Search by number (e.g. QT-00042) or customer"
        class="toolbar__search"
      />
      <NSelect
        v-model:value="status"
        :options="QUOTATION_STATUS_OPTIONS"
        clearable
        placeholder="Any status"
        style="width: 160px"
      />
      <div style="width: 200px">
        <StoreSelect v-model="storeId" clearable placeholder="All stores" />
      </div>
    </div>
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
</template>
