<script setup lang="ts">
import { h, onMounted, ref } from 'vue'
import { refDebounced } from '@vueuse/core'
import {
  NCard,
  NDataTable,
  NDrawer,
  NDrawerContent,
  NDescriptions,
  NDescriptionsItem,
  NInput,
  NSelect,
  NSpin,
  NTag,
  NTimeline,
  NTimelineItem,
  type DataTableColumns,
} from 'naive-ui'
import { serialsApi } from '@/api/endpoints'
import type { SerialNumber, SerialStatus } from '@/api/types'
import CursorPager from '@/components/CursorPager.vue'
import PageHeader from '@/components/PageHeader.vue'
import StoreSelect from '@/components/StoreSelect.vue'
import { useCursorList } from '@/composables/useCursorList'
import { formatDate, formatDateTime } from '@/lib/dates'
import { notifyError } from '@/ui/feedback'

/** Serial/IMEI numbers of serial-tracked items: where each unit is and its warranty. */
const STATUS: Record<
  SerialStatus,
  { label: string; type: 'success' | 'default' | 'warning' | 'info' }
> = {
  in_stock: { label: 'In stock', type: 'success' },
  sold: { label: 'Sold', type: 'default' },
  removed: { label: 'Removed', type: 'warning' },
  in_transit: { label: 'In transit', type: 'info' },
}
const EVENT_LABELS = {
  received: 'Received',
  sold: 'Sold',
  returned: 'Returned',
  removed: 'Removed from stock',
  transfer_out: 'Sent to another store',
  transfer_in: 'Arrived from a transfer',
} as const

const search = ref('')
const q = refDebounced(search, 300)
const status = ref<SerialStatus | null>(null)
const storeId = ref<string | null>(null)

const list = useCursorList<SerialNumber>(serialsApi.list, () => ({
  q: q.value.trim(),
  status: status.value,
  store_id: storeId.value,
}))
onMounted(() => list.load())

function warranty(row: SerialNumber) {
  if (!row.warranty_ends_at) return '—'
  return h(
    NTag,
    { size: 'small', bordered: false, type: row.under_warranty ? 'success' : 'default' },
    () => `${row.under_warranty ? 'Until' : 'Ended'} ${formatDate(row.warranty_ends_at)}`,
  )
}

const columns: DataTableColumns<SerialNumber> = [
  {
    title: 'Serial / IMEI',
    key: 'serial',
    render: (row) => h('code', row.serial),
  },
  {
    title: 'Item',
    key: 'name',
    render: (row) =>
      h('div', [
        h('div', { style: 'font-weight: 600' }, row.name ?? '—'),
        h('div', { class: 'muted', style: 'font-size: 12px' }, row.sku ?? ''),
      ]),
  },
  {
    title: 'Status',
    key: 'status',
    render: (row) =>
      h(
        NTag,
        { size: 'small', bordered: false, type: STATUS[row.status].type },
        () => STATUS[row.status].label,
      ),
  },
  { title: 'Store', key: 'store', render: (row) => row.store?.name ?? '—' },
  { title: 'Customer', key: 'customer', render: (row) => row.customer?.name ?? '—' },
  {
    title: 'Sold',
    key: 'sold_at',
    render: (row) =>
      row.sold_at ? `${formatDate(row.sold_at)} · #${row.sale?.receipt_no ?? '—'}` : '—',
  },
  { title: 'Warranty', key: 'warranty_ends_at', render: warranty },
]

// ---- Detail with history ----
const detail = ref<SerialNumber | null>(null)
const loadingDetail = ref(false)

async function open(row: SerialNumber): Promise<void> {
  detail.value = row
  loadingDetail.value = true
  try {
    detail.value = await serialsApi.get(row.id)
  } catch (e) {
    notifyError(e)
  } finally {
    loadingDetail.value = false
  }
}

const rowProps = (row: SerialNumber) => ({ style: 'cursor: pointer', onClick: () => open(row) })
</script>

<template>
  <PageHeader
    title="Serial numbers"
    subtitle="Every unit of serial-tracked items: where it is, who bought it, and its warranty."
  />

  <NCard>
    <div class="toolbar">
      <NInput
        v-model:value="search"
        clearable
        placeholder="Search or scan a serial / IMEI"
        class="toolbar__search"
      />
      <NSelect
        v-model:value="status"
        :options="Object.entries(STATUS).map(([value, s]) => ({ label: s.label, value }))"
        clearable
        placeholder="Any status"
        style="width: 160px"
      />
      <div style="width: 200px"><StoreSelect v-model="storeId" clearable /></div>
    </div>
    <NDataTable
      :columns="columns"
      :data="list.rows.value"
      :loading="list.loading.value"
      :bordered="false"
      :row-props="rowProps"
      :scroll-x="1000"
    />
    <CursorPager
      :has-prev="!!list.prevCursor.value"
      :has-next="!!list.nextCursor.value"
      :loading="list.loading.value"
      @prev="list.prev"
      @next="list.next"
    />
  </NCard>

  <NDrawer :show="!!detail" :width="440" @update:show="(v: boolean) => !v && (detail = null)">
    <NDrawerContent v-if="detail" :title="detail.serial" closable>
      <NDescriptions :column="1" label-placement="left" size="small">
        <NDescriptionsItem label="Item">{{ detail.name }} ({{ detail.sku }})</NDescriptionsItem>
        <NDescriptionsItem label="Status">{{ STATUS[detail.status].label }}</NDescriptionsItem>
        <NDescriptionsItem label="Store">{{ detail.store?.name ?? '—' }}</NDescriptionsItem>
        <NDescriptionsItem label="Customer">{{
          detail.customer
            ? `${detail.customer.name}${detail.customer.phone ? ` · ${detail.customer.phone}` : ''}`
            : '—'
        }}</NDescriptionsItem>
        <NDescriptionsItem label="Sold">{{
          detail.sold_at
            ? `${formatDateTime(detail.sold_at)} · receipt #${detail.sale?.receipt_no}`
            : '—'
        }}</NDescriptionsItem>
        <NDescriptionsItem label="Warranty">{{
          detail.warranty_ends_at
            ? `${detail.under_warranty ? 'Until' : 'Ended'} ${formatDate(detail.warranty_ends_at)}`
            : '—'
        }}</NDescriptionsItem>
      </NDescriptions>

      <h3 class="section-title">History</h3>
      <NSpin v-if="loadingDetail && !detail.events" />
      <NTimeline v-else>
        <NTimelineItem
          v-for="(e, i) in detail.events ?? []"
          :key="i"
          :type="e.event === 'sold' ? 'success' : e.event === 'removed' ? 'warning' : 'default'"
          :title="EVENT_LABELS[e.event]"
          :content="[e.store, e.user, e.note].filter(Boolean).join(' · ')"
          :time="formatDateTime(e.at)"
        />
      </NTimeline>
    </NDrawerContent>
  </NDrawer>
</template>

<style scoped>
.section-title {
  margin: 20px 0 12px;
  font-size: 15px;
  font-weight: 600;
}
</style>
