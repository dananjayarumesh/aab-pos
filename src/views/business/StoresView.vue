<script setup lang="ts">
import { computed, h, onMounted, reactive, ref } from 'vue'
import {
  NButton,
  NCard,
  NDataTable,
  NForm,
  NFormItem,
  NGi,
  NGrid,
  NInput,
  NModal,
  NSelect,
  NSpace,
  NSwitch,
  type DataTableColumns,
} from 'naive-ui'
import { storesApi, tenantApi } from '@/api/endpoints'
import type { Store, Tenant } from '@/api/types'
import FormErrors from '@/components/FormErrors.vue'
import PageHeader from '@/components/PageHeader.vue'
import { useFormErrors } from '@/composables/useFormErrors'
import { useAuthStore } from '@/stores/auth'
import { confirmAction, notifyError, notifySuccess } from '@/ui/feedback'

const auth = useAuthStore()
const canManage = computed(() => auth.can('stores.manage'))
const tenant = ref<Tenant | null>(null)
const loading = ref(false)

async function refresh(): Promise<void> {
  loading.value = true
  try {
    // /me lists the stores this user can access; /tenant gives plan limits and usage.
    const [, t] = await Promise.all([auth.fetchMe(), tenantApi.get()])
    tenant.value = t
  } catch (e) {
    notifyError(e)
  } finally {
    loading.value = false
  }
}
onMounted(refresh)

const atLimit = computed(
  () => !!tenant.value?.usage && tenant.value.usage.stores >= tenant.value.max_stores,
)
const cutoffOptions = Array.from({ length: 24 }, (_, h) => ({
  label: h === 0 ? 'Midnight (00:00)' : `${String(h).padStart(2, '0')}:00`,
  value: h,
}))

const showForm = ref(false)
const editing = ref<Store | null>(null)
const form = reactive({
  name: '',
  address: '',
  phone: '',
  receipt_header: '',
  receipt_footer: '',
  day_cutoff_hour: 0,
  allow_negative_stock: true,
})
const saving = ref(false)
const errors = useFormErrors()

function open(store: Store | null): void {
  editing.value = store
  form.name = store?.name ?? ''
  form.address = store?.address ?? ''
  form.phone = store?.phone ?? ''
  form.receipt_header = store?.receipt_header ?? ''
  form.receipt_footer = store?.receipt_footer ?? ''
  form.day_cutoff_hour = store?.day_cutoff_hour ?? 0
  form.allow_negative_stock =
    store?.allow_negative_stock ?? tenant.value?.settings.default_allow_negative_stock ?? true
  errors.clear()
  showForm.value = true
}

async function save(): Promise<void> {
  saving.value = true
  const body = {
    name: form.name.trim(),
    address: form.address.trim() || null,
    phone: form.phone.trim() || null,
    receipt_header: form.receipt_header.trim() || null,
    receipt_footer: form.receipt_footer.trim() || null,
    day_cutoff_hour: form.day_cutoff_hour,
    allow_negative_stock: form.allow_negative_stock,
  }
  try {
    if (editing.value) {
      await storesApi.update(editing.value.id, body)
    } else {
      await storesApi.create(body)
    }
    showForm.value = false
    notifySuccess('Branch saved')
    await refresh()
  } catch (e) {
    errors.handle(e)
  } finally {
    saving.value = false
  }
}

async function remove(store: Store): Promise<void> {
  const ok = await confirmAction({
    title: `Delete ${store.name}?`,
    content: 'Only branches without devices, sales or stock history can be deleted.',
  })
  if (!ok) return
  try {
    await storesApi.remove(store.id)
    notifySuccess('Branch deleted')
    await refresh()
  } catch (e) {
    notifyError(e)
  }
}

