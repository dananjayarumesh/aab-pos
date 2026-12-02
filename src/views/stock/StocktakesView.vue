<script setup lang="ts">
import { computed, h, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import {
  NButton,
  NCard,
  NDataTable,
  NForm,
  NFormItem,
  NInput,
  NModal,
  NSelect,
  NSpace,
  NTag,
  type DataTableColumns,
} from 'naive-ui'
import { categoriesApi, stocktakesApi } from '@/api/endpoints'
import type { Category, Stocktake } from '@/api/types'
import CursorPager from '@/components/CursorPager.vue'
import FormErrors from '@/components/FormErrors.vue'
import PageHeader from '@/components/PageHeader.vue'
import StoreSelect from '@/components/StoreSelect.vue'
import { useCursorList } from '@/composables/useCursorList'
import { useFormErrors } from '@/composables/useFormErrors'
import { formatDate } from '@/lib/dates'
import { STOCKTAKE_STATUS } from '@/lib/stocktakes'
import { useAuthStore } from '@/stores/auth'

/** Stocktakes: start a count for a store (or one category) and open it. */
const auth = useAuthStore()
const router = useRouter()
const list = useCursorList<Stocktake>(stocktakesApi.list, () => ({}))
onMounted(() => list.load())

const showStart = ref(false)
const storeId = ref<string | null>(auth.stores.length === 1 ? (auth.stores[0]?.id ?? null) : null)
const categoryId = ref<string | null>(null)
const note = ref('')
const categories = ref<Category[]>([])
const starting = ref(false)
const errors = useFormErrors()
const categoryOptions = computed(() =>
  categories.value.map((c) => ({ label: c.name, value: c.id })),
)

async function openStart(): Promise<void> {
  errors.clear()
  showStart.value = true
  if (!categories.value.length) {
    try {
      categories.value = (await categoriesApi.list({ limit: 100 })).data
    } catch (e) {
      errors.handle(e)
    }
  }
}

async function start(): Promise<void> {
  if (!storeId.value) return
  starting.value = true
  try {
    const take = await stocktakesApi.start({
      store_id: storeId.value,
      category_id: categoryId.value,
      note: note.value.trim() || null,
    })
    showStart.value = false
    await router.push({ name: 'stocktake', params: { id: take.id } })
  } catch (e) {
    errors.handle(e)
  } finally {
    starting.value = false
  }
}

const columns: DataTableColumns<Stocktake> = [
  { title: 'Number', key: 'number', render: (t) => h('strong', t.number) },
  { title: 'Started', key: 'created_at', render: (t) => formatDate(t.created_at) },
  { title: 'Store', key: 'store_name', render: (t) => t.store_name ?? '—' },
  { title: 'Items', key: 'category', render: (t) => t.category ?? 'Everything' },
  { title: 'By', key: 'user_name', render: (t) => t.user_name ?? '—' },
  {
    title: 'Status',
    key: 'status',
    render: (t) =>
      h(
        NTag,
        { size: 'small', bordered: false, type: STOCKTAKE_STATUS[t.status].type },
        () => STOCKTAKE_STATUS[t.status].label,
      ),
  },
]
const rowProps = (t: Stocktake) => ({
  style: 'cursor: pointer',
  onClick: () => router.push({ name: 'stocktake', params: { id: t.id } }),
})
</script>

<template>
  <PageHeader
    title="Stocktakes"
    subtitle="Count what's on the shelves and correct the stock to match."
  >
    <template #actions>
      <NButton
        v-if="auth.can('stock.manage')"
        type="primary"
        data-test="new-stocktake"
        @click="openStart"
        >Start stocktake</NButton
      >
    </template>
  </PageHeader>
  <NCard>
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
  <NModal v-model:show="showStart" preset="card" title="Start stocktake" style="max-width: 460px">
    <FormErrors :messages="errors.unmatched(['store_id', 'category_id', 'note'])" />
    <NForm @submit.prevent="start">
      <NFormItem
        label="Store"
        :feedback="errors.feedback('store_id')"
        :validation-status="errors.status('store_id')"
      >
        <StoreSelect v-model="storeId" />
      </NFormItem>
      <NFormItem
        label="Items to count"
        :feedback="errors.feedback('category_id')"
        :validation-status="errors.status('category_id')"
      >
        <NSelect
          v-model:value="categoryId"
          :options="categoryOptions"
          clearable
          filterable
          placeholder="Everything (all categories)"
        />
      </NFormItem>
      <NFormItem label="Note">
        <NInput v-model:value="note" placeholder="e.g. Year-end count" />
      </NFormItem>
      <p class="muted" style="margin-top: 0">
        Items with serial numbers are checked on the Serial numbers screen.
      </p>
      <NSpace justify="end">
        <NButton @click="showStart = false">Cancel</NButton>
        <NButton
          type="primary"
          attr-type="submit"
          :loading="starting"
          :disabled="!storeId"
          data-test="start-stocktake"
          >Start counting</NButton
        >
      </NSpace>
    </NForm>
  </NModal>
</template>
