<script setup lang="ts">
import { computed, h, onMounted, reactive, ref, watch } from 'vue'
import {
  NButton,
  NCard,
  NCheckbox,
  NCheckboxGroup,
  NDataTable,
  NDatePicker,
  NForm,
  NFormItem,
  NGi,
  NGrid,
  NInput,
  NInputNumber,
  NModal,
  NRadioButton,
  NRadioGroup,
  NSelect,
  NSpace,
  NSwitch,
  NTag,
  type DataTableColumns,
  type SelectOption,
} from 'naive-ui'
import { useDebounceFn } from '@vueuse/core'
import { api, listAll } from '@/api'
import { itemsApi, promotionsApi } from '@/api/endpoints'
import type { Category, Promotion, PromotionType } from '@/api/types'
import FormErrors from '@/components/FormErrors.vue'
import MoneyInput from '@/components/MoneyInput.vue'
import PageHeader from '@/components/PageHeader.vue'
import { useFormErrors } from '@/composables/useFormErrors'
import { todayInColombo } from '@/lib/dates'
import { percentToBps } from '@/lib/money'
import { useAuthStore } from '@/stores/auth'
import { confirmAction, notifyError, notifySuccess } from '@/ui/feedback'

/**
 * Automatic promotions: % off, multi-buy (3 for Rs 500) or buy X get Y free, on chosen items
 * and categories, within dates, weekdays and stores. The tills apply them by themselves.
 */
const auth = useAuthStore()
const canEdit = computed(() => auth.can('pricing.manage'))

const promotions = ref<Promotion[]>([])
const categories = ref<Category[]>([])
const loading = ref(true)

async function load(): Promise<void> {
  try {
    promotions.value = await promotionsApi.list()
  } catch (e) {
    notifyError(e)
  } finally {
    loading.value = false
  }
}
onMounted(async () => {
  await load()
  categories.value = await listAll<Category>(api, '/categories').catch(() => [])
})

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const TYPES: { value: PromotionType; label: string }[] = [
  { value: 'percent', label: '% off' },
  { value: 'multi_buy', label: 'Multi-buy (e.g. 3 for Rs 500)' },
  { value: 'buy_x_get_y', label: 'Buy X get Y free' },
]

