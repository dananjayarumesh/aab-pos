<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { NButton, NCard, NInputNumber, NSpace, NSwitch } from 'naive-ui'
import { stockApi } from '@/api/endpoints'
import type { Item } from '@/api/types'
import StoreSelect from '@/components/StoreSelect.vue'
import { formatQuantity } from '@/lib/money'
import { variantGrid } from '@/lib/variantGrid'
import { useAuthStore } from '@/stores/auth'
import { notifyError, notifySuccess } from '@/ui/feedback'

/**
 * Clothing (size_grid): an item's stock in one store as a size × colour grid; switch to
 * "Receive" to type a delivery into the grid.
 */
const props = defineProps<{ item: Item }>()
const auth = useAuthStore()
const grid = computed(() => variantGrid(props.item))
const storeId = ref<string | null>(auth.stores[0]?.id ?? null)
const stock = ref<Record<string, string>>({})
const receiving = ref(false)
const incoming = reactive<Record<string, number | null>>({})
const saving = ref(false)
const canReceive = computed(() => auth.can('stock.manage'))

async function load(): Promise<void> {
  if (!storeId.value) return
  try {
    const page = await stockApi.levels({
      item_id: props.item.id,
      store_id: storeId.value,
      limit: 100,
    })
    stock.value = Object.fromEntries(page.data.map((l) => [l.variant_id, l.quantity]))
  } catch (e) {
    notifyError(e)
  }
}
watch([storeId, () => props.item.id], load, { immediate: true })

const total = computed(() =>
  Object.values(incoming).reduce<number>((s, q) => s + Math.max(0, Math.round(q ?? 0)), 0),
)

async function receive(): Promise<void> {
  if (!storeId.value || !total.value) return
  saving.value = true
  try {
    await stockApi.receive({
      store_id: storeId.value,
      note: 'Received by size grid',
      lines: Object.entries(incoming)
        .filter(([, q]) => Math.round(q ?? 0) > 0)
        .map(([variant_id, q]) => ({ variant_id, quantity: Math.round(q ?? 0) })),
    })
    notifySuccess(`${total.value} received`)
    for (const k of Object.keys(incoming)) delete incoming[k]
    receiving.value = false
    await load()
  } catch (e) {
    notifyError(e)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <NCard v-if="grid && item.track_stock" title="Stock by size and colour" style="margin-top: 16px">
    <template #header-extra>
      <NSpace align="center">
        <div style="width: 220px"><StoreSelect v-model="storeId" /></div>
        <label v-if="canReceive" class="toggle"
          ><NSwitch v-model:value="receiving" data-test="grid-receive" /> Receive</label
        >
      </NSpace>
    </template>
    <table class="grid" data-test="stock-grid">
      <thead>
        <tr>
          <th>{{ grid.rowName }}{{ grid.colName ? ` / ${grid.colName}` : '' }}</th>
          <th v-for="c in grid.cols" :key="c">{{ c }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="r in grid.rows" :key="r">
          <th>{{ r }}</th>
          <td v-for="c in grid.cols" :key="c">
            <template v-if="grid.cell(r, c)">
              <NInputNumber
                v-if="receiving"
                v-model:value="incoming[grid.cell(r, c)!.id]"
                :min="0"
                :show-button="false"
                placeholder="0"
                size="small"
                :data-test="`grid-in-${r}-${c}`"
              />
              <span
                v-else
                class="qty"
                :class="{ 'qty--out': Number(stock[grid.cell(r, c)!.id] ?? 0) <= 0 }"
                >{{ formatQuantity(stock[grid.cell(r, c)!.id] ?? '0') }}</span
              >
            </template>
            <span v-else class="muted">—</span>
          </td>
        </tr>
      </tbody>
    </table>
    <NSpace v-if="receiving" justify="end" style="margin-top: 12px">
      <NButton
        type="primary"
        :loading="saving"
        :disabled="!total"
        data-test="grid-receive-save"
        @click="receive"
        >Receive {{ total }} item(s)</NButton
      >
    </NSpace>
  </NCard>
</template>

<style scoped>
.grid {
  border-collapse: separate;
  border-spacing: 6px;
}
th {
  font-weight: 600;
  padding: 2px 8px;
}
tbody th {
  text-align: left;
}
td {
  min-width: 80px;
  text-align: center;
}
.qty {
  font-variant-numeric: tabular-nums;
  font-weight: 600;
}
.qty--out {
  color: #9ca3af;
}
.toggle {
  display: flex;
  align-items: center;
  gap: 6px;
}
</style>
