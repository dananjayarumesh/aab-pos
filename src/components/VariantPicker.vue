<script setup lang="ts">
import { ref } from 'vue'
import { NSelect, type SelectOption } from 'naive-ui'
import { useDebounceFn } from '@vueuse/core'
import { itemsApi } from '@/api/endpoints'
import type { UnitType } from '@/api/types'
import { notifyError } from '@/ui/feedback'

export interface PickedVariant {
  id: string
  label: string
  sku: string
  unitType: UnitType
  costCents: number | null
  /** Units need a serial number each. */
  tracksSerials: boolean
  /** Stock comes in batches with expiry dates. */
  tracksExpiry: boolean
  priceCents: number
  taxRateIds: string[]
  warrantyMonths: number | null
}

/** Searches the catalog (name, SKU or barcode) and picks one variant. */
const props = defineProps<{
  placeholder?: string
  disabled?: boolean
  /** Label for a variant already chosen (e.g. when editing), shown until the user searches. */
  initialLabel?: string | null
}>()
const model = defineModel<string | null>({ default: null })
const emit = defineEmits<{ pick: [variant: PickedVariant | null] }>()

const options = ref<SelectOption[]>(
  model.value && props.initialLabel ? [{ label: props.initialLabel, value: model.value }] : [],
)
const loading = ref(false)
const picked = new Map<string, PickedVariant>()

const search = useDebounceFn(async (query: string) => {
  if (!query.trim()) {
    return
  }

  loading.value = true
  try {
    const page = await itemsApi.list({ q: query.trim(), limit: 20 })
    options.value = page.data.flatMap((item) =>
      (item.variants ?? []).map((v) => {
        const label = v.name && v.name !== item.name ? `${item.name} — ${v.name}` : item.name
        picked.set(v.id, {
          id: v.id,
          label,
          sku: v.sku,
          unitType: item.unit_type,
          costCents: v.cost_cents,
          tracksSerials: item.tracks_serials ?? false,
          tracksExpiry: item.tracks_expiry ?? false,
          priceCents: v.price_cents,
          taxRateIds: item.tax_rate_ids ?? [],
          warrantyMonths: item.warranty_months ?? null,
        })
        return { label: `${label} · ${v.sku}`, value: v.id }
      }),
    )
  } catch (e) {
    notifyError(e)
  } finally {
    loading.value = false
  }
}, 250)

function onUpdate(value: string | null): void {
  model.value = value
  emit('pick', value ? (picked.get(value) ?? null) : null)
}
</script>

<template>
  <NSelect
    :value="model"
    :options="options"
    :loading="loading"
    :disabled="disabled"
    :placeholder="placeholder ?? 'Search items by name, SKU or barcode'"
    filterable
    remote
    clearable
    @search="search"
    @update:value="onUpdate"
  />
</template>
