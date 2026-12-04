<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { NAlert, NButton, NCard, NForm, NFormItem, NInputNumber, NSelect, NSpace } from 'naive-ui'
import { api, listAll } from '@/api'
import { labelsApi } from '@/api/endpoints'
import type { LabelTemplate } from '@/api/types'
import LabelPreview from '@/components/LabelPreview.vue'
import PageHeader from '@/components/PageHeader.vue'
import StoreSelect from '@/components/StoreSelect.vue'
import VariantPicker from '@/components/VariantPicker.vue'
import { saveBlob } from '@/lib/download'
import { errorMessage, notifyError } from '@/ui/feedback'

const router = useRouter()
const templates = ref<LabelTemplate[]>([])
const loaded = ref(false)

interface Line {
  key: number
  variantId: string | null
  copies: number
}
let nextKey = 1
const newLine = (): Line => ({ key: nextKey++, variantId: null, copies: 1 })

const form = reactive({
  templateId: null as string | null,
  storeId: null as string | null,
  lines: [newLine()] as Line[],
})
const printing = ref(false)
const error = ref<string | null>(null)

onMounted(async () => {
  try {
    templates.value = await listAll<LabelTemplate>(api, '/label-templates')
    form.templateId =
      templates.value.find((t) => t.is_default)?.id ?? templates.value[0]?.id ?? null
  } catch (e) {
    notifyError(e)
  } finally {
    loaded.value = true
  }
})

const template = computed(() => templates.value.find((t) => t.id === form.templateId) ?? null)
const templateOptions = computed(() =>
  templates.value.map((t) => ({
    label: `${t.name} (${Number(t.width_mm)} × ${Number(t.height_mm)} mm)`,
    value: t.id,
  })),
)
const total = computed(() => form.lines.reduce((n, l) => n + (l.variantId ? l.copies : 0), 0))

async function print(): Promise<void> {
  printing.value = true
  error.value = null
  try {
    const pdf = await labelsApi.render({
      template_id: form.templateId,
      store_id: form.storeId,
      items: form.lines
        .filter((l) => l.variantId)
        .map((l) => ({ variant_id: l.variantId!, copies: l.copies })),
    })
    // Open in a new tab to print; fall back to downloading if pop-ups are blocked.
    const url = URL.createObjectURL(pdf)
    if (!window.open(url, '_blank')) {
      saveBlob(pdf, 'labels.pdf')
    }
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
  } catch (e) {
    error.value = errorMessage(e)
  } finally {
    printing.value = false
  }
}
</script>

<template>
  <PageHeader
    title="Print labels"
    subtitle="Make a PDF of price labels to print on a label printer at 100% scale. Tills with a TSPL or ZPL label printer print labels directly (Menu → Print labels)."
  />

  <NAlert v-if="loaded && !templates.length" type="info" style="margin-bottom: 16px">
    You need a label template first.
    <NButton text type="primary" @click="router.push({ name: 'label-templates' })"
      >Create one</NButton
    >
  </NAlert>

  <NCard v-else>
    <NAlert v-if="error" type="error" style="margin-bottom: 16px">{{ error }}</NAlert>
    <NForm @submit.prevent="print">
      <NSpace :size="16" :wrap="true" align="start">
        <NFormItem label="Template" style="min-width: 280px"
          ><NSelect v-model:value="form.templateId" :options="templateOptions"
        /></NFormItem>
        <NFormItem label="Store name on labels (optional)" style="min-width: 240px"
          ><StoreSelect v-model="form.storeId" clearable placeholder="None"
        /></NFormItem>
      </NSpace>

      <div v-if="template" style="max-width: 220px; margin-bottom: 16px">
        <LabelPreview
          :width="Number(template.width_mm)"
          :height="Number(template.height_mm)"
          :elements="template.elements"
        />
      </div>

      <div v-for="(line, i) in form.lines" :key="line.key" class="line">
        <div class="line__item"><VariantPicker v-model="line.variantId" /></div>
        <NInputNumber v-model:value="line.copies" :min="1" :max="500" style="width: 130px"
          ><template #suffix>copies</template></NInputNumber
        >
        <NButton quaternary :disabled="form.lines.length === 1" @click="form.lines.splice(i, 1)"
          >Remove</NButton
        >
      </div>
      <NButton dashed size="small" @click="form.lines.push(newLine())">+ Add another item</NButton>

      <NSpace justify="end" align="center" style="margin-top: 16px">
        <span class="muted">{{ total }} label(s)</span>
        <NButton
          type="primary"
          attr-type="submit"
          :loading="printing"
          :disabled="!form.templateId || total === 0 || total > 2000"
          >Create PDF</NButton
        >
      </NSpace>
    </NForm>
  </NCard>
</template>

<style scoped>
.line {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  margin-bottom: 12px;
}
.line__item {
  flex: 1 1 320px;
  min-width: 240px;
}
</style>