const columns = computed<DataTableColumns<Store>>(() => [
  {
    title: 'Branch',
    key: 'name',
    render: (row) =>
      h('div', [
        h('div', { style: 'font-weight: 600' }, row.name),
        h('div', { class: 'muted', style: 'font-size: 12px' }, row.address ?? ''),
      ]),
  },
  { title: 'Phone', key: 'phone', render: (row) => row.phone ?? '—' },
  {
    title: 'Day ends at',
    key: 'day_cutoff_hour',
    render: (row) => cutoffOptions[row.day_cutoff_hour]?.label ?? '—',
  },
  {
    title: 'Negative stock',
    key: 'allow_negative_stock',
    render: (row) => (row.allow_negative_stock ? 'Allowed (with warning)' : 'Blocked'),
  },
  ...(canManage.value
    ? [
        {
          title: '',
          key: 'actions',
          align: 'right' as const,
          render: (row: Store) =>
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
    title="Branches"
    :subtitle="
      tenant?.usage
        ? `${tenant.usage.stores} of ${tenant.max_stores} branches on your plan`
        : undefined
    "
  >
    <template #actions>
      <NButton v-if="canManage" type="primary" :disabled="atLimit" @click="open(null)"
        >Add branch</NButton
      >
    </template>
  </PageHeader>

  <NCard>
    <p v-if="atLimit && canManage" class="muted" style="margin-top: 0">
      You've reached your plan's branch limit. Contact support to add more.
    </p>
    <NDataTable
      :columns="columns"
      :data="auth.stores"
      :loading="loading"
      :bordered="false"
      :scroll-x="720"
    />
  </NCard>

  <NModal
    v-model:show="showForm"
    preset="card"
    :title="editing ? `Edit ${editing.name}` : 'Add branch'"
    style="max-width: 620px"
  >
    <FormErrors
      :messages="
        errors.unmatched([
          'name',
          'address',
          'phone',
          'receipt_header',
          'receipt_footer',
          'day_cutoff_hour',
        ])
      "
    />
    <NForm @submit.prevent="save">
      <NGrid cols="1 m:2" responsive="screen" :x-gap="16">
        <NGi
          ><NFormItem
            label="Name"
            :feedback="errors.feedback('name')"
            :validation-status="errors.status('name')"
            ><NInput v-model:value="form.name" /></NFormItem
        ></NGi>
        <NGi
          ><NFormItem
            label="Phone"
            :feedback="errors.feedback('phone')"
            :validation-status="errors.status('phone')"
            ><NInput v-model:value="form.phone" /></NFormItem
        ></NGi>
        <NGi span="1 m:2">
          <NFormItem
            label="Address"
            :feedback="errors.feedback('address')"
            :validation-status="errors.status('address')"
          >
            <NInput
              v-model:value="form.address"
              type="textarea"
              :autosize="{ minRows: 2, maxRows: 4 }"
            />
          </NFormItem>
        </NGi>
        <NGi
          ><NFormItem label="Receipt header" :feedback="errors.feedback('receipt_header')"
            ><NInput
              v-model:value="form.receipt_header"
              type="textarea"
              :autosize="{ minRows: 2, maxRows: 4 }" /></NFormItem
        ></NGi>
        <NGi>
          <NFormItem
            label="Receipt footer"
            :feedback="
              errors.feedback('receipt_footer') ?? 'Leave blank to use the business-wide footer.'
            "
          >
            <NInput
              v-model:value="form.receipt_footer"
              type="textarea"
              :autosize="{ minRows: 2, maxRows: 4 }"
            />
          </NFormItem>
        </NGi>
        <NGi>
          <NFormItem
            label="Business day ends at"
            :feedback="
              errors.feedback('day_cutoff_hour') ??
              'Late-night sales count towards the previous day in reports.'
            "
          >
            <NSelect v-model:value="form.day_cutoff_hour" :options="cutoffOptions" />
          </NFormItem>
        </NGi>
        <NGi>
          <NFormItem
            label="Allow selling below zero stock"
            feedback="If off, the till refuses sales that would make stock negative."
          >
            <NSwitch v-model:value="form.allow_negative_stock" />
          </NFormItem>
        </NGi>
      </NGrid>
      <NSpace justify="end">
        <NButton @click="showForm = false">Cancel</NButton>
        <NButton type="primary" attr-type="submit" :loading="saving" :disabled="!form.name.trim()"
          >Save</NButton
        >
      </NSpace>
    </NForm>
  </NModal>
</template>
