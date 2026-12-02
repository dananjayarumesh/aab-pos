<script setup lang="ts">
import { computed, h, onMounted, reactive, ref } from 'vue'
import { refDebounced } from '@vueuse/core'
import {
  NButton,
  NCard,
  NColorPicker,
  NDataTable,
  NForm,
  NFormItem,
  NInput,
  NModal,
  NSelect,
  NSpace,
  NSwitch,
  type DataTableColumns,
} from 'naive-ui'
import { listAll, api } from '@/api'
import { categoriesApi } from '@/api/endpoints'
import type { Category } from '@/api/types'
import CursorPager from '@/components/CursorPager.vue'
import FormErrors from '@/components/FormErrors.vue'
import PageHeader from '@/components/PageHeader.vue'
import { useCursorList } from '@/composables/useCursorList'
import { useFormErrors } from '@/composables/useFormErrors'
import { useAuthStore } from '@/stores/auth'
import { confirmAction, notifyError, notifySuccess } from '@/ui/feedback'

const auth = useAuthStore()
const canManage = computed(() => auth.can('catalog.manage'))

const search = ref('')
const q = refDebounced(search, 300)
const list = useCursorList<Category>(categoriesApi.list, () => ({ q: q.value }))

/** Every category, for parent names and the parent picker. */
const all = ref<Category[]>([])
const names = computed(() => new Map(all.value.map((c) => [c.id, c.name])))
async function loadAll(): Promise<void> {
  all.value = await listAll<Category>(api, '/categories')
}

onMounted(() => Promise.all([list.load(), loadAll()]).catch(notifyError))

// ---- Create / edit ----
const showForm = ref(false)
const editing = ref<Category | null>(null)
const form = reactive({
  name: '',
  color: '#2563eb' as string | null,
  parent_id: null as string | null,
  kitchen_station: '',
  send_to_kitchen: true,
})
const kitchen = computed(() => auth.hasFeature('dine_in'))
const saving = ref(false)
const errors = useFormErrors()

const parentOptions = computed(() =>
  all.value.filter((c) => c.id !== editing.value?.id).map((c) => ({ label: c.name, value: c.id })),
)

function open(category: Category | null): void {
  editing.value = category
  form.name = category?.name ?? ''
  form.color = category?.color ?? '#2563eb'
  form.parent_id = category?.parent_id ?? null
  form.kitchen_station = category?.kitchen_station ?? ''
  form.send_to_kitchen = category?.send_to_kitchen ?? true
  errors.clear()
  showForm.value = true
}

async function save(): Promise<void> {
  saving.value = true
  try {
    const body = {
      name: form.name.trim(),
      color: form.color,
      parent_id: form.parent_id,
      ...(kitchen.value
        ? {
            kitchen_station: form.kitchen_station.trim() || null,
            send_to_kitchen: form.send_to_kitchen,
          }
        : {}),
    }
    if (editing.value) {
      await categoriesApi.update(editing.value.id, body)
      notifySuccess('Category updated')
    } else {
      await categoriesApi.create(body)
      notifySuccess('Category added')
    }
    showForm.value = false
    await Promise.all([list.reload(), loadAll()])
  } catch (e) {
    errors.handle(e)
  } finally {
    saving.value = false
  }
}

async function remove(category: Category): Promise<void> {
  const ok = await confirmAction({
    title: `Delete "${category.name}"?`,
    content: 'Its items become uncategorised and its subcategories move to the top level.',
  })
  if (!ok) return

  try {
    await categoriesApi.remove(category.id)
    notifySuccess('Category deleted')
    await Promise.all([list.reload(), loadAll()])
  } catch (e) {
    notifyError(e)
  }
}

const columns = computed<DataTableColumns<Category>>(() => [
  {
    title: 'Name',
    key: 'name',
    render: (row) =>
      h('span', { class: 'category-name' }, [
        h('span', { class: 'category-dot', style: { background: row.color ?? '#9ca3af' } }),
        row.name,
      ]),
  },
  {
    title: 'Parent',
    key: 'parent_id',
    render: (row) => (row.parent_id ? (names.value.get(row.parent_id) ?? '—') : '—'),
  },
  ...(canManage.value
    ? [
        {
          title: '',
          key: 'actions',
          align: 'right' as const,
          render: (row: Category) =>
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
</script>

<template>
  <PageHeader title="Categories" subtitle="Group items for the POS and reports.">
    <template #actions>
      <NButton v-if="canManage" type="primary" @click="open(null)">Add category</NButton>
    </template>
  </PageHeader>

  <NCard>
    <div class="toolbar">
      <NInput
        v-model:value="search"
        clearable
        placeholder="Search categories"
        class="toolbar__search"
      />
    </div>
    <NDataTable
      :columns="columns"
      :data="list.rows.value"
      :loading="list.loading.value"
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

  <NModal
    v-model:show="showForm"
    preset="card"
    :title="editing ? 'Edit category' : 'Add category'"
    style="max-width: 480px"
  >
    <FormErrors :messages="errors.unmatched(['name', 'color', 'parent_id'])" />
    <NForm @submit.prevent="save">
      <NFormItem
        label="Name"
        :feedback="errors.feedback('name')"
        :validation-status="errors.status('name')"
      >
        <NInput v-model:value="form.name" />
      </NFormItem>
      <NFormItem
        label="Colour"
        :feedback="errors.feedback('color')"
        :validation-status="errors.status('color')"
      >
        <NColorPicker v-model:value="form.color" :modes="['hex']" :show-alpha="false" />
      </NFormItem>
      <NFormItem
        label="Parent category"
        :feedback="errors.feedback('parent_id')"
        :validation-status="errors.status('parent_id')"
      >
        <NSelect
          v-model:value="form.parent_id"
          :options="parentOptions"
          clearable
          filterable
          placeholder="None (top level)"
        />
      </NFormItem>
      <template v-if="kitchen">
        <NFormItem label="Send its items to the kitchen">
          <NSwitch v-model:value="form.send_to_kitchen" />
        </NFormItem>
        <NFormItem
          v-if="form.send_to_kitchen"
          label="Kitchen station"
          feedback="Which station's printer or screen gets these items, e.g. Bar for drinks."
        >
          <NInput v-model:value="form.kitchen_station" placeholder="Kitchen" />
        </NFormItem>
      </template>
      <NSpace justify="end">
        <NButton @click="showForm = false">Cancel</NButton>
        <NButton type="primary" attr-type="submit" :loading="saving" :disabled="!form.name.trim()"
          >Save</NButton
        >
      </NSpace>
    </NForm>
  </NModal>
</template>

<style scoped>
:deep(.category-name) {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}
:deep(.category-dot) {
  width: 12px;
  height: 12px;
  border-radius: 50%;
}
</style>
