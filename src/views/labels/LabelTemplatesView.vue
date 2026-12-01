<script setup lang="ts">
import { computed, h, onMounted, reactive, ref } from 'vue'
import {
  NButton,
  NCard,
  NCheckbox,
  NDataTable,
  NForm,
  NFormItem,
  NGi,
  NGrid,
  NInput,
  NInputNumber,
  NModal,
  NSelect,
  NSpace,
  NSwitch,
  NTag,
  type DataTableColumns,
} from 'naive-ui'
import { api, listAll } from '@/api'
import { labelTemplatesApi } from '@/api/endpoints'
import type { LabelElement, LabelElementType, LabelTemplate } from '@/api/types'
import FormErrors from '@/components/FormErrors.vue'
import LabelPreview from '@/components/LabelPreview.vue'
import PageHeader from '@/components/PageHeader.vue'
import { useFormErrors } from '@/composables/useFormErrors'
import { useAuthStore } from '@/stores/auth'
import { confirmAction, notifyError, notifySuccess } from '@/ui/feedback'

const TYPES: { label: string; value: LabelElementType }[] = [
  { label: 'Item name', value: 'item_name' },
  { label: 'Variant name', value: 'variant_name' },
  { label: 'Price', value: 'price' },
  { label: 'Barcode', value: 'barcode' },
  { label: 'SKU', value: 'sku' },
  { label: 'Store name', value: 'store_name' },
  { label: 'Fixed text', value: 'text' },
]
const typeLabel = (t: LabelElementType) => TYPES.find((x) => x.value === t)?.label ?? t

const auth = useAuthStore()
const canManage = computed(() => auth.can('labels.manage'))

const templates = ref<LabelTemplate[]>([])
const loading = ref(true)

async function load(): Promise<void> {
  loading.value = true
  try {
    templates.value = await listAll<LabelTemplate>(api, '/label-templates')
  } catch (e) {
    notifyError(e)
  } finally {
    loading.value = false
  }
}
onMounted(load)

// ---- Editor ----
const showForm = ref(false)
const editing = ref<LabelTemplate | null>(null)
const form = reactive({
  name: '',
  width_mm: 50,
  height_mm: 30,
  is_default: false,
  elements: [] as LabelElement[],
})
const saving = ref(false)
const errors = useFormErrors()

const STARTER: LabelElement[] = [
  { type: 'item_name', x_mm: 2, y_mm: 2, font_size: 9, bold: true, align: 'L' },
  { type: 'price', x_mm: 2, y_mm: 7, font_size: 11, bold: true, align: 'L' },
  { type: 'barcode', x_mm: 2, y_mm: 13, width_mm: 46, height_mm: 14, show_text: true },
]

function open(template: LabelTemplate | null): void {
  editing.value = template
  form.name = template?.name ?? ''
  form.width_mm = Number(template?.width_mm ?? 50)
  form.height_mm = Number(template?.height_mm ?? 30)
  form.is_default = template?.is_default ?? templates.value.length === 0
  form.elements = structuredClone(template?.elements ?? STARTER)
  errors.clear()
  showForm.value = true
}

function addElement(): void {
  form.elements.push({
    type: 'text',
    x_mm: 2,
    y_mm: Math.min(form.height_mm - 4, 2),
    font_size: 8,
    align: 'L',
    text: '',
  })
}

function onTypeChange(el: LabelElement): void {
  if (el.type === 'barcode') {
    el.width_mm ??= Math.max(10, form.width_mm - el.x_mm - 2)
    el.height_mm ??= 10
    el.show_text ??= true
  }
}

