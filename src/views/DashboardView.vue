<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import {
  NButton,
  NCard,
  NDataTable,
  NEmpty,
  NGi,
  NGrid,
  NSkeleton,
  type DataTableColumns,
} from 'naive-ui'
import { AlertCircleOutline, CartOutline, CashOutline, StatsChartOutline } from '@vicons/ionicons5'
import PageHeader from '@/components/PageHeader.vue'
import SalesChart from '@/components/SalesChart.vue'
import StatCard from '@/components/StatCard.vue'
import { reportsApi } from '@/api/endpoints'
import type { LowStockRow, SalesSummaryRow } from '@/api/types'
import { addDays, todayInColombo } from '@/lib/dates'
import { formatMoney } from '@/lib/money'
import { useAuthStore } from '@/stores/auth'
import { notifyError } from '@/ui/feedback'

const auth = useAuthStore()
const canSeeReports = computed(() => auth.can('reports.view'))

const DAYS = 14
const loading = ref(true)
const days = ref<SalesSummaryRow[]>([])
const lowStock = ref<LowStockRow[]>([])

const today = todayInColombo()
const range = Array.from({ length: DAYS }, (_, i) => addDays(today, i - (DAYS - 1)))

const byDate = computed(() => new Map(days.value.map((row) => [row.date, row])))
const todayRow = computed(() => byDate.value.get(today))
const chartLabels = computed(() =>
  range.map((d) =>
    new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
      timeZone: 'UTC',
    }),
  ),
)
const chartValues = computed(() => range.map((d) => byDate.value.get(d)?.net_cents ?? 0))

const averageSale = computed(() => {
  const row = todayRow.value
  return row && row.sales_count > 0 ? Math.round(row.total_cents / row.sales_count) : 0
})

const lowStockColumns: DataTableColumns<LowStockRow> = [
  {
    title: 'Item',
    key: 'item',
    render: (row) =>
      row.variant && row.variant !== row.item ? `${row.item} — ${row.variant}` : row.item,
  },
  { title: 'Store', key: 'store' },
  { title: 'In stock', key: 'quantity', align: 'right' },
  { title: 'Threshold', key: 'threshold', align: 'right' },
]

onMounted(async () => {
  if (!canSeeReports.value) {
    loading.value = false
    return
  }

  try {
    const [summary, low] = await Promise.all([
      reportsApi.salesSummary(range[0] ?? today, today),
      reportsApi.lowStock(),
    ])
    days.value = summary.rows
    lowStock.value = low.rows
  } catch (e) {
    notifyError(e)
  } finally {
    loading.value = false
  }
})
</script>

<template>
  <PageHeader
    :title="`Welcome, ${auth.user?.name?.split(' ')[0] ?? ''}`"
    :subtitle="auth.tenant?.name"
  />

  <template v-if="canSeeReports">
    <NGrid cols="1 s:2 l:4" responsive="screen" :x-gap="16" :y-gap="16">
      <NGi
        ><StatCard
          label="Today's net sales"
          :value="formatMoney(todayRow?.net_cents ?? 0)"
          :icon="CashOutline"
          color="#16a34a"
          :loading="loading"
      /></NGi>
      <NGi
        ><StatCard
          label="Sales today"
          :value="String(todayRow?.sales_count ?? 0)"
          :icon="CartOutline"
          color="#2563eb"
          :loading="loading"
      /></NGi>
      <NGi
        ><StatCard
          label="Average sale"
          :value="formatMoney(averageSale)"
          :icon="StatsChartOutline"
          color="#7c3aed"
          :loading="loading"
      /></NGi>
      <NGi
        ><StatCard
          label="Low-stock items"
          :value="String(lowStock.length)"
          :icon="AlertCircleOutline"
          color="#ea580c"
          :loading="loading"
      /></NGi>
    </NGrid>

    <NGrid cols="1 l:5" responsive="screen" :x-gap="16" :y-gap="16" style="margin-top: 16px">
      <NGi span="1 l:3">
        <NCard :title="`Net sales, last ${DAYS} days`" size="small">
          <NSkeleton v-if="loading" height="280px" />
          <SalesChart v-else :labels="chartLabels" :values="chartValues" />
        </NCard>
      </NGi>
      <NGi span="1 l:2">
        <NCard title="Low stock" size="small">
          <NSkeleton v-if="loading" text :repeat="6" />
          <NEmpty
            v-else-if="!lowStock.length"
            description="Nothing is below its low-stock threshold."
          />
          <NDataTable
            v-else
            size="small"
            :columns="lowStockColumns"
            :data="lowStock.slice(0, 8)"
            :bordered="false"
          />
        </NCard>
      </NGi>
    </NGrid>
  </template>

  <NCard v-else title="Quick links">
    <div class="quick-links">
      <RouterLink :to="{ name: 'items' }"><NButton>Items</NButton></RouterLink>
      <RouterLink :to="{ name: 'customers' }"><NButton>Customers</NButton></RouterLink>
    </div>
  </NCard>
</template>

<style scoped>
.quick-links {
  display: flex;
  gap: 12px;
}
</style>
