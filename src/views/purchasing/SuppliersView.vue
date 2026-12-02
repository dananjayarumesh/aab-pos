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
  NSpace,
  type DataTableColumns,
} from 'naive-ui'
import { suppliersApi, type SupplierInput } from '@/api/endpoints'
import type { Supplier } from '@/api/types'
import CursorPager from '@/components/CursorPager.vue'
import FormErrors from '@/components/FormErrors.vue'
import PageHeader from '@/components/PageHeader.vue'
import { useCursorList } from '@/composables/useCursorList'
import { useFormErrors } from '@/composables/useFormErrors'
import { useAuthStore } from '@/stores/auth'
import { confirmAction, notifyError, notifySuccess } from '@/ui/feedback'

/** Suppliers the business buys from. */
const auth = useAuthStore()
const canEdit = computed(() => auth.can('purchasing.manage'))
const search = ref('')
const q = refDebounced(search, 300)
const list = useCursorList<Supplier>(suppliersApi.list, () => ({ q: q.value }))
onMounted(() => list.load())

const FIELDS = [
  'name',
  'contact_person',
  'phone',
  'email',
  'address',
  'tax_registration_no',
  'notes',
] as const
const showForm = ref(false)
const editing = ref<Supplier | null>(null)
const form = reactive<Record<(typeof FIELDS)[number], string>>({
  name: '',
  contact_person: '',
  phone: '',
  email: '',
  address: '',
  tax_registration_no: '',
  notes: '',
})
const saving = ref(false)
const errors = useFormErrors()

function open(s: Supplier | null): void {
  editing.value = s
  for (const f of FIELDS) form[f] = (s?.[f] as string | null) ?? ''
  errors.clear()
  showForm.value = true
}

async function save(): Promise<void> {
  saving.value = true
  const body = Object.fromEntries(FIELDS.map((f) => [f, form[f].trim() || null])) as Record<
    string,
    string | null
  >
  try {
    if (editing.value) await suppliersApi.update(editing.value.id, body)
    else await suppliersApi.create({ ...(body as unknown as SupplierInput), is_active: true })
    showForm.value = false
    notifySuccess('Supplier saved')
    await list.reload()
  } catch (e) {
    errors.handle(e)
  } finally {
    saving.value = false
  }
}

async function remove(s: Supplier): Promise<void> {
  if (
    !(await confirmAction({
      title: `Delete ${s.name}?`,
      content: 'Past purchase orders keep the supplier.',
    }))
  )
    return
  try {
    await suppliersApi.remove(s.id)
    notifySuccess('Supplier deleted')
    await list.reload()
  } catch (e) {
    notifyError(e)
  }
}

const columns = computed<DataTableColumns<Supplier>>(() => [
  { title: 'Name', key: 'name', render: (s) => h('strong', s.name) },
  { title: 'Contact', key: 'contact_person', render: (s) => s.contact_person ?? '—' },
  { title: 'Phone', key: 'phone', render: (s) => s.phone ?? '—' },
  { title: 'VAT / TIN', key: 'tax_registration_no', render: (s) => s.tax_registration_no ?? '—' },
  ...(canEdit.value
    ? [
        {
          title: '',
          key: 'actions',
          align: 'right' as const,
          render: (s: Supplier) =>
            h(NSpace, { justify: 'end' }, () => [
              h(NButton, { size: 'small', onClick: () => open(s) }, () => 'Edit'),
              h(
                NButton,
                { size: 'small', type: 'error', ghost: true, onClick: () => remove(s) },
                () => 'Delete',
              ),
            ]),
        },
      ]
    : []),
])
const LABELS: Record<(typeof FIELDS)[number], string> = {
  name: 'Name',
  contact_person: 'Contact person',
  phone: 'Phone',
  email: 'Email',
  address: 'Address',
  tax_registration_no: 'VAT / TIN number',
  notes: 'Notes',
}
</script>

<template>
  <PageHeader title="Suppliers">
    <template #actions
      ><NButton v-if="canEdit" type="primary" data-test="new-supplier" @click="open(null)"
        >Add supplier</NButton
      ></template
    >
  </PageHeader>
  <NCard>
    <div class="toolbar">
      <NInput
        v-model:value="search"
        clearable
        placeholder="Search by name, contact or phone"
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
    :title="editing ? 'Edit supplier' : 'Add supplier'"
    style="max-width: 520px"
  >
    <FormErrors :messages="errors.unmatched([...FIELDS])" />
    <NForm @submit.prevent="save">
      <NFormItem
        v-for="f in FIELDS"
        :key="f"
        :label="LABELS[f]"
        :feedback="errors.feedback(f)"
        :validation-status="errors.status(f)"
      >
        <NInput
          v-model:value="form[f]"
          :type="f === 'address' || f === 'notes' ? 'textarea' : 'text'"
          :autosize="f === 'address' || f === 'notes' ? { minRows: 2, maxRows: 4 } : undefined"
        />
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
