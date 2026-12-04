<script setup lang="ts">
import { computed, h, onMounted, reactive, ref, watch } from 'vue'
import {
  NButton,
  NCard,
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
  type DataTableColumns,
} from 'naive-ui'
import { api, listAll } from '@/api'
import { printersApi } from '@/api/endpoints'
import type { Device, Printer } from '@/api/types'
import FormErrors from '@/components/FormErrors.vue'
import PageHeader from '@/components/PageHeader.vue'
import StoreSelect from '@/components/StoreSelect.vue'
import { useFormErrors } from '@/composables/useFormErrors'
import { useAuthStore } from '@/stores/auth'
import { confirmAction, notifyError, notifySuccess } from '@/ui/feedback'

const auth = useAuthStore()
const canManage = computed(() => auth.can('printers.manage'))
const storeNames = computed(() => new Map(auth.stores.map((s) => [s.id, s.name])))

const printers = ref<Printer[]>([])
const devices = ref<Device[]>([])
const loading = ref(true)
const deviceNames = computed(() => new Map(devices.value.map((d) => [d.id, d.name])))

async function load(): Promise<void> {
  loading.value = true
  try {
    printers.value = await listAll<Printer>(api, '/printers')
    if (auth.can('devices.view')) {
      devices.value = await listAll<Device>(api, '/devices')
    }
  } catch (e) {
    notifyError(e)
  } finally {
    loading.value = false
  }
}
onMounted(load)

const showForm = ref(false)
const editing = ref<Printer | null>(null)
const form = reactive({
  store_id: null as string | null,
  device_id: null as string | null,
  name: '',
  role: 'receipt' as Printer['role'],
  connection: 'usb' as Printer['connection'],
  language: 'escpos' as Printer['language'],
  address: '',
  paper_width_mm: 80 as number | null,
  dpi: 203,
  opens_drawer: false,
  station: '',
})
const kitchen = computed(() => auth.hasFeature('dine_in'))
const saving = ref(false)
const errors = useFormErrors()

const deviceOptions = computed(() =>
  devices.value
    .filter((d) => d.store_id === form.store_id && !d.is_revoked)
    .map((d) => ({ label: d.name, value: d.id })),
)

// Receipt printers speak ESC/POS; label printers TSPL or ZPL.
watch(
  () => form.role,
  (role) => {
    if (role === 'receipt' || role === 'kitchen') {
      form.language = 'escpos'
      form.paper_width_mm ??= 80
    } else if (form.language === 'escpos') {
      form.language = 'tspl'
    }
    // Labels print on ordinary printers as a PDF from Print labels, not from the till.
    if (role === 'label' && form.connection === 'system') form.connection = 'usb'
  },
)
// Ordinary printers print A5 pages; the paper width is the API's (148 mm).
watch(
  () => form.connection,
  (connection, previous) => {
    if (previous === 'system' && connection !== 'system') form.paper_width_mm = 80
  },
)
watch(
  () => form.store_id,
  () => {
    if (form.device_id && !deviceOptions.value.some((o) => o.value === form.device_id))
      form.device_id = null
  },
)

function open(printer: Printer | null): void {
  editing.value = printer
  form.store_id =
    printer?.store_id ?? (auth.stores.length === 1 ? (auth.stores[0]?.id ?? null) : null)
  form.device_id = printer?.device_id ?? null
  form.name = printer?.name ?? ''
  form.role = printer?.role ?? 'receipt'
  form.connection = printer?.connection ?? 'usb'
  form.language = printer?.language ?? 'escpos'
  form.address = printer?.address ?? ''
  form.paper_width_mm = printer?.paper_width_mm ?? 80
  form.dpi = printer?.dpi ?? 203
  form.opens_drawer = printer?.opens_drawer ?? false
  form.station = printer?.station ?? ''
  errors.clear()
  showForm.value = true
}

