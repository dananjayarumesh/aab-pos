<script setup lang="ts">
import { h, onMounted, reactive, ref } from 'vue'
import { refDebounced } from '@vueuse/core'
import {
  NButton,
  NCard,
  NDataTable,
  NDatePicker,
  NForm,
  NFormItem,
  NInput,
  NInputNumber,
  NModal,
  NSelect,
  NSpace,
  NTag,
  type DataTableColumns,
} from 'naive-ui'
import { adminTenantsApi } from '@/api/endpoints'
import type { AdminTenant, TenantStatus } from '@/api/types'
import CursorPager from '@/components/CursorPager.vue'
import FormErrors from '@/components/FormErrors.vue'
import PageHeader from '@/components/PageHeader.vue'
import { useCursorList } from '@/composables/useCursorList'
import { useFormErrors } from '@/composables/useFormErrors'
import { formatDate, formatDateTime } from '@/lib/dates'
import { notifySuccess } from '@/ui/feedback'

const STATUS_OPTIONS = [
  { label: 'Trial', value: 'trial' },
  { label: 'Active', value: 'active' },
  { label: 'Expired', value: 'expired' },
  { label: 'Suspended', value: 'suspended' },
]

const STATUS_TYPE: Record<TenantStatus, 'info' | 'success' | 'warning' | 'error'> = {
  trial: 'info',
  active: 'success',
  expired: 'warning',
  suspended: 'error',
}

const search = ref('')
const q = refDebounced(search, 300)
const status = ref<TenantStatus | null>(null)
const list = useCursorList<AdminTenant>(adminTenantsApi.list, () => ({
  q: q.value,
  status: status.value,
}))
onMounted(() => list.load())

function statusTag(row: AdminTenant) {
  const tags = [
    h(NTag, { size: 'small', bordered: false, type: STATUS_TYPE[row.status] }, () => row.status),
  ]
  if (row.effective_status !== row.status) {
    tags.push(
      h(
        NTag,
        { size: 'small', bordered: false, type: STATUS_TYPE[row.effective_status] },
        () => `effectively ${row.effective_status}`,
      ),
    )
  }
  return h(NSpace, { size: 4 }, () => tags)
}

const columns: DataTableColumns<AdminTenant> = [
  {
    title: 'Business',
    key: 'name',
    render: (row) =>
      h('div', [
        h('div', { style: 'font-weight: 600' }, row.name),
        h('div', { class: 'muted', style: 'font-size: 12px' }, row.owner_email),
      ]),
  },
  { title: 'Status', key: 'status', render: statusTag },
  {
    title: 'Verified',
    key: 'email_verified_at',
    render: (row) => (row.email_verified_at ? 'Yes' : 'No'),
  },
  { title: 'Trial ends', key: 'trial_ends_at', render: (row) => formatDate(row.trial_ends_at) },
  { title: 'Paid until', key: 'paid_until', render: (row) => formatDate(row.paid_until) },
  { title: 'Stores', key: 'stores', render: (row) => `${row.usage.stores} / ${row.max_stores}` },
  {
    title: 'Devices',
    key: 'devices',
    render: (row) => `${row.usage.devices} / ${row.max_devices}`,
  },
  {
    title: 'Last sale',
    key: 'last_sale_at',
    render: (row) => formatDateTime(row.usage.last_sale_at),
  },
  {
    title: '',
    key: 'actions',
    align: 'right',
    render: (row) => h(NButton, { size: 'small', onClick: () => open(row) }, () => 'Edit'),
  },
]

// ---- Edit ----
const showForm = ref(false)
const editing = ref<AdminTenant | null>(null)
const form = reactive({
  status: 'trial' as TenantStatus,
  paid_until: null as number | null,
  max_stores: 1,
  max_devices: 2,
})
const saving = ref(false)
const errors = useFormErrors()

function open(tenant: AdminTenant): void {
  editing.value = tenant
  form.status = tenant.status
  form.paid_until = tenant.paid_until ? new Date(tenant.paid_until).getTime() : null
  form.max_stores = tenant.max_stores
  form.max_devices = tenant.max_devices
  errors.clear()
  showForm.value = true
}

async function save(): Promise<void> {
  if (!editing.value) return
  saving.value = true
  try {
    await adminTenantsApi.update(editing.value.id, {
      status: form.status,
      // End of the chosen day, so "paid until 31 Dec" covers all of 31 Dec.
      paid_until: form.paid_until
        ? new Date(new Date(form.paid_until).setHours(23, 59, 59, 0)).toISOString()
        : null,
      max_stores: form.max_stores,
      max_devices: form.max_devices,
    })
    showForm.value = false
    notifySuccess('Tenant updated. The change is in the audit log.')
    await list.reload()
  } catch (e) {
    errors.handle(e)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <PageHeader
    title="Tenants"
    subtitle="Businesses on the platform, their status, billing dates and usage."
  />

  <NCard>
    <div class="toolbar">
      <NInput
        v-model:value="search"
        clearable
        placeholder="Search by business or owner email"
        class="toolbar__search"
      />
      <NSelect
        v-model:value="status"
        :options="STATUS_OPTIONS"
        clearable
        placeholder="Any status"
        style="width: 160px"
      />
    </div>
    <NDataTable
      :columns="columns"
      :data="list.rows.value"
      :loading="list.loading.value"
      :bordered="false"
      :scroll-x="1100"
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
    :title="editing?.name ?? 'Tenant'"
    style="max-width: 480px"
  >
    <FormErrors
      :messages="errors.unmatched(['status', 'paid_until', 'max_stores', 'max_devices'])"
    />
    <NForm @submit.prevent="save">
      <NFormItem
        label="Status"
        :feedback="errors.feedback('status')"
        :validation-status="errors.status('status')"
      >
        <NSelect v-model:value="form.status" :options="STATUS_OPTIONS" />
      </NFormItem>
      <NFormItem
        label="Paid until"
        :feedback="errors.feedback('paid_until') ?? 'Leave empty if unpaid'"
        :validation-status="errors.status('paid_until')"
      >
        <NDatePicker v-model:value="form.paid_until" type="date" clearable style="width: 100%" />
      </NFormItem>
      <NSpace :wrap="false" :size="16">
        <NFormItem
          label="Max stores"
          :feedback="errors.feedback('max_stores')"
          :validation-status="errors.status('max_stores')"
        >
          <NInputNumber v-model:value="form.max_stores" :min="1" :max="1000" />
        </NFormItem>
        <NFormItem
          label="Max devices"
          :feedback="errors.feedback('max_devices')"
          :validation-status="errors.status('max_devices')"
        >
          <NInputNumber v-model:value="form.max_devices" :min="1" :max="10000" />
        </NFormItem>
      </NSpace>
      <NSpace justify="end">
        <NButton @click="showForm = false">Cancel</NButton>
        <NButton type="primary" attr-type="submit" :loading="saving">Save</NButton>
      </NSpace>
    </NForm>
  </NModal>
</template>