/** Running, scheduled, ended or off (today in Colombo). */
function state(p: Promotion): { label: string; type: 'success' | 'info' | 'default' | 'warning' } {
  const today = todayInColombo()
  if (!p.is_active) return { label: 'Off', type: 'default' }
  if (p.ends_on && p.ends_on < today) return { label: 'Ended', type: 'default' }
  if (p.starts_on && p.starts_on > today) return { label: 'Scheduled', type: 'info' }
  // ISO weekday of today's Colombo date (1 = Monday).
  const weekday = ((new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7) + 1
  if (p.days_of_week && !p.days_of_week.includes(weekday))
    return { label: 'Not today', type: 'info' }
  return { label: 'Running', type: 'success' }
}

function when(p: Promotion): string {
  const range =
    p.starts_on || p.ends_on ? `${p.starts_on ?? '…'} to ${p.ends_on ?? '…'}` : 'No end date'
  const days = p.days_of_week ? ` · ${p.days_of_week.map((d) => DAYS[d - 1]).join(', ')}` : ''
  return range + days
}

const columns = computed<DataTableColumns<Promotion>>(() => [
  {
    title: 'Promotion',
    key: 'name',
    render: (row) =>
      h('div', [
        h('div', { style: 'font-weight: 600' }, row.name),
        h('div', { class: 'muted', style: 'font-size: 12px' }, row.summary),
      ]),
  },
  {
    title: 'Applies to',
    key: 'targets',
    render: (row) => {
      const cats = row.category_ids
        .map((id) => categories.value.find((c) => c.id === id)?.name)
        .filter(Boolean)
      const parts = [...cats, row.item_ids.length ? `${row.item_ids.length} item(s)` : null]
      return parts.filter(Boolean).join(', ')
    },
  },
  { title: 'When', key: 'when', render: when },
  {
    title: 'Status',
    key: 'status',
    render: (row) => {
      const s = state(row)
      return h(NTag, { size: 'small', bordered: false, type: s.type }, () => s.label)
    },
  },
  ...(canEdit.value
    ? [
        {
          title: '',
          key: 'actions',
          align: 'right' as const,
          render: (row: Promotion) =>
            h(NSpace, { justify: 'end' }, () => [
              h(NButton, { size: 'small', onClick: () => open(row) }, () => 'Edit'),
              h(
                NButton,
                { size: 'small', type: 'error', ghost: true, onClick: () => remove(row) },
                () => 'Delete',
              ),
            ]),
        },
      ]
    : []),
])

// ---- Editor ----
const showForm = ref(false)
const editing = ref<Promotion | null>(null)
const form = reactive({
  name: '',
  type: 'percent' as PromotionType,
  percent: null as number | null,
  buy: 3 as number | null,
  get: 1 as number | null,
  bundleCents: null as number | null,
  startsOn: null as string | null,
  endsOn: null as string | null,
  days: [] as number[],
  storeIds: [] as string[],
  active: true,
  itemIds: [] as string[],
  categoryIds: [] as string[],
})
const saving = ref(false)
const errors = useFormErrors()

// Sensible starting numbers when the type changes on a new promotion: 3 for Rs …, buy 2 get 1.
watch(
  () => form.type,
  (type) => {
    if (editing.value) return
    form.buy = type === 'buy_x_get_y' ? 2 : 3
    form.get = 1
  },
)

const itemOptions = ref<SelectOption[]>([])
const itemLoading = ref(false)
const searchItems = useDebounceFn(async (q: string) => {
  if (q.trim().length < 2) return
  itemLoading.value = true
  try {
    const found = (await itemsApi.list({ q: q.trim(), limit: 30 })).data.map((i) => ({
      label: i.name,
      value: i.id,
    }))
    const keep = itemOptions.value.filter((o) => form.itemIds.includes(o.value as string))
    itemOptions.value = [...keep, ...found.filter((f) => !keep.some((k) => k.value === f.value))]
  } catch (e) {
    notifyError(e)
  } finally {
    itemLoading.value = false
  }
}, 250)

const categoryOptions = computed(() =>
  categories.value.map((c) => ({ label: c.name, value: c.id })),
)
const storeOptions = computed(() => auth.stores.map((s) => ({ label: s.name, value: s.id })))

async function open(p: Promotion | null): Promise<void> {
  editing.value = p
  form.name = p?.name ?? ''
  form.type = p?.type ?? 'percent'
  form.percent = p?.percent_bps != null ? p.percent_bps / 100 : null
  form.buy = p?.buy_quantity ?? 3
  form.get = p?.get_quantity ?? 1
  form.bundleCents = p?.bundle_price_cents ?? null
  form.startsOn = p?.starts_on ?? null
  form.endsOn = p?.ends_on ?? null
  form.days = [...(p?.days_of_week ?? [])]
  form.storeIds = [...(p?.store_ids ?? [])]
  form.active = p?.is_active ?? true
  form.itemIds = [...(p?.item_ids ?? [])]
  form.categoryIds = [...(p?.category_ids ?? [])]
  itemOptions.value = []
  errors.clear()
  showForm.value = true
  // Names for the items already chosen.
  if (form.itemIds.length) {
    const items = await Promise.all(form.itemIds.map((id) => itemsApi.get(id).catch(() => null)))
    itemOptions.value = items.filter(Boolean).map((i) => ({ label: i!.name, value: i!.id }))
  }
}

const ready = computed(
  () =>
    !!form.name.trim() &&
    (form.itemIds.length > 0 || form.categoryIds.length > 0) &&
    (form.type === 'percent'
      ? !!form.percent
      : form.type === 'multi_buy'
        ? (form.buy ?? 0) >= 2 && form.bundleCents !== null
        : (form.buy ?? 0) >= 1 && (form.get ?? 0) >= 1),
)

async function save(): Promise<void> {
  saving.value = true
  errors.clear()
  const body = {
    name: form.name.trim(),
    type: form.type,
    percent_bps: form.type === 'percent' ? percentToBps(form.percent) : null,
    buy_quantity: form.type === 'percent' ? null : Math.round(form.buy ?? 0),
    get_quantity: form.type === 'buy_x_get_y' ? Math.round(form.get ?? 0) : null,
    bundle_price_cents: form.type === 'multi_buy' ? form.bundleCents : null,
    starts_on: form.startsOn,
    ends_on: form.endsOn,
    days_of_week: form.days.length && form.days.length < 7 ? [...form.days].sort() : null,
    store_ids: form.storeIds.length ? form.storeIds : null,
    is_active: form.active,
    item_ids: form.itemIds,
    category_ids: form.categoryIds,
  }
  try {
    if (editing.value) await promotionsApi.update(editing.value.id, body)
    else await promotionsApi.create(body)
    showForm.value = false
    notifySuccess('Promotion saved. Tills pick it up within a minute.')
    await load()
  } catch (e) {
    errors.handle(e)
  } finally {
    saving.value = false
  }
}

async function remove(p: Promotion): Promise<void> {
  if (
    !(await confirmAction({
      title: `Delete ${p.name}?`,
      content: 'Past sales keep the saving on their receipts. To pause it, switch it off instead.',
    }))
  )
    return
  try {
    await promotionsApi.remove(p.id)
    notifySuccess('Promotion deleted')
    await load()
  } catch (e) {
    notifyError(e)
  }
}
</script>

<template>
  <PageHeader
    title="Promotions"
    subtitle="Offers the tills apply by themselves. A manual discount on a line replaces its promotion."
  >
    <template #actions>
      <NButton v-if="canEdit" type="primary" data-test="new-promotion" @click="open(null)"
        >New promotion</NButton
      >
    </template>
  </PageHeader>

  <NCard>
    <NDataTable
      :columns="columns"
      :data="promotions"
      :loading="loading"
      :bordered="false"
      data-test="promotions-table"
    />
  </NCard>

  <NModal
    v-model:show="showForm"
    preset="card"
    :title="editing ? `Edit ${editing.name}` : 'New promotion'"
    style="max-width: 720px"
  >
    <FormErrors
      :messages="
        errors.unmatched([
          'name',
          'percent_bps',
          'buy_quantity',
          'get_quantity',
          'bundle_price_cents',
          'item_ids',
          'ends_on',
        ])
      "
    />
    <NForm @submit.prevent="save">
      <NFormItem
        label="Name (shown on receipts)"
        :feedback="errors.feedback('name')"
        :validation-status="errors.status('name')"
        ><NInput v-model:value="form.name" placeholder="e.g. Biscuits 3 for Rs 500"
      /></NFormItem>
      <NFormItem label="Type">
        <NRadioGroup v-model:value="form.type" data-test="promo-type">
          <NRadioButton v-for="t in TYPES" :key="t.value" :value="t.value">{{
            t.label
          }}</NRadioButton>
        </NRadioGroup>
      </NFormItem>
      <NSpace :size="16">
        <NFormItem
          v-if="form.type === 'percent'"
          label="Percent off"
          :feedback="errors.feedback('percent_bps')"
          :validation-status="errors.status('percent_bps')"
        >
          <NInputNumber v-model:value="form.percent" :min="0.01" :max="100" style="width: 140px">
            <template #suffix>%</template>
          </NInputNumber>
        </NFormItem>
        <template v-if="form.type === 'multi_buy'">
          <NFormItem
            label="Buy"
            :feedback="errors.feedback('buy_quantity')"
            :validation-status="errors.status('buy_quantity')"
          >
            <NInputNumber v-model:value="form.buy" :min="2" :max="50" style="width: 100px" />
          </NFormItem>
          <NFormItem
            label="For"
            :feedback="errors.feedback('bundle_price_cents')"
            :validation-status="errors.status('bundle_price_cents')"
          >
            <div style="width: 160px"><MoneyInput v-model="form.bundleCents" /></div>
          </NFormItem>
        </template>
        <template v-if="form.type === 'buy_x_get_y'">
          <NFormItem label="Buy">
            <NInputNumber v-model:value="form.buy" :min="1" :max="50" style="width: 100px" />
          </NFormItem>
          <NFormItem label="Get free" feedback="The cheapest ones are free.">
            <NInputNumber v-model:value="form.get" :min="1" :max="50" style="width: 100px" />
          </NFormItem>
        </template>
      </NSpace>
      <NGrid cols="1 m:2" responsive="screen" :x-gap="16">
        <NGi>
          <NFormItem
            label="Items"
            :feedback="errors.feedback('item_ids')"
            :validation-status="errors.status('item_ids')"
          >
            <NSelect
              v-model:value="form.itemIds"
              :options="itemOptions"
              :loading="itemLoading"
              multiple
              filterable
              remote
              placeholder="Search items"
              data-test="promo-items"
              @search="searchItems"
            />
          </NFormItem>
        </NGi>
        <NGi>
          <NFormItem label="Categories (all their items)">
            <NSelect
              v-model:value="form.categoryIds"
              :options="categoryOptions"
              multiple
              filterable
              placeholder="None"
              data-test="promo-categories"
            />
          </NFormItem>
        </NGi>
        <NGi>
          <NFormItem label="Starts">
            <NDatePicker
              v-model:formatted-value="form.startsOn"
              value-format="yyyy-MM-dd"
              type="date"
              clearable
              placeholder="Now"
            />
          </NFormItem>
        </NGi>
        <NGi>
          <NFormItem
            label="Ends (last day)"
            :feedback="errors.feedback('ends_on')"
            :validation-status="errors.status('ends_on')"
          >
            <NDatePicker
              v-model:formatted-value="form.endsOn"
              value-format="yyyy-MM-dd"
              type="date"
              clearable
              placeholder="No end"
            />
          </NFormItem>
        </NGi>
      </NGrid>
      <NFormItem label="Days (none = every day)">
        <NCheckboxGroup v-model:value="form.days">
          <NSpace>
            <NCheckbox v-for="(d, i) in DAYS" :key="d" :value="i + 1" :label="d" />
          </NSpace>
        </NCheckboxGroup>
      </NFormItem>
      <NFormItem v-if="storeOptions.length > 1" label="Stores (none = all)">
        <NSelect v-model:value="form.storeIds" :options="storeOptions" multiple placeholder="All" />
      </NFormItem>
      <NFormItem label="On"><NSwitch v-model:value="form.active" /></NFormItem>
      <NSpace justify="end">
        <NButton @click="showForm = false">Cancel</NButton>
        <NButton type="primary" attr-type="submit" :loading="saving" :disabled="!ready"
          >Save</NButton
        >
      </NSpace>
    </NForm>
  </NModal>
</template>
