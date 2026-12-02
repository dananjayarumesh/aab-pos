<script setup lang="ts">
import { h, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { refDebounced } from '@vueuse/core'
import { NButton, NCard, NDataTable, NInput, NSelect, NTag, type DataTableColumns } from 'naive-ui'
import { repairsApi } from '@/api/endpoints'
import type { RepairJob, RepairStatus } from '@/api/types'
import CursorPager from '@/components/CursorPager.vue'
import PageHeader from '@/components/PageHeader.vue'
import StoreSelect from '@/components/StoreSelect.vue'
import { useCursorList } from '@/composables/useCursorList'
import { formatDate } from '@/lib/dates'
import { formatMoney } from '@/lib/money'
import { REPAIR_STATUSES, repairStatus } from '@/lib/repairs'
import { useAuthStore } from '@/stores/auth'

/** Repair jobs: what's in the shop, by status. */
const auth = useAuthStore()
const router = useRouter()

const search = ref('')
const q = refDebounced(search, 300)
const status = ref<RepairStatus | 'open' | null>('open')
const storeId = ref<string | null>(null)
const statusOptions = [
  { label: 'In the shop', value: 'open' },
  ...REPAIR_STATUSES.map((s) => ({ label: s.label, value: s.value })),
]

const list = useCursorList<RepairJob>(repairsApi.list, () => ({
  q: q.value.trim(),
  status: status.value,
  store_id: storeId.value,
}))
onMounted(() => list.load())

const columns: DataTableColumns<RepairJob> = [
  { title: 'Job', key: 'number', render: (row) => h('strong', row.number) },
  { title: 'Received', key: 'created_at', render: (row) => formatDate(row.created_at) },
  {
    title: 'Customer',
    key: 'customer',
    render: (row) =>
      h('div', [
        h('div', row.customer?.name ?? '—'),
        h('div', { class: 'muted', style: 'font-size: 12px' }, row.customer?.phone ?? ''),
      ]),
  },
  {
    title: 'Device',
    key: 'device',
    render: (row) =>
      h('div', [
        h('div', row.device),
        h('div', { class: 'muted', style: 'font-size: 12px' }, row.fault),
      ]),
  },
  {
    title: 'Status',
    key: 'status',
    render: (row) => {
      const s = repairStatus(row.status)
      return h(NTag, { size: 'small', bordered: false, type: s.type }, () => s.label)
    },
  },
  {
    title: 'Promised',
    key: 'promised_on',
    render: (row) => row.promised_on ?? '—',
  },
  {
    title: 'Bill / advance',
    key: 'total_cents',
    align: 'right',
    render: (row) =>
      h('div', [
        h('div', row.total_cents ? formatMoney(row.total_cents) : '—'),
        row.advance_cents
          ? h(
              'div',
              { class: 'muted', style: 'font-size: 12px' },
              `Advance ${formatMoney(row.advance_cents)}`,
            )
          : null,
      ]),
  },
]

const rowProps = (row: RepairJob) => ({
  style: 'cursor: pointer',
  onClick: () => router.push({ name: 'repair-edit', params: { id: row.id } }),
})
</script>

<template>
  <PageHeader title="Repairs" subtitle="Devices booked in for repair or service.">
    <template #actions>
      <NButton
        v-if="auth.can('repairs.manage')"
        type="primary"
        data-test="new-repair"
        @click="router.push({ name: 'repair-create' })"
        >Book in a device</NButton
      >
    </template>
  </PageHeader>

  <NCard>
    <div class="toolbar">
      <NInput
        v-model:value="search"
        clearable
        placeholder="Job number, customer, phone or serial"
        class="toolbar__search"
      />
      <NSelect
        v-model:value="status"
        :options="statusOptions"
        clearable
        placeholder="Any status"
        style="width: 240px"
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
