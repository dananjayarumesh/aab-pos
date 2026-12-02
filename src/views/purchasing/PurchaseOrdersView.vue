<script setup lang="ts">
import { h, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { refDebounced } from '@vueuse/core'
import { NButton, NCard, NDataTable, NInput, NSelect, NTag, type DataTableColumns } from 'naive-ui'
import { purchaseOrdersApi } from '@/api/endpoints'
import type { PurchaseOrder, PurchaseOrderStatus } from '@/api/types'
import CursorPager from '@/components/CursorPager.vue'
import PageHeader from '@/components/PageHeader.vue'
import { useCursorList } from '@/composables/useCursorList'
import { formatDate } from '@/lib/dates'
import { formatMoney } from '@/lib/money'
import { PO_STATUS } from '@/lib/purchasing'
import { useAuthStore } from '@/stores/auth'

/** Purchase orders: open ones first by default. */
const auth = useAuthStore()
const router = useRouter()
const search = ref('')
const q = refDebounced(search, 300)
const status = ref<PurchaseOrderStatus | 'open' | null>('open')
const list = useCursorList<PurchaseOrder>(purchaseOrdersApi.list, () => ({
  q: q.value.trim(),
  status: status.value,
}))
onMounted(() => list.load())
const statusOptions = [
  { label: 'Open (not fully received)', value: 'open' },
  ...Object.entries(PO_STATUS).map(([value, s]) => ({ label: s.label, value })),
]

const columns: DataTableColumns<PurchaseOrder> = [
  { title: 'Number', key: 'number', render: (p) => h('strong', p.number) },
  { title: 'Date', key: 'created_at', render: (p) => formatDate(p.ordered_at ?? p.created_at) },
  { title: 'Supplier', key: 'supplier', render: (p) => p.supplier?.name ?? '—' },
  { title: 'Deliver to', key: 'store_name', render: (p) => p.store_name ?? '—' },
  { title: 'Expected', key: 'expected_on', render: (p) => p.expected_on ?? '—' },
  {
    title: 'Status',
    key: 'status',
    render: (p) =>
      h(
        NTag,
        { size: 'small', bordered: false, type: PO_STATUS[p.status].type },
        () => PO_STATUS[p.status].label,
      ),
  },
  { title: 'Total', key: 'total_cents', align: 'right', render: (p) => formatMoney(p.total_cents) },
]
const rowProps = (p: PurchaseOrder) => ({
  style: 'cursor: pointer',
  onClick: () => router.push({ name: 'purchase-order-edit', params: { id: p.id } }),
})
</script>

<template>
  <PageHeader
    title="Purchase orders"
    subtitle="Orders to suppliers, received at the store they're for."
  >
    <template #actions>
      <NButton
        v-if="auth.can('purchasing.manage')"
        type="primary"
        data-test="new-po"
        @click="router.push({ name: 'purchase-order-create' })"
        >New purchase order</NButton
      >
    </template>
  </PageHeader>
  <NCard>
    <div class="toolbar">
      <NInput
        v-model:value="search"
        clearable
        placeholder="PO number or supplier"
        class="toolbar__search"
      />
      <NSelect
        v-model:value="status"
        :options="statusOptions"
        clearable
        placeholder="Any status"
        style="width: 240px"
      />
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
