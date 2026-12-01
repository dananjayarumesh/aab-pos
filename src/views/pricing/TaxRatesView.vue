<script setup lang="ts">
import { computed, h, onMounted, reactive, ref } from 'vue'
import {
  NButton,
  NCard,
  NDataTable,
  NForm,
  NFormItem,
  NInput,
  NInputNumber,
  NModal,
  NSpace,
  NSwitch,
  NTag,
  type DataTableColumns,
} from 'naive-ui'
import { api, listAll } from '@/api'
import { taxRatesApi } from '@/api/endpoints'
import type { TaxRate } from '@/api/types'
import FormErrors from '@/components/FormErrors.vue'
import PageHeader from '@/components/PageHeader.vue'
import { useFormErrors } from '@/composables/useFormErrors'
import { formatRate, percentToBps } from '@/lib/money'
import { useAuthStore } from '@/stores/auth'
import { confirmAction, notifyError, notifySuccess } from '@/ui/feedback'

const auth = useAuthStore()
const canManage = computed(() => auth.can('pricing.manage'))

const rates = ref<TaxRate[]>([])
const loading = ref(true)

async function load(): Promise<void> {
  loading.value = true
  try {
    rates.value = await listAll<TaxRate>(api, '/tax-rates')
  } catch (e) {
    notifyError(e)
  } finally {
    loading.value = false
  }
}
onMounted(load)

const showForm = ref(false)
const editing = ref<TaxRate | null>(null)
const form = reactive({
  name: '',
  percent: null as number | null,
  is_inclusive: true,
  is_default: false,
})
const saving = ref(false)
const errors = useFormErrors()

function open(rate: TaxRate | null): void {
  editing.value = rate
  form.name = rate?.name ?? ''
  form.percent = rate ? rate.rate_bps / 100 : null
  form.is_inclusive = rate?.is_inclusive ?? true
  form.is_default = rate?.is_default ?? false
  errors.clear()
  showForm.value = true
}

async function save(): Promise<void> {
  saving.value = true
  const body = {
    name: form.name.trim(),
    rate_bps: percentToBps(form.percent) ?? 0,
    is_inclusive: form.is_inclusive,
    is_default: form.is_default,
  }
  try {
    if (editing.value) {
      await taxRatesApi.update(editing.value.id, body)
    } else {
      await taxRatesApi.create(body)
    }
    showForm.value = false
    notifySuccess('Tax rate saved')
    await load()
  } catch (e) {
    errors.handle(e)
  } finally {
    saving.value = false
  }
}

async function remove(rate: TaxRate): Promise<void> {
  const ok = await confirmAction({
    title: `Delete "${rate.name}"?`,
    content: 'Items lose this rate. Past sales keep the tax they were charged.',
  })
  if (!ok) return
  try {
    await taxRatesApi.remove(rate.id)
    notifySuccess('Tax rate deleted')
    await load()
  } catch (e) {
    notifyError(e)
  }
}

const columns = computed<DataTableColumns<TaxRate>>(() => [
  {
    title: 'Name',
    key: 'name',
    render: (row) =>
      h(NSpace, { size: 8, align: 'center' }, () => [
        row.name,
        row.is_default
          ? h(NTag, { size: 'small', type: 'info', bordered: false }, () => 'Default')
          : null,
      ]),
  },
  { title: 'Rate', key: 'rate_bps', render: (row) => formatRate(row.rate_bps) },
  {
    title: 'Applied',
    key: 'is_inclusive',
    render: (row) => (row.is_inclusive ? 'Included in price' : 'Added on top'),
  },
  ...(canManage.value
    ? [
        {
          title: '',
          key: 'actions',
          align: 'right' as const,
          render: (row: TaxRate) =>
            h(NSpace, { justify: 'end' }, () => [
              h(NButton, { size: 'small', onClick: () => open(row) }, () => 'Edit'),
              h(
                NButton,
                {
                  size: 'small',
                  type: 'error',
                  ghost: true,
                  disabled: row.is_default,
                  onClick: () => remove(row),
                },
                () => 'Delete',
              ),
            ]),
        },
      ]
    : []),
])
</script>

<template>
  <PageHeader title="Tax rates" subtitle="New items get the default rate unless you choose others.">
    <template #actions
      ><NButton v-if="canManage" type="primary" @click="open(null)">Add tax rate</NButton></template
    >
  </PageHeader>

  <NCard
    ><NDataTable :columns="columns" :data="rates" :loading="loading" :bordered="false"
  /></NCard>

  <NModal
    v-model:show="showForm"
    preset="card"
    :title="editing ? 'Edit tax rate' : 'Add tax rate'"
    style="max-width: 460px"
  >
    <FormErrors :messages="errors.unmatched(['name', 'rate_bps', 'is_inclusive', 'is_default'])" />
    <NForm @submit.prevent="save">
      <NFormItem
        label="Name"
        :feedback="errors.feedback('name')"
        :validation-status="errors.status('name')"
      >
        <NInput v-model:value="form.name" placeholder="e.g. VAT" />
      </NFormItem>
      <NFormItem
        label="Rate"
        :feedback="errors.feedback('rate_bps')"
        :validation-status="errors.status('rate_bps')"
      >
        <NInputNumber
          v-model:value="form.percent"
          :min="0"
          :max="100"
          :precision="2"
          :show-button="false"
          style="width: 100%"
        >
          <template #suffix>%</template>
        </NInputNumber>
      </NFormItem>
      <NFormItem label="Included in the price">
        <NSwitch v-model:value="form.is_inclusive" />
      </NFormItem>
      <NFormItem
        label="Default for new items"
        :feedback="
          errors.feedback('is_default') ??
          (editing?.is_default
            ? 'To change the default, make another rate the default.'
            : undefined)
        "
      >
        <NSwitch v-model:value="form.is_default" :disabled="editing?.is_default" />
      </NFormItem>
      <NSpace justify="end">
        <NButton @click="showForm = false">Cancel</NButton>
        <NButton
          type="primary"
          attr-type="submit"
          :loading="saving"
          :disabled="!form.name.trim() || form.percent === null"
          >Save</NButton
        >
      </NSpace>
    </NForm>
  </NModal>
</template>