async function save(): Promise<void> {
  saving.value = true
  // Number inputs don't round while typing: send at most 2 decimals.
  const mm = (v: number) => Math.round(v * 100) / 100
  const body = {
    name: form.name.trim(),
    width_mm: mm(form.width_mm),
    height_mm: mm(form.height_mm),
    is_default: form.is_default,
    elements: form.elements.map((el) => ({
      ...el,
      x_mm: mm(el.x_mm),
      y_mm: mm(el.y_mm),
      width_mm: el.width_mm == null ? el.width_mm : mm(el.width_mm),
      height_mm: el.height_mm == null ? el.height_mm : mm(el.height_mm),
    })),
  }
  try {
    if (editing.value) {
      await labelTemplatesApi.update(editing.value.id, body)
    } else {
      await labelTemplatesApi.create(body)
    }
    showForm.value = false
    notifySuccess('Template saved')
    await load()
  } catch (e) {
    errors.handle(e)
  } finally {
    saving.value = false
  }
}

async function remove(template: LabelTemplate): Promise<void> {
  const ok = await confirmAction({
    title: `Delete "${template.name}"?`,
    content: 'This template can no longer be used to print labels.',
  })
  if (!ok) return
  try {
    await labelTemplatesApi.remove(template.id)
    notifySuccess('Template deleted')
    await load()
  } catch (e) {
    notifyError(e)
  }
}

/** "elements.2.x_mm" errors shown under the element row. */
function elementError(i: number): string | undefined {
  return (
    Object.entries(errors.errors.value)
      .filter(([field]) => field === `elements.${i}` || field.startsWith(`elements.${i}.`))
      .flatMap(([, messages]) => messages)
      .join(' ') || undefined
  )
}

