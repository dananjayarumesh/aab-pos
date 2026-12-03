<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import {
  NButton,
  NCard,
  NEmpty,
  NForm,
  NFormItem,
  NInput,
  NInputNumber,
  NModal,
  NSkeleton,
  NSpace,
  NSwitch,
  NTag,
} from 'naive-ui'
import { tablesApi } from '@/api/endpoints'
import type { DiningTable } from '@/api/types'
import FormErrors from '@/components/FormErrors.vue'
import PageHeader from '@/components/PageHeader.vue'
import StoreSelect from '@/components/StoreSelect.vue'
import { useFormErrors } from '@/composables/useFormErrors'
import { useAuthStore } from '@/stores/auth'
import { confirmAction, notifyError, notifySuccess } from '@/ui/feedback'

/** Restaurant tables per store, grouped by area (shown the same way on the tills). */
const auth = useAuthStore()
const canEdit = computed(() => auth.can('stores.manage') || auth.can('catalog.manage'))
const storeId = ref<string | null>(auth.stores[0]?.id ?? null)
const tables = ref<DiningTable[]>([])
const loading = ref(true)

async function load(): Promise<void> {
  if (!storeId.value) return
  loading.value = true
  try {
    tables.value = await tablesApi.list(storeId.value)
  } catch (e) {
    notifyError(e)
  } finally {
    loading.value = false
  }
}
onMounted(load)
watch(storeId, load)

const areas = computed(() => {
  const map = new Map<string, DiningTable[]>()
  for (const t of tables.value) {
    const key = t.area || 'Tables'
    map.set(key, [...(map.get(key) ?? []), t])
  }
  return [...map.entries()]
})

const showForm = ref(false)
const editing = ref<DiningTable | null>(null)
const form = reactive({ name: '', area: '', seats: null as number | null, is_active: true })
/** Quick add: "1-10" creates tables 1 to 10. */
const range = ref('')
const saving = ref(false)
const errors = useFormErrors()

function open(table: DiningTable | null): void {
  editing.value = table
  form.name = table?.name ?? ''
  form.area = table?.area ?? ''
  form.seats = table?.seats ?? null
  form.is_active = table?.is_active ?? true
  range.value = ''
  errors.clear()
  showForm.value = true
}

const names = computed(() => {
  const m = /^\s*(\d+)\s*-\s*(\d+)\s*$/.exec(range.value)
  if (!editing.value && m && Number(m[2]) >= Number(m[1]) && Number(m[2]) - Number(m[1]) < 100) {
    return Array.from({ length: Number(m[2]) - Number(m[1]) + 1 }, (_, i) =>
      String(Number(m[1]) + i),
    )
  }
  return form.name.trim() ? [form.name.trim()] : []
})

async function save(): Promise<void> {
  if (!storeId.value) return
  saving.value = true
  errors.clear()
  const body = {
    area: form.area.trim() || null,
    seats: form.seats ? Math.round(form.seats) : null,
    is_active: form.is_active,
  }
  try {
    if (editing.value) {
      await tablesApi.update(editing.value.id, { name: form.name.trim(), ...body })
    } else {
      const start = tables.value.length
      for (const [i, name] of names.value.entries())
        await tablesApi.create({ ...body, name, position: start + i, store_id: storeId.value })
    }
    showForm.value = false
    notifySuccess('Saved')
    await load()
  } catch (e) {
    errors.handle(e)
    await load()
  } finally {
    saving.value = false
  }
}

async function remove(table: DiningTable): Promise<void> {
  if (
    !(await confirmAction({
      title: `Delete table ${table.name}?`,
      content: 'Tables with past orders can only be switched off.',
    }))
  )
    return
  try {
    await tablesApi.remove(table.id)
    notifySuccess('Deleted')
    await load()
  } catch (e) {
    notifyError(e)
  }
}
</script>

<template>
  <PageHeader title="Tables" subtitle="Dining tables by area. The tills show them as a floor plan.">
    <template #actions>
      <NSpace>
        <div style="width: 220px"><StoreSelect v-model="storeId" /></div>
        <NButton v-if="canEdit" type="primary" data-test="add-tables" @click="open(null)"
          >Add tables</NButton
        >
      </NSpace>
    </template>
  </PageHeader>

  <NSkeleton v-if="loading" text :repeat="3" />
  <NCard v-else-if="!tables.length">
    <NEmpty description="No tables yet. Add tables 1–10 in one go." style="padding: 48px 0" />
  </NCard>
  <NCard
    v-for="[area, list] in areas"
    v-else
    :key="area"
    :title="area"
    size="small"
    style="margin-bottom: 16px"
  >
    <div class="grid">
      <button
        v-for="t in list"
        :key="t.id"
        type="button"
        class="table"
        :class="{ 'table--off': !t.is_active }"
        data-test="table-tile"
        @click="canEdit && open(t)"
      >
        <strong>{{ t.name }}</strong>
        <span class="muted">{{ t.seats ? `${t.seats} seats` : '' }}</span>
        <NTag v-if="!t.is_active" size="small" :bordered="false">Off</NTag>
      </button>
    </div>
  </NCard>

  <NModal
    v-model:show="showForm"
    preset="card"
    :title="editing ? `Table ${editing.name}` : 'Add tables'"
    style="max-width: 460px"
  >
    <FormErrors :messages="errors.unmatched(['name', 'area', 'seats'])" />
    <NForm @submit.prevent="save">
      <NFormItem
        v-if="!editing"
        label="Numbers (quick add)"
        feedback="e.g. 1-10 adds tables 1 to 10"
      >
        <NInput v-model:value="range" placeholder="1-10" data-test="table-range" />
      </NFormItem>
      <NFormItem
        v-if="editing || !range"
        label="Name"
        :feedback="errors.feedback('name')"
        :validation-status="errors.status('name')"
        ><NInput v-model:value="form.name" placeholder="e.g. 5 or Patio 2"
      /></NFormItem>
      <NFormItem label="Area"
        ><NInput v-model:value="form.area" placeholder="e.g. Ground floor, Garden"
      /></NFormItem>
      <NFormItem :label="editing ? 'Seats' : 'Seats for each table'"
        ><NInputNumber v-model:value="form.seats" :min="1" :max="99" clearable
      /></NFormItem>
      <NFormItem v-if="editing" label="In use"
        ><NSwitch v-model:value="form.is_active"
      /></NFormItem>
      <NSpace justify="space-between">
        <NButton v-if="editing" type="error" ghost @click="((showForm = false), remove(editing))"
          >Delete</NButton
        >
        <span v-else />
        <NSpace>
          <NButton @click="showForm = false">Cancel</NButton>
          <NButton type="primary" attr-type="submit" :loading="saving" :disabled="!names.length">{{
            editing ? 'Save' : `Add ${names.length} table(s)`
          }}</NButton>
        </NSpace>
      </NSpace>
    </NForm>
  </NModal>
</template>

<style scoped>
.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(110px, 1fr));
  gap: 10px;
}
.table {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 14px 8px;
  border: 1px solid #d1d5db;
  border-radius: 8px;
  background: #fff;
  font: inherit;
  cursor: pointer;
}
.table:hover {
  border-color: #2563eb;
}
.table--off {
  opacity: 0.5;
}
</style>
