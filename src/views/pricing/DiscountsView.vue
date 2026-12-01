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
  NRadioButton,
  NRadioGroup,
  NSpace,
  NSwitch,
  NTag,
  type DataTableColumns,
} from 'naive-ui'
import { api, listAll } from '@/api'
import { discountsApi } from '@/api/endpoints'
import type { Discount, DiscountType } from '@/api/types'
import FormErrors from '@/components/FormErrors.vue'
import MoneyInput from '@/components/MoneyInput.vue'
import PageHeader from '@/components/PageHeader.vue'
import { useFormErrors } from '@/composables/useFormErrors'
import { formatMoney, formatRate, percentToBps } from '@/lib/money'
import { useAuthStore } from '@/stores/auth'
import { confirmAction, notifyError, notifySuccess } from '@/ui/feedback'

const auth = useAuthStore()
const canManage = computed(() => auth.can('pricing.manage'))

const discounts = ref<Discount[]>([])
const loading = ref(true)

async function load(): Promise<void> {
  loading.value = true
  try {
    discounts.value = await listAll<Discount>(api, '/discounts')
  } catch (e) {
    notifyError(e)
  } finally {
    loading.value = false
  }
}
onMounted(load)

const showForm = ref(false)
const editing = ref<Discount | null>(null)
const form = reactive({
  name: '',
  type: 'percent' as DiscountType,
  percent: null as number | null,
  amount_cents: null as number | null,
  requires_manager: false,
  is_active: true,
})
const saving = ref(false)
const errors = useFormErrors()

function open(discount: Discount | null): void {
  editing.value = discount
  form.name = discount?.name ?? ''
  form.type = discount?.type ?? 'percent'
  form.percent = discount?.type === 'percent' ? discount.value / 100 : null
  form.amount_cents = discount?.type === 'fixed' ? discount.value : null
  form.requires_manager = discount?.requires_manager ?? false
  form.is_active = discount?.is_active ?? true
  errors.clear()
  showForm.value = true
}

const value = computed(() =>
  form.type === 'percent' ? percentToBps(form.percent) : form.amount_cents,
)

async function save(): Promise<void> {
  saving.value = true
  const body = {
    name: form.name.trim(),
    type: form.type,
    value: value.value ?? 0,
    requires_manager: form.requires_manager,
    is_active: form.is_active,
  }
  try {
    if (editing.value) {
      await discountsApi.update(editing.value.id, body)
    } else {
      await discountsApi.create(body)
    }
    showForm.value = false
    notifySuccess('Discount saved')
    await load()
  } catch (e) {
    errors.handle(e)
  } finally {
    saving.value = false
  }
}

async function remove(discount: Discount): Promise<void> {
  const ok = await confirmAction({
    title: `Delete "${discount.name}"?`,
    content: 'Tills can no longer apply it. Past sales are unaffected.',
  })
  if (!ok) return
  try {
    await discountsApi.remove(discount.id)
    notifySuccess('Discount deleted')
    await load()
  } catch (e) {
    notifyError(e)
  }
}

const columns = computed<DataTableColumns<Discount>>(() => [
  { title: 'Name', key: 'name' },
  {
    title: 'Discount',
    key: 'value',
    render: (row) =>
      row.type === 'percent' ? `${formatRate(row.value)} off` : `${formatMoney(row.value)} off`,
  },
  {
    title: 'Manager approval',
    key: 'requires_manager',
    render: (row) => (row.requires_manager ? 'Required' : 'Not needed'),
  },
  {
    title: 'Status',
    key: 'is_active',
    render: (row) =>
      h(
        NTag,
        { size: 'small', bordered: false, type: row.is_active ? 'success' : 'default' },
        () => (row.is_active ? 'Active' : 'Inactive'),
      ),
  },
  ...(canManage.value
    ? [
        {
          title: '',
          key: 'actions',
          align: 'right' as const,
          render: (row: Discount) =>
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
    title="Discounts"
    subtitle="Predefined discounts cashiers can apply to a line or the whole sale."
  >
    <template #actions
      ><NButton v-if="canManage" type="primary" @click="open(null)">Add discount</NButton></template
    >
  </PageHeader>

  <NCard
    ><NDataTable :columns="columns" :data="discounts" :loading="loading" :bordered="false"
  /></NCard>

  <NModal
    v-model:show="showForm"
    preset="card"
    :title="editing ? 'Edit discount' : 'Add discount'"
    style="max-width: 460px"
  >
    <FormErrors :messages="errors.unmatched(['name', 'type', 'value'])" />
    <NForm @submit.prevent="save">
      <NFormItem
        label="Name"
        :feedback="errors.feedback('name')"
        :validation-status="errors.status('name')"
      >
        <NInput v-model:value="form.name" placeholder="e.g. Staff discount" />
      </NFormItem>
      <NFormItem label="Type">
        <NRadioGroup v-model:value="form.type">
          <NRadioButton value="percent">Percentage</NRadioButton>
          <NRadioButton value="fixed">Fixed amount</NRadioButton>
        </NRadioGroup>
      </NFormItem>
      <NFormItem
        :label="form.type === 'percent' ? 'Percentage off' : 'Amount off'"
        :feedback="errors.feedback('value')"
        :validation-status="errors.status('value')"
      >
        <NInputNumber
          v-if="form.type === 'percent'"
          v-model:value="form.percent"
          :min="0.01"
          :max="100"
          :precision="2"
          :show-button="false"
          style="width: 100%"
        >
          <template #suffix>%</template>
        </NInputNumber>
        <MoneyInput v-else v-model="form.amount_cents" />
      </NFormItem>
      <NFormItem label="Needs manager approval at the till"
        ><NSwitch v-model:value="form.requires_manager"
      /></NFormItem>
      <NFormItem label="Active"><NSwitch v-model:value="form.is_active" /></NFormItem>
      <NSpace justify="end">
        <NButton @click="showForm = false">Cancel</NButton>
        <NButton
          type="primary"
          attr-type="submit"
          :loading="saving"
          :disabled="!form.name.trim() || !value"
          >Save</NButton
        >
      </NSpace>
    </NForm>
  </NModal>
</template>
