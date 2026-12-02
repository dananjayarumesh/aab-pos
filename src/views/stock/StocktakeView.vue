<script setup lang="ts">
import { computed, h, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import {
  NAlert,
  NButton,
  NCard,
  NCheckbox,
  NDataTable,
  NInput,
  NInputNumber,
  NRadioButton,
  NRadioGroup,
  NSkeleton,
  NSpace,
  NStatistic,
  NTag,
  type DataTableColumns,
} from 'naive-ui'
import { stocktakesApi } from '@/api/endpoints'
import type { Stocktake, StocktakeLine } from '@/api/types'
import PageHeader from '@/components/PageHeader.vue'
import VariantPicker, { type PickedVariant } from '@/components/VariantPicker.vue'
import { formatDate } from '@/lib/dates'
import { formatMoney, formatQuantity } from '@/lib/money'
import { findLineByCode, STOCKTAKE_STATUS } from '@/lib/stocktakes'
import { useAuthStore } from '@/stores/auth'
import { confirmAction, notifyError, notifySuccess } from '@/ui/feedback'

/**
 * One stocktake: scan items (each scan adds 1) or type counts, review the differences,
 * then complete (applies them to stock) or cancel.
 */
const props = defineProps<{ id: string }>()
const auth = useAuthStore()
const router = useRouter()
const take = ref<Stocktake | null>(null)
const loading = ref(true)
const counting = computed(() => take.value?.status === 'counting' && auth.can('stock.manage'))

onMounted(async () => {
  try {
    take.value = await stocktakesApi.get(props.id)
  } catch (e) {
    notifyError(e)
  } finally {
    loading.value = false
  }
})

async function send(
  counts: { variant_id: string; quantity: number; add?: boolean }[],
): Promise<boolean> {
  if (!take.value) return false
  try {
    take.value = await stocktakesApi.count(take.value.id, counts)
    return true
  } catch (e) {
    notifyError(e)
    return false
  }
}

// ---- Scanning ----
const scan = ref('')
const lastScan = ref<{ ok: boolean; text: string } | null>(null)
async function onScan(): Promise<void> {
  const code = scan.value.trim()
  scan.value = ''
  if (!code || !take.value) return
  const line = findLineByCode(take.value.lines ?? [], code)
  if (!line) {
    lastScan.value = {
      ok: false,
      text: `${code} is not on this stocktake. Add it below if it should be counted.`,
    }
    return
  }
  if (await send([{ variant_id: line.variant_id, quantity: 1, add: true }])) {
    const now = take.value.lines?.find((l) => l.variant_id === line.variant_id)
    lastScan.value = {
      ok: true,
      text: `${line.name}: ${formatQuantity(now?.counted_quantity ?? '1')} counted`,
    }
  }
}

// ---- Adding an item that isn't listed ----
const extraId = ref<string | null>(null)
const extraQty = ref<number | null>(null)
let extraLabel = ''
function onPickExtra(v: PickedVariant | null): void {
  extraLabel = v?.label ?? ''
}
async function addExtra(): Promise<void> {
  if (!extraId.value || extraQty.value === null) return
  if (await send([{ variant_id: extraId.value, quantity: extraQty.value }])) {
    notifySuccess(`${extraLabel} counted`)
    extraId.value = null
    extraQty.value = null
  }
}

// ---- Table ----
const filter = ref<'all' | 'uncounted' | 'differences'>('all')
const search = ref('')
const rows = computed(() => {
  const q = search.value.trim().toLowerCase()
  return (take.value?.lines ?? []).filter((l) => {
    if (filter.value === 'uncounted' && l.counted_quantity !== null) return false
    if (filter.value === 'differences' && (l.variance === null || Number(l.variance) === 0))
      return false
    return !q || (l.name ?? '').toLowerCase().includes(q) || (l.sku ?? '').toLowerCase().includes(q)
  })
})

async function setCount(l: StocktakeLine, value: number | null): Promise<void> {
  if (value === null || (l.counted_quantity !== null && Number(l.counted_quantity) === value))
    return
  await send([{ variant_id: l.variant_id, quantity: value }])
}

const varianceCell = (l: StocktakeLine) => {
  if (l.variance === null) return h('span', { class: 'muted' }, 'Not counted')
  const v = Number(l.variance)
  const colour = v < 0 ? '#d03050' : v > 0 ? '#18a058' : undefined
  return h('span', { style: { color: colour } }, `${v > 0 ? '+' : ''}${formatQuantity(l.variance)}`)
}
const columns = computed<DataTableColumns<StocktakeLine>>(() => [
  {
    title: 'Item',
    key: 'name',
    render: (l) => h('div', [h('div', l.name ?? ''), h('div', { class: 'muted' }, l.sku ?? '')]),
  },
  {
    title: 'Expected',
    key: 'expected_quantity',
    align: 'right',
    render: (l) => formatQuantity(l.expected_quantity),
  },
  {
    title: 'Counted',
    key: 'counted_quantity',
    width: 140,
    render: (l) =>
      counting.value
        ? h(NInputNumber, {
            value: l.counted_quantity === null ? null : Number(l.counted_quantity),
            min: 0,
            showButton: false,
            size: 'small',
            placeholder: '—',
            onBlur: (e: FocusEvent) => {
              const raw = (e.target as HTMLInputElement).value.trim()
              void setCount(l, raw === '' ? null : Number(raw))
            },
            onKeydown: (e: KeyboardEvent) => {
              if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
            },
          })
        : l.counted_quantity === null
          ? '—'
          : formatQuantity(l.counted_quantity),
  },
  { title: 'Difference', key: 'variance', align: 'right', render: varianceCell },
  {
    title: 'At cost',
    key: 'variance_cents',
    align: 'right',
    render: (l) => (l.variance_cents ? formatMoney(l.variance_cents) : '—'),
  },
])

// ---- Finishing ----
const zeroUncounted = ref(false)
const uncounted = computed(() => (take.value?.lines_count ?? 0) - (take.value?.counted_count ?? 0))
async function complete(): Promise<void> {
  if (!take.value) return
  const content = zeroUncounted.value
    ? `Stock will be corrected to the counts, and the ${uncounted.value} items not counted will be set to zero.`
    : `Stock will be corrected to the counts. The ${uncounted.value} items not counted are left as they are.`
  if (
    !(await confirmAction({
      title: `Complete ${take.value.number}?`,
      content,
      positiveText: 'Complete and update stock',
      negativeText: 'Back',
    }))
  )
    return
  try {
    take.value = await stocktakesApi.complete(take.value.id, zeroUncounted.value)
    notifySuccess('Stock updated to the counts')
  } catch (e) {
    notifyError(e)
  }
}
async function cancel(): Promise<void> {
  if (!take.value) return
  if (
    !(await confirmAction({
      title: `Cancel ${take.value.number}?`,
      content: 'The counts are discarded and stock is not changed.',
      positiveText: 'Cancel stocktake',
      negativeText: 'Back',
    }))
  )
    return
  try {
    take.value = await stocktakesApi.cancel(take.value.id)
  } catch (e) {
    notifyError(e)
  }
}
</script>

<template>
  <PageHeader
    :title="take ? `Stocktake ${take.number}` : 'Stocktake'"
    :subtitle="
      take
        ? `${take.store_name ?? ''} · ${take.category ?? 'Everything'} · started ${formatDate(take.created_at)}${take.note ? ` · ${take.note}` : ''}`
        : ''
    "
  >
    <template #actions>
      <NSpace>
        <NButton @click="router.push({ name: 'stocktakes' })">All stocktakes</NButton>
        <NButton v-if="counting" type="error" ghost @click="cancel">Cancel</NButton>
      </NSpace>
    </template>
  </PageHeader>

  <NSkeleton v-if="loading" text :repeat="6" />
  <template v-else-if="take">
    <NCard style="margin-bottom: 16px">
      <NSpace :size="40" align="center">
        <NTag :bordered="false" :type="STOCKTAKE_STATUS[take.status].type" data-test="st-status">{{
          STOCKTAKE_STATUS[take.status].label
        }}</NTag>
        <NStatistic label="Counted" :value="`${take.counted_count} / ${take.lines_count}`" />
        <NStatistic label="Difference at cost">
          <span
            data-test="st-variance"
            :style="{ color: (take.variance_cents ?? 0) < 0 ? '#d03050' : undefined }"
            >{{ formatMoney(take.variance_cents ?? 0) }}</span
          >
        </NStatistic>
      </NSpace>
    </NCard>

    <NCard v-if="counting" title="Count" style="margin-bottom: 16px">
      <NInput
        v-model:value="scan"
        size="large"
        placeholder="Scan a barcode (or type a code and press Enter) — each scan adds 1"
        data-test="st-scan"
        autofocus
        @keydown.enter.prevent="onScan"
      />
      <NAlert
        v-if="lastScan"
        :type="lastScan.ok ? 'success' : 'warning'"
        :show-icon="false"
        style="margin-top: 8px"
        data-test="st-last-scan"
        >{{ lastScan.text }}</NAlert
      >
      <div class="extra">
        <span class="muted">Item not in the list?</span>
        <div style="flex: 1; min-width: 240px">
          <VariantPicker v-model="extraId" @pick="onPickExtra" />
        </div>
        <NInputNumber
          v-model:value="extraQty"
          :min="0"
          :show-button="false"
          placeholder="Count"
          style="width: 110px"
        />
        <NButton :disabled="!extraId || extraQty === null" @click="addExtra">Add count</NButton>
      </div>
    </NCard>

    <NCard>
      <div class="toolbar">
        <NRadioGroup v-model:value="filter" size="small">
          <NRadioButton value="all">All</NRadioButton>
          <NRadioButton value="uncounted">Not counted</NRadioButton>
          <NRadioButton value="differences">Differences</NRadioButton>
        </NRadioGroup>
        <NInput
          v-model:value="search"
          clearable
          size="small"
          placeholder="Find an item"
          style="max-width: 260px"
        />
      </div>
      <NDataTable
        :columns="columns"
        :data="rows"
        :row-key="(l: StocktakeLine) => l.variant_id"
        :bordered="false"
        :max-height="560"
        virtual-scroll
      />
      <div v-if="counting" class="finish">
        <NCheckbox v-model:checked="zeroUncounted">Set items not counted to zero</NCheckbox>
        <NButton
          type="primary"
          data-test="st-complete"
          :disabled="!take.counted_count"
          @click="complete"
          >Complete and update stock</NButton
        >
      </div>
    </NCard>
  </template>
</template>

<style scoped>
.extra {
  display: flex;
  gap: 10px;
  align-items: center;
  margin-top: 16px;
  flex-wrap: wrap;
}
.toolbar {
  display: flex;
  gap: 12px;
  align-items: center;
  margin-bottom: 12px;
  flex-wrap: wrap;
}
.finish {
  display: flex;
  justify-content: flex-end;
  gap: 16px;
  align-items: center;
  margin-top: 16px;
}
</style>
