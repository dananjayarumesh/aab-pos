<script setup lang="ts">
import { computed, h, onMounted, ref, watch } from 'vue'
import {
  NButton,
  NCard,
  NDataTable,
  NRadioButton,
  NRadioGroup,
  NTag,
  type DataTableColumns,
} from 'naive-ui'
import { batchesApi, stockApi } from '@/api/endpoints'
import type { StockBatch } from '@/api/types'
import PageHeader from '@/components/PageHeader.vue'
import StoreSelect from '@/components/StoreSelect.vue'
import { formatQuantity } from '@/lib/money'
import { todayInColombo } from '@/lib/dates'
import { useAuthStore } from '@/stores/auth'
import { confirmAction, notifyError, notifySuccess } from '@/ui/feedback'

/** Batches in stock that have expired or expire soon, soonest first; write off expired ones. */
const auth = useAuthStore()
const canAdjust = computed(() => auth.can('stock.manage'))
const storeId = ref<string | null>(null)
/** Days ahead; -1 = all batches. */
const within = ref(30)
const rows = ref<StockBatch[]>([])
const loading = ref(false)

async function load(): Promise<void> {
  loading.value = true
  try {
    rows.value = await batchesApi.list({
      store_id: storeId.value,
      expiring_within: within.value < 0 ? null : within.value,
    })
  } catch (e) {
    notifyError(e)
  } finally {
    loading.value = false
  }
}
onMounted(load)
watch([storeId, within], load)

const daysLeft = (b: StockBatch) =>
  Math.round(
    (new Date(`${b.expires_on}T00:00:00Z`).getTime() -
      new Date(`${todayInColombo()}T00:00:00Z`).getTime()) /
      86_400_000,
  )

async function writeOff(b: StockBatch): Promise<void> {
  const ok = await confirmAction({
    title: `Write off ${b.name}?`,
    content: `${formatQuantity(b.quantity)} from the batch expiring ${b.expires_on} at ${b.store} are removed from stock as damage/loss.`,
    positiveText: 'Write off',
  })
  if (!ok) return
  try {
    await stockApi.adjust({
      store_id: b.store_id,
      reason: 'damage',
      note: `Expired ${b.expires_on}${b.batch_no ? ` (batch ${b.batch_no})` : ''}`,
      lines: [{ variant_id: b.variant_id, quantity_delta: `-${b.quantity}`, batch_id: b.id }],
    })
    notifySuccess('Written off')
    await load()
  } catch (e) {
    notifyError(e)
  }
}

const columns = computed<DataTableColumns<StockBatch>>(() => [
  {
    title: 'Expires',
    key: 'expires_on',
    render: (b) => {
      const d = daysLeft(b)
      return h('div', [
        h('div', { style: 'font-weight: 600' }, b.expires_on),
        h(
          NTag,
          {
            size: 'small',
            bordered: false,
            type: d < 0 ? 'error' : d <= 7 ? 'warning' : 'default',
          },
          () => (d < 0 ? `Expired ${-d} day(s) ago` : d === 0 ? 'Today' : `${d} day(s) left`),
        ),
      ])
    },
  },
  {
    title: 'Item',
    key: 'name',
    render: (b) =>
      h('div', [
        h('div', b.name ?? '—'),
        h(
          'div',
          { class: 'muted', style: 'font-size: 12px' },
          `${b.sku ?? ''}${b.batch_no ? ` · batch ${b.batch_no}` : ''}`,
        ),
      ]),
  },
  { title: 'Store', key: 'store' },
  { title: 'In stock', key: 'quantity', align: 'right', render: (b) => formatQuantity(b.quantity) },
  ...(canAdjust.value
    ? [
        {
          title: '',
          key: 'actions',
          align: 'right' as const,
          render: (b: StockBatch) =>
            b.expired
              ? h(
                  NButton,
                  { size: 'small', type: 'error', ghost: true, onClick: () => writeOff(b) },
                  () => 'Write off',
                )
              : null,
        },
      ]
    : []),
])
</script>

<template>
  <PageHeader
    title="Expiring stock"
    subtitle="Batches still in stock, soonest expiry first. Tills sell the first-expiring good stock first."
  >
    <template #actions>
      <div style="width: 220px">
        <StoreSelect v-model="storeId" clearable placeholder="All stores" />
      </div>
    </template>
  </PageHeader>
  <NCard>
    <NRadioGroup v-model:value="within" style="margin-bottom: 12px">
      <NRadioButton :value="7">Next 7 days</NRadioButton>
      <NRadioButton :value="30">Next 30 days</NRadioButton>
      <NRadioButton :value="90">Next 90 days</NRadioButton>
      <NRadioButton :value="-1">All batches</NRadioButton>
    </NRadioGroup>
    <NDataTable
      :columns="columns"
      :data="rows"
      :loading="loading"
      :bordered="false"
      data-test="expiring-table"
    />
  </NCard>
</template>