async function save(): Promise<void> {
  if (!form.store_id) return
  saving.value = true
  const body = {
    store_id: form.store_id,
    device_id: form.device_id,
    name: form.name.trim(),
    role: form.role,
    connection: form.connection,
    language: form.language,
    // USB: the printer's Windows name (empty = use the Name above). Network: host:port.
    address: form.address.trim() || null,
    paper_width_mm: form.paper_width_mm,
    dpi: form.dpi,
    opens_drawer: form.role === 'receipt' && form.connection !== 'system' && form.opens_drawer,
    station: form.role === 'kitchen' ? form.station.trim() || null : null,
  }
  try {
    if (editing.value) {
      await printersApi.update(editing.value.id, body)
    } else {
      await printersApi.create(body)
    }
    showForm.value = false
    notifySuccess('Printer saved')
    await load()
  } catch (e) {
    errors.handle(e)
  } finally {
    saving.value = false
  }
}

async function remove(printer: Printer): Promise<void> {
  const ok = await confirmAction({
    title: `Delete ${printer.name}?`,
    content: 'Tills stop using this printer.',
  })
  if (!ok) return
  try {
    await printersApi.remove(printer.id)
    notifySuccess('Printer deleted')
    await load()
  } catch (e) {
    notifyError(e)
  }
}

