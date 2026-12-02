<script setup lang="ts">
import { computed, h, onMounted, reactive, ref } from 'vue'
import { refDebounced } from '@vueuse/core'
import {
  NButton,
  NCard,
  NDataTable,
  NForm,
  NFormItem,
  NInput,
  NModal,
  NSwitch,
  NSpace,
  type DataTableColumns,
} from 'naive-ui'
import { customersApi } from '@/api/endpoints'
import type { Customer } from '@/api/types'
import CursorPager from '@/components/CursorPager.vue'
import CustomerAccountDrawer from '@/components/CustomerAccountDrawer.vue'
import FormErrors from '@/components/FormErrors.vue'
import PageHeader from '@/components/PageHeader.vue'
import { useCursorList } from '@/composables/useCursorList'
import { useFormErrors } from '@/composables/useFormErrors'
import { formatMoney } from '@/lib/money'
import { useAuthStore } from '@/stores/auth'
import { confirmAction, notifyError, notifySuccess } from '@/ui/feedback'

const auth = useAuthStore()
const canEdit = computed(() => auth.can('customers.manage'))
const canDelete = computed(() => auth.can('customers.delete'))

// Credit sales (customer_accounts feature): balances, an "owes money" filter and each account.
const accounts = computed(() => auth.hasFeature('customer_accounts'))
const owingOnly = ref(false)
const accountOf = ref<Customer | null>(null)

const search = ref('')
const q = refDebounced(search, 300)
const list = useCursorList<Customer>(customersApi.list, () => ({
  q: q.value,
  owing: owingOnly.value || null,
}))
onMounted(() => list.load())

const showForm = ref(false)
const editing = ref<Customer | null>(null)
const form = reactive({
  name: '',
  phone: '',
  email: '',
  address: '',
  tax_registration_no: '',
  notes: '',
})
const saving = ref(false)
const errors = useFormErrors()

function open(customer: Customer | null): void {
  editing.value = customer
  form.name = customer?.name ?? ''
  form.phone = customer?.phone ?? ''
  form.email = customer?.email ?? ''
  form.address = customer?.address ?? ''
  form.tax_registration_no = customer?.tax_registration_no ?? ''
  form.notes = customer?.notes ?? ''
  errors.clear()
  showForm.value = true
}

async function save(): Promise<void> {
  saving.value = true
  const body = {
    name: form.name.trim(),
    phone: form.phone.trim() || null,
    email: form.email.trim() || null,
    address: form.address.trim() || null,
    tax_registration_no: form.tax_registration_no.trim() || null,
    notes: form.notes.trim() || null,
  }
  try {
    if (editing.value) {
      await customersApi.update(editing.value.id, body)
    } else {
      await customersApi.create(body)
    }
    showForm.value = false
    notifySuccess('Customer saved')
    await list.reload()
  } catch (e) {
    errors.handle(e)
  } finally {
    saving.value = false
  }
}

async function remove(customer: Customer): Promise<void> {
  const ok = await confirmAction({
    title: `Delete ${customer.name}?`,
    content: 'Past sales keep the customer on their receipts.',
  })
  if (!ok) return
  try {
    await customersApi.remove(customer.id)
    notifySuccess('Customer deleted')
    await list.reload()
  } catch (e) {
    notifyError(e)
  }
}

const columns = computed<DataTableColumns<Customer>>(() => [
  { title: 'Name', key: 'name' },
  { title: 'Phone', key: 'phone', render: (row) => row.phone ?? '—' },
  { title: 'Email', key: 'email', render: (row) => row.email ?? '—' },
  { title: 'Notes', key: 'notes', ellipsis: { tooltip: true }, render: (row) => row.notes ?? '' },
  ...(accounts.value
    ? [
        {
          title: 'Owes',
          key: 'account_balance_cents',
          align: 'right' as const,
          render: (row: Customer) =>
            row.account_balance_cents
              ? h(
                  NButton,
                  {
                    text: true,
                    type: row.account_balance_cents > 0 ? 'warning' : 'success',
                    onClick: () => (accountOf.value = row),
                  },
                  () =>
                    row.account_balance_cents > 0
                      ? formatMoney(row.account_balance_cents)
                      : `${formatMoney(-row.account_balance_cents)} credit`,
                )
              : '—',
        },
      ]
    : []),
  ...(canEdit.value || canDelete.value || accounts.value
    ? [
        {
          title: '',
          key: 'actions',
          align: 'right' as const,
          render: (row: Customer) =>
            h(NSpace, { justify: 'end' }, () => [
              accounts.value
                ? h(
                    NButton,
                    { size: 'small', onClick: () => (accountOf.value = row) },
                    () => 'Account',
                  )
                : null,
              canEdit.value
                ? h(NButton, { size: 'small', onClick: () => open(row) }, () => 'Edit')
                : null,
              canDelete.value
                ? h(
                    NButton,
                    { size: 'small', type: 'error', ghost: true, onClick: () => remove(row) },
                    () => 'Delete',
                  )
                : null,
            ]),
        },
      ]
    : []),
])
</script>

<template>
  <PageHeader title="Customers">
    <template #actions
      ><NButton v-if="canEdit" type="primary" @click="open(null)">Add customer</NButton></template
    >
  </PageHeader>

  <NCard>
    <div class="toolbar">
      <NInput
        v-model:value="search"
        clearable
        placeholder="Search by name, phone or email"
        class="toolbar__search"
      />
      <label v-if="accounts" class="owing"
        ><NSwitch v-model:value="owingOnly" size="small" /> Owes money</label
      >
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

  <CustomerAccountDrawer
    :customer="accountOf"
    :can-record="canEdit"
    @close="accountOf = null"
    @changed="list.reload()"
  />

  <NModal
    v-model:show="showForm"
    preset="card"
    :title="editing ? 'Edit customer' : 'Add customer'"
    style="max-width: 480px"
  >
    <FormErrors
      :messages="
        errors.unmatched(['name', 'phone', 'email', 'address', 'tax_registration_no', 'notes'])
      "
    />
    <NForm @submit.prevent="save">
      <NFormItem
        label="Name"
        :feedback="errors.feedback('name')"
        :validation-status="errors.status('name')"
        ><NInput v-model:value="form.name"
      /></NFormItem>
      <NFormItem
        label="Phone"
        :feedback="errors.feedback('phone')"
        :validation-status="errors.status('phone')"
        ><NInput v-model:value="form.phone" placeholder="07XXXXXXXX"
      /></NFormItem>
      <NFormItem
        label="Email"
        :feedback="errors.feedback('email')"
        :validation-status="errors.status('email')"
        ><NInput v-model:value="form.email"
      /></NFormItem>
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
      <NFormItem
        label="VAT / TIN number"
        :feedback="
          errors.feedback('tax_registration_no') ??
          'For business customers; printed on tax invoices.'
        "
        :validation-status="errors.status('tax_registration_no')"
        ><NInput v-model:value="form.tax_registration_no" :maxlength="32"
      /></NFormItem>
      <NFormItem
        label="Notes"
        :feedback="errors.feedback('notes')"
        :validation-status="errors.status('notes')"
      >
        <NInput v-model:value="form.notes" type="textarea" :autosize="{ minRows: 2, maxRows: 5 }" />
      </NFormItem>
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
.owing {
  display: flex;
  align-items: center;
  gap: 8px;
  white-space: nowrap;
}
</style>
