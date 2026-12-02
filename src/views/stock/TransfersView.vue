<script setup lang="ts">
import { h, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { NButton, NCard, NDataTable, NInput, NSelect, NTag, type DataTableColumns } from 'naive-ui'
import { refDebounced } from '@vueuse/core'
import { transfersApi } from '@/api/endpoints'
import type { StockTransfer } from '@/api/types'
import CursorPager from '@/components/CursorPager.vue'
import PageHeader from '@/components/PageHeader.vue'
import StoreSelect from '@/components/StoreSelect.vue'
import { useCursorList } from '@/composables/useCursorList'
import { formatDate } from '@/lib/dates'
import { TRANSFER_STATUS } from '@/lib/transfers'
import { useAuthStore } from '@/stores/auth'

/** Transfers between stores, in transit first by default. */
const auth = useAuthStore()
const router = useRouter()
const search = ref('')
const q = refDebounced(search, 300)
const status = ref<StockTransfer['status'] | null>('in_transit')
const storeId = ref<string | null>(null)
const list = useCursorList<StockTransfer>(transfersApi.list, () => ({
  q: q.value.trim(),
  status: status.value,
  store_id: storeId.value,
}))
onMounted(() => list.load())
const statusOptions = Object.entries(TRANSFER_STATUS).map(([value, s]) => ({
  label: s.label,
  value,
}))

const columns: DataTableColumns<StockTransfer> = [
  { title: 'Number', key: 'number', render: (t) => h('strong', t.number) },
  { title: 'Sent', key: 'created_at', render: (t) => formatDate(t.created_at) },
  { title: 'From', key: 'from_store_name', render: (t) => t.from_store_name ?? '—' },
  { title: 'To', key: 'to_store_name', render: (t) => t.to_store_name ?? '—' },
  { title: 'Lines', key: 'lines_count', align: 'right' },
  { title: 'Sent by', key: 'sent_by_name', render: (t) => t.sent_by_name ?? '—' },
  {
    title: 'Status',
    key: 'status',
    render: (t) =>
      h(
        NTag,
        { size: 'small', bordered: false, type: TRANSFER_STATUS[t.status].type },
        () => TRANSFER_STATUS[t.status].label,
      ),
  },
]
const rowProps = (t: StockTransfer) => ({
  style: 'cursor: pointer',
  onClick: () => router.push({ name: 'transfer', params: { id: t.id } }),
})
</script>

<template>
  <PageHeader
    title="Transfers"
    subtitle="Stock sent between your stores. It leaves when sent and arrives when the other store receives it."
  >
    <template #actions>
      <NButton
        v-if="auth.can('stock.manage')"
        type="primary"
        data-test="new-transfer"
        @click="router.push({ name: 'transfer-create' })"
        >New transfer</NButton
      >
    </template>
  </PageHeader>
  <NCard>
    <div class="toolbar">
      <NInput
        v-model:value="search"
        clearable
        placeholder="Transfer number"
        class="toolbar__search"
      />
      <NSelect
        v-model:value="status"
        :options="statusOptions"
        clearable
        placeholder="Any status"
        style="width: 180px"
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