const columns = computed<DataTableColumns<LabelTemplate>>(() => [
  {
    title: 'Template',
    key: 'name',
    render: (row) =>
      h(NSpace, { size: 8, align: 'center' }, () => [
        h('span', { style: 'font-weight: 600' }, row.name),
        row.is_default
          ? h(NTag, { size: 'small', bordered: false, type: 'info' }, () => 'Default')
          : null,
      ]),
  },
  {
    title: 'Size',
    key: 'size',
    render: (row) => `${Number(row.width_mm)} × ${Number(row.height_mm)} mm`,
  },
  {
    title: 'Shows',
    key: 'elements',
    render: (row) => row.elements.map((e) => typeLabel(e.type)).join(', '),
  },
  ...(canManage.value
    ? [
        {
          title: '',
          key: 'actions',
          align: 'right' as const,
          render: (row: LabelTemplate) =>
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
  <PageHeader
    title="Label templates"
    subtitle="Layouts for shelf and price labels. The PDF page matches the label size exactly."
  >
    <template #actions
      ><NButton v-if="canManage" type="primary" @click="open(null)">Add template</NButton></template
    >
  </PageHeader>

  <NCard
    ><NDataTable :columns="columns" :data="templates" :loading="loading" :bordered="false"
  /></NCard>

  <NModal
    v-model:show="showForm"
    preset="card"
    :title="editing ? `Edit ${editing.name}` : 'Add label template'"
    style="max-width: 1000px"
  >
    <FormErrors
      :messages="
        errors.unmatched([
          'name',
          'width_mm',
          'height_mm',
          ...form.elements.flatMap((_, i) =>
            Object.keys(errors.errors.value).filter(
              (f) => f === `elements.${i}` || f.startsWith(`elements.${i}.`),
            ),
          ),
        ])
      "
    />
    <NGrid cols="1 l:5" responsive="screen" :x-gap="24" :y-gap="16">
      <NGi span="1 l:3">
        <NForm @submit.prevent="save">
          <NGrid cols="3" :x-gap="12">
            <NGi span="3"
              ><NFormItem
                label="Name"
                :feedback="errors.feedback('name')"
                :validation-status="errors.status('name')"
                ><NInput
                  v-model:value="form.name"
                  placeholder="e.g. Shelf label 50×30" /></NFormItem
            ></NGi>
            <NGi>
              <NFormItem
                label="Width"
                :feedback="errors.feedback('width_mm')"
                :validation-status="errors.status('width_mm')"
              >
                <NInputNumber v-model:value="form.width_mm" :min="10" :max="200"
                  ><template #suffix>mm</template></NInputNumber
                >
              </NFormItem>
            </NGi>
            <NGi>
              <NFormItem
                label="Height"
                :feedback="errors.feedback('height_mm')"
                :validation-status="errors.status('height_mm')"
              >
                <NInputNumber v-model:value="form.height_mm" :min="10" :max="300"
                  ><template #suffix>mm</template></NInputNumber
                >
              </NFormItem>
            </NGi>
            <NGi
              ><NFormItem label="Default"><NSwitch v-model:value="form.is_default" /></NFormItem
            ></NGi>
          </NGrid>

          <div class="elements-head muted">
            <span>Element</span><span>X mm</span><span>Y mm</span><span>Size / text</span><span />
          </div>
          <div v-for="(el, i) in form.elements" :key="i" class="element">
            <div class="element__row">
              <NSelect
                v-model:value="el.type"
                :options="TYPES"
                size="small"
                @update:value="onTypeChange(el)"
              />
              <NInputNumber v-model:value="el.x_mm" :min="0" size="small" :show-button="false" />
              <NInputNumber v-model:value="el.y_mm" :min="0" size="small" :show-button="false" />
              <div class="element__extra">
                <template v-if="el.type === 'barcode'">
                  <NInputNumber
                    v-model:value="el.width_mm"
                    :min="5"
                    size="small"
                    :show-button="false"
                    placeholder="W"
                  />
                  <NInputNumber
                    v-model:value="el.height_mm"
                    :min="3"
                    size="small"
                    :show-button="false"
                    placeholder="H"
                  />
                  <NCheckbox v-model:checked="el.show_text" size="small">Digits</NCheckbox>
                </template>
                <template v-else>
                  <NInput
                    v-if="el.type === 'text'"
                    v-model:value="el.text"
                    size="small"
                    placeholder="Text"
                  />
                  <NInputNumber
                    v-model:value="el.font_size"
                    :min="4"
                    :max="72"
                    size="small"
                    :show-button="false"
                    placeholder="pt"
                    style="width: 64px"
                  />
                  <NCheckbox v-model:checked="el.bold" size="small">Bold</NCheckbox>
                  <NSelect
                    v-model:value="el.align"
                    size="small"
                    style="width: 70px"
                    :options="[
                      { label: 'Left', value: 'L' },
                      { label: 'Center', value: 'C' },
                      { label: 'Right', value: 'R' },
                    ]"
                  />
                </template>
              </div>
              <NButton
                quaternary
                size="small"
                aria-label="Remove element"
                @click="form.elements.splice(i, 1)"
                >✕</NButton
              >
            </div>
            <div v-if="elementError(i)" class="element__error">{{ elementError(i) }}</div>
          </div>
          <NButton dashed size="small" :disabled="form.elements.length >= 30" @click="addElement"
            >+ Add element</NButton
          >

          <NSpace justify="end" style="margin-top: 16px">
            <NButton @click="showForm = false">Cancel</NButton>
            <NButton
              type="primary"
              attr-type="submit"
              :loading="saving"
              :disabled="!form.name.trim() || !form.elements.length"
              >Save</NButton
            >
          </NSpace>
        </NForm>
      </NGi>
      <NGi span="1 l:2">
        <div class="muted" style="margin-bottom: 8px">
          Preview ({{ form.width_mm }} × {{ form.height_mm }} mm, sample data)
        </div>
        <LabelPreview :width="form.width_mm" :height="form.height_mm" :elements="form.elements" />
      </NGi>
    </NGrid>
  </NModal>
</template>

<style scoped>
.elements-head,
.element__row {
  display: grid;
  grid-template-columns: 130px 70px 70px 1fr 32px;
  gap: 8px;
  align-items: center;
}
.elements-head {
  margin-bottom: 6px;
  font-size: 12px;
}
.element {
  margin-bottom: 8px;
}
.element__extra {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}
.element__error {
  margin-top: 2px;
  color: #d03050;
  font-size: 12px;
}
</style>