const columns = computed<DataTableColumns<Printer>>(() => [
  {
    title: 'Printer',
    key: 'name',
    render: (row) => h('span', { style: 'font-weight: 600' }, row.name),
  },
  {
    title: 'Use',
    key: 'role',
    render: (row) =>
      row.role === 'receipt'
        ? 'Receipts'
        : row.role === 'kitchen'
          ? `Kitchen tickets · ${row.station || 'Kitchen'}`
          : 'Labels',
  },
  { title: 'Store', key: 'store_id', render: (row) => storeNames.value.get(row.store_id) ?? '—' },
  {
    title: 'Device',
    key: 'device_id',
    render: (row) =>
      row.device_id ? (deviceNames.value.get(row.device_id) ?? 'A till') : 'Any till in the store',
  },
  {
    title: 'Connection',
    key: 'connection',
    render: (row) =>
      row.connection === 'usb'
        ? `USB · ${row.address || row.name}`
        : row.connection === 'system'
          ? `Ordinary printer · ${row.address || row.name}`
          : `Network · ${row.address ?? ''}`,
  },
  {
    title: 'Language',
    key: 'language',
    render: (row) => (row.connection === 'system' ? '—' : row.language.toUpperCase()),
  },
  {
    title: 'Paper',
    key: 'paper_width_mm',
    render: (row) =>
      (row.connection === 'system' ? ['A5 pages'] : [])
        .concat([
          row.connection !== 'system' && row.paper_width_mm ? `${row.paper_width_mm} mm` : '',
          row.role === 'label' ? `${row.dpi} dpi` : '',
        ])
        .filter(Boolean)
        .join(' · ') || '—',
  },
  ...(canManage.value
    ? [
        {
          title: '',
          key: 'actions',
          align: 'right' as const,
          render: (row: Printer) =>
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
  <PageHeader title="Printers" subtitle="Receipt and label printers the tills print to.">
    <template #actions
      ><NButton v-if="canManage" type="primary" @click="open(null)">Add printer</NButton></template
    >
  </PageHeader>

  <NCard
    ><NDataTable
      :columns="columns"
      :data="printers"
      :loading="loading"
      :bordered="false"
      :scroll-x="900"
  /></NCard>

  <NModal
    v-model:show="showForm"
    preset="card"
    :title="editing ? `Edit ${editing.name}` : 'Add printer'"
    style="max-width: 600px"
  >
    <FormErrors
      :messages="errors.unmatched(['store_id', 'device_id', 'name', 'address', 'paper_width_mm'])"
    />
    <NForm @submit.prevent="save">
      <NGrid cols="1 m:2" responsive="screen" :x-gap="16">
        <NGi
          ><NFormItem
            label="Name"
            :feedback="errors.feedback('name')"
            :validation-status="errors.status('name')"
            ><NInput v-model:value="form.name" placeholder="e.g. Front counter" /></NFormItem
        ></NGi>
        <NGi v-if="form.role === 'kitchen'">
          <NFormItem
            label="Station"
            feedback="Tickets for this station, e.g. Kitchen or Bar. Set stations on categories."
          >
            <NInput v-model:value="form.station" placeholder="Kitchen" />
          </NFormItem>
        </NGi>
        <NGi>
          <NFormItem label="Used for">
            <NSelect
              v-model:value="form.role"
              :options="[
                { label: 'Receipts', value: 'receipt' },
                { label: 'Price labels', value: 'label' },
                ...(kitchen ? [{ label: 'Kitchen tickets', value: 'kitchen' }] : []),
              ]"
            />
          </NFormItem>
        </NGi>
        <NGi
          ><NFormItem
            label="Store"
            :feedback="errors.feedback('store_id')"
            :validation-status="errors.status('store_id')"
            ><StoreSelect v-model="form.store_id" /></NFormItem
        ></NGi>
        <NGi>
          <NFormItem
            label="Device (optional)"
            :feedback="
              errors.feedback('device_id') ?? 'Leave empty to let any till in the store use it.'
            "
            :validation-status="errors.status('device_id')"
          >
            <NSelect
              v-model:value="form.device_id"
              :options="deviceOptions"
              clearable
              :disabled="!form.store_id"
            />
          </NFormItem>
        </NGi>
        <NGi>
          <NFormItem label="Connection">
            <NSelect
              v-model:value="form.connection"
              @update:value="form.address = ''"
              :options="[
                { label: 'USB', value: 'usb' },
                { label: 'Network (IP)', value: 'network' },
                ...(form.role === 'label'
                  ? []
                  : [{ label: 'Ordinary printer (inkjet / laser)', value: 'system' }]),
              ]"
            />
          </NFormItem>
        </NGi>
        <NGi v-if="form.connection === 'system'" data-test="system-printer-note">
          <NFormItem label="Paper">
            <span class="muted"
              >The till prints A5 pages (half an A4 sheet) through Windows. Load A5 paper. No cash
              drawer.</span
            >
          </NFormItem>
        </NGi>
        <NGi v-if="form.connection !== 'system'">
          <NFormItem label="Printer language">
            <NSelect
              v-model:value="form.language"
              :options="
                form.role === 'receipt'
                  ? [{ label: 'ESC/POS', value: 'escpos' }]
                  : [
                      { label: 'TSPL', value: 'tspl' },
                      { label: 'ZPL', value: 'zpl' },
                    ]
              "
            />
          </NFormItem>
        </NGi>
        <NGi v-if="form.connection === 'network'">
          <NFormItem
            label="Address"
            :feedback="errors.feedback('address') ?? 'IP and port, e.g. 192.168.1.50:9100'"
            :validation-status="errors.status('address')"
          >
            <NInput v-model:value="form.address" />
          </NFormItem>
        </NGi>
        <NGi v-else>
          <NFormItem
            label="Windows printer name"
            :feedback="
              errors.feedback('address') ??
              'Exactly as shown in Windows. Leave empty to use the Name.'
            "
            :validation-status="errors.status('address')"
          >
            <NInput
              v-model:value="form.address"
              :placeholder="form.name.trim() || 'e.g. EPSON TM-T82 Receipt'"
            />
          </NFormItem>
        </NGi>
        <NGi v-if="form.connection !== 'system'">
          <NFormItem
            label="Paper width"
            :feedback="errors.feedback('paper_width_mm')"
            :validation-status="errors.status('paper_width_mm')"
          >
            <NInputNumber
              v-model:value="form.paper_width_mm"
              :min="20"
              :max="120"
              clearable
              style="width: 100%"
              ><template #suffix>mm</template></NInputNumber
            >
          </NFormItem>
        </NGi>
        <NGi v-if="form.role === 'label'">
          <NFormItem
            label="Print resolution"
            feedback="On the printer's sticker or spec sheet. Most are 203 dpi."
          >
            <NSelect
              v-model:value="form.dpi"
              :options="[
                { label: '203 dpi (8 dots/mm)', value: 203 },
                { label: '300 dpi (12 dots/mm)', value: 300 },
              ]"
            />
          </NFormItem>
        </NGi>
        <NGi v-if="form.role === 'receipt' && form.connection !== 'system'"
          ><NFormItem label="Opens the cash drawer"
            ><NSwitch v-model:value="form.opens_drawer" /></NFormItem
        ></NGi>
      </NGrid>
      <NSpace justify="end">
        <NButton @click="showForm = false">Cancel</NButton>
        <NButton
          type="primary"
          attr-type="submit"
          :loading="saving"
          :disabled="
            !form.name.trim() ||
            !form.store_id ||
            (form.connection === 'network' && !form.address.trim())
          "
          >Save</NButton
        >
      </NSpace>
    </NForm>
  </NModal>
</template>
