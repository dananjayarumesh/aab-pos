<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import {
  NAlert,
  NButton,
  NCard,
  NDatePicker,
  NForm,
  NFormItem,
  NGi,
  NGrid,
  NInput,
  NInputNumber,
  NSelect,
  NSkeleton,
  NSpace,
  NTag,
  NTimeline,
  NTimelineItem,
  type SelectOption,
} from 'naive-ui'
import { useDebounceFn } from '@vueuse/core'
import { api, listAll } from '@/api'
import { customersApi, repairsApi, type RepairInput } from '@/api/endpoints'
import type { Customer, RepairJob, RepairStatus, TaxRate, User } from '@/api/types'
import FormErrors from '@/components/FormErrors.vue'
import MoneyInput from '@/components/MoneyInput.vue'
import PageHeader from '@/components/PageHeader.vue'
import StoreSelect from '@/components/StoreSelect.vue'
import VariantPicker, { type PickedVariant } from '@/components/VariantPicker.vue'
import { useFormErrors } from '@/composables/useFormErrors'
import { formatDate, formatDateTime, todayInColombo } from '@/lib/dates'
import { formatMoney, roundQuantity } from '@/lib/money'
import { localYmd } from '@/lib/quotations'
import { DEVICE_TYPES, NEXT_STATUSES, isOpenRepair, repairStatus } from '@/lib/repairs'
import { calculateTotals, type TaxInput } from '@/lib/totals'
import { useAuthStore } from '@/stores/auth'
import { confirmAction, notifyError, notifySuccess } from '@/ui/feedback'

/** Book a device in, or work on a job: details, status, parts and labour. */
const props = defineProps<{ id?: string }>()

const auth = useAuthStore()
const router = useRouter()
const canManage = computed(() => auth.can('repairs.manage'))

const job = ref<RepairJob | null>(null)
const loading = ref(!!props.id)
const saving = ref(false)
const errors = useFormErrors()
const taxRates = ref<TaxRate[]>([])
const staff = ref<User[]>([])

const form = reactive({
  storeId: auth.stores.length === 1 ? (auth.stores[0]?.id ?? null) : (null as string | null),
  customerId: null as string | null,
  technicianId: null as string | null,
  deviceType: null as string | null,
  brand: '',
  model: '',
  serial: '',
  fault: '',
  accessories: '',
  condition: '',
  diagnosis: '',
  estimateCents: null as number | null,
  promisedOn: null as string | null,
  warrantyDays: null as number | null,
})

interface Line {
  key: number
  variantId: string | null
  label: string | null
  quantity: number | null
  unitPriceCents: number | null
  unitType: 'each' | 'weight'
  taxes: TaxInput[]
}
let nextKey = 1
const lines = ref<Line[]>([])
const newLine = (): Line => ({
  key: nextKey++,
  variantId: null,
  label: null,
  quantity: 1,
  unitPriceCents: null,
  unitType: 'each',
  taxes: [],
})

const editable = computed(() => canManage.value && (!job.value || isOpenRepair(job.value.status)))

// ---- Customers ----
const customerOptions = ref<SelectOption[]>([])
const customerLoading = ref(false)
const customerOption = (c: Customer): SelectOption => ({
  label: c.phone ? `${c.name} · ${c.phone}` : c.name,
  value: c.id,
})
const searchCustomers = useDebounceFn(async (query: string) => {
  if (query.trim().length < 2) return
  customerLoading.value = true
  try {
    customerOptions.value = (await customersApi.list({ q: query.trim(), limit: 20 })).data.map(
      customerOption,
    )
  } catch (e) {
    notifyError(e)
  } finally {
    customerLoading.value = false
  }
}, 250)

// Quick add: walk-in customers are booked in on the spot.
const newCustomer = reactive({ show: false, name: '', phone: '' })
async function addCustomer(): Promise<void> {
  try {
    const c = await customersApi.create({
      name: newCustomer.name.trim(),
      phone: newCustomer.phone.trim() || null,
    })
    customerOptions.value = [customerOption(c)]
    form.customerId = c.id
    newCustomer.show = false
  } catch (e) {
    notifyError(e)
  }
}

const deviceOptions = DEVICE_TYPES.map((d) => ({ label: d, value: d }))
const staffOptions = computed(() => staff.value.map((u) => ({ label: u.name, value: u.id })))

// ---- Lines ----
function taxesFor(ids: string[]): TaxInput[] {
  return taxRates.value
    .filter((t) => ids.includes(t.id))
    .sort((a, b) => (a.id < b.id ? -1 : 1))
    .map((t) => ({ rate_bps: t.rate_bps, is_inclusive: t.is_inclusive }))
}
function onPick(line: Line, v: PickedVariant | null): void {
  line.label = v?.label ?? null
  line.unitPriceCents = v?.priceCents ?? null
  line.unitType = v?.unitType ?? 'each'
  line.taxes = v ? taxesFor(v.taxRateIds) : []
}
const qty = (l: Line): number => roundQuantity(l.quantity ?? 0, l.unitType)
const validLines = computed(() =>
  lines.value.filter((l) => l.variantId && qty(l) > 0 && l.unitPriceCents !== null),
)
const preview = computed(() =>
  calculateTotals(
    validLines.value.map((l) => ({
      unit_price_cents: l.unitPriceCents ?? 0,
      quantity: qty(l).toFixed(3),
      taxes: l.taxes,
    })),
    null,
    false,
  ),
)
const lineTotal = (l: Line): number | null => {
  const i = validLines.value.indexOf(l)
  return i < 0 ? null : (preview.value.lines[i]?.line_total_cents ?? null)
}

// ---- Load / save ----
function fill(j: RepairJob): void {
  job.value = j
  form.storeId = j.store_id
  form.customerId = j.customer_id
  customerOptions.value = j.customer ? [customerOption(j.customer)] : []
  form.technicianId = j.technician_id
  form.deviceType = j.device_type
  form.brand = j.brand ?? ''
  form.model = j.model ?? ''
  form.serial = j.serial_number ?? ''
  form.fault = j.fault
  form.accessories = j.accessories ?? ''
  form.condition = j.condition_notes ?? ''
  form.diagnosis = j.diagnosis ?? ''
  form.estimateCents = j.estimate_cents
  form.promisedOn = j.promised_on
  form.warrantyDays = j.warranty_days
  lines.value = (j.lines ?? []).map((l) => ({
    key: nextKey++,
    variantId: l.variant_id,
    label: `${l.name} · ${l.sku}`,
    quantity: Number(l.quantity),
    unitPriceCents: l.unit_price_cents,
    unitType: l.unit_type ?? 'each',
    taxes: l.taxes ?? [],
  }))
  nextStatus.value = null
  statusNote.value = ''
}

onMounted(async () => {
  try {
    const [rates, j, users] = await Promise.all([
      listAll<TaxRate>(api, '/tax-rates'),
      props.id ? repairsApi.get(props.id) : Promise.resolve(null),
      auth.can('staff.view') ? listAll<User>(api, '/users') : Promise.resolve([]),
    ])
    taxRates.value = rates
    staff.value = users.filter((u) => u.is_active)
    if (j) fill(j)
    else form.warrantyDays = auth.tenant?.settings?.repair_warranty_days ?? 30
  } catch (e) {
    notifyError(e)
  } finally {
    loading.value = false
  }
})
watch(
  () => props.id,
  async (id) => {
    if (id && id !== job.value?.id) fill(await repairsApi.get(id))
  },
)

const ready = computed(
  () =>
    !!form.storeId &&
    !!form.customerId &&
    !!form.deviceType &&
    !!form.fault.trim() &&
    lines.value.every((l) => !l.variantId || (qty(l) > 0 && l.unitPriceCents !== null)),
)

function body(): RepairInput {
  return {
    customer_id: form.customerId!,
    ...(auth.can('staff.view') ? { technician_id: form.technicianId } : {}),
    device_type: form.deviceType!,
    brand: form.brand.trim() || null,
    model: form.model.trim() || null,
    serial_number: form.serial.trim() || null,
    fault: form.fault.trim(),
    accessories: form.accessories.trim() || null,
    condition_notes: form.condition.trim() || null,
    diagnosis: form.diagnosis.trim() || null,
    estimate_cents: form.estimateCents,
    promised_on: form.promisedOn,
    warranty_days: form.warrantyDays === null ? null : Math.round(form.warrantyDays),
    lines: validLines.value.map((l) => ({
      variant_id: l.variantId!,
      quantity: qty(l),
      unit_price_cents: l.unitPriceCents,
    })),
  }
}

async function save(): Promise<void> {
  if (!form.storeId) return
  saving.value = true
  errors.clear()
  try {
    const saved = job.value
      ? await repairsApi.update(job.value.id, body())
      : await repairsApi.create({ ...body(), store_id: form.storeId })
    fill(saved)
    notifySuccess(`Repair job ${saved.number} saved`)
    if (!props.id) await router.replace({ name: 'repair-edit', params: { id: saved.id } })
  } catch (e) {
    errors.handle(e)
  } finally {
    saving.value = false
  }
}

// ---- Status ----
const nextStatus = ref<RepairStatus | null>(null)
const statusNote = ref('')
const statusOptions = computed(() =>
  NEXT_STATUSES.filter((s) => s.value !== job.value?.status).map((s) => ({
    label: s.label,
    value: s.value,
  })),
)
async function changeStatus(): Promise<void> {
  if (!job.value || !nextStatus.value) return
  if (
    nextStatus.value === 'cancelled' &&
    !(await confirmAction({
      title: `Cancel ${job.value.number}?`,
      content: job.value.advance_cents
        ? `The advance of ${formatMoney(job.value.unused_advance_cents)} can then be refunded at a till.`
        : 'A cancelled job can no longer be changed or collected.',
      positiveText: 'Cancel job',
      negativeText: 'Keep it',
    }))
  )
    return
  try {
    fill(
      await repairsApi.setStatus(job.value.id, nextStatus.value, statusNote.value.trim() || null),
    )
    notifySuccess('Status updated')
  } catch (e) {
    notifyError(e)
  }
}

function print(): void {
  if (!job.value) return
  window.open(router.resolve({ name: 'repair-print', params: { id: job.value.id } }).href, '_blank')
}

const status = computed(() => (job.value ? repairStatus(job.value.status) : null))
const disablePast = (ts: number): boolean => localYmd(ts) < todayInColombo()
const fieldNames = [
  'store_id',
  'customer_id',
  'technician_id',
  'device_type',
  'brand',
  'model',
  'serial_number',
  'fault',
  'accessories',
  'condition_notes',
  'diagnosis',
  'estimate_cents',
  'promised_on',
  'warranty_days',
]
const fb = (k: string) => errors.feedback(k)
const st = (k: string) => errors.status(k)
</script>

<template>
  <PageHeader
    :title="job ? `Repair ${job.number}` : 'Book in a device'"
    :subtitle="
      job
        ? `Received ${formatDateTime(job.created_at)}${job.user_name ? ` by ${job.user_name}` : ''} · ${job.store_name ?? ''}`
        : 'Record the customer, the device and the problem. Advances are taken at a till.'
    "
  >
    <template #actions>
      <NSpace>
        <NButton @click="router.push({ name: 'repairs' })">All repairs</NButton>
        <NButton v-if="job" @click="print">Print job card</NButton>
      </NSpace>
    </template>
  </PageHeader>

  <NSkeleton v-if="loading" text :repeat="8" />
  <template v-else>
    <NAlert
      v-if="job && status"
      :type="status.type === 'error' ? 'error' : status.type === 'success' ? 'success' : 'info'"
      style="margin-bottom: 16px"
    >
      <NTag size="small" :bordered="false" :type="status.type" data-test="repair-status">{{
        status.label
      }}</NTag>
      <span v-if="job.status === 'collected'" style="margin-left: 8px"
        >Collected {{ formatDateTime(job.collected_at) }} · receipt #{{ job.receipt_no }}</span
      >
      <span v-else-if="job.status === 'ready'" style="margin-left: 8px"
        >The customer can collect it at any till: Menu → Repairs.</span
      >
      <span
        v-if="job.shop_warranty"
        style="margin-left: 8px"
        :style="{ color: job.shop_warranty.under_warranty ? '#15803d' : undefined }"
      >
        · Sold by us {{ formatDate(job.shop_warranty.sold_at) }},
        {{ job.shop_warranty.under_warranty ? 'under warranty until' : 'warranty ended' }}
        {{ formatDate(job.shop_warranty.warranty_ends_at) }}
      </span>
    </NAlert>

    <NGrid cols="1 l:3" responsive="screen" :x-gap="16" :y-gap="16">
      <NGi span="1 l:2">
        <NCard>
          <FormErrors :messages="errors.unmatched([...fieldNames, 'lines'])" />
          <NForm :disabled="!editable" @submit.prevent="save">
            <NGrid cols="1 m:2" responsive="screen" :x-gap="16">
              <NGi>
                <NFormItem
                  label="Store"
                  :feedback="fb('store_id')"
                  :validation-status="st('store_id')"
                >
                  <StoreSelect v-model="form.storeId" :disabled="!!job" />
                </NFormItem>
              </NGi>
              <NGi>
                <NFormItem
                  label="Customer"
                  :feedback="fb('customer_id')"
                  :validation-status="st('customer_id')"
                >
                  <NSelect
                    v-model:value="form.customerId"
                    :options="customerOptions"
                    :loading="customerLoading"
                    filterable
                    remote
                    placeholder="Search by name or phone"
                    @search="searchCustomers"
                  />
                  <NButton
                    v-if="editable && !job"
                    text
                    type="primary"
                    style="margin-left: 8px; white-space: nowrap"
                    @click="newCustomer.show = !newCustomer.show"
                    >+ New</NButton
                  >
                </NFormItem>
              </NGi>
            </NGrid>
            <NSpace v-if="newCustomer.show" style="margin: -8px 0 16px" :wrap="true">
              <NInput v-model:value="newCustomer.name" placeholder="Name" style="width: 220px" />
              <NInput
                v-model:value="newCustomer.phone"
                placeholder="07XXXXXXXX"
                style="width: 160px"
              />
              <NButton :disabled="!newCustomer.name.trim()" @click="addCustomer"
                >Add customer</NButton
              >
            </NSpace>

            <NGrid cols="1 m:4" responsive="screen" :x-gap="16">
              <NGi>
                <NFormItem
                  label="Device"
                  :feedback="fb('device_type')"
                  :validation-status="st('device_type')"
                >
                  <NSelect
                    v-model:value="form.deviceType"
                    :options="deviceOptions"
                    filterable
                    tag
                    placeholder="e.g. Laptop"
                  />
                </NFormItem>
              </NGi>
              <NGi>
                <NFormItem label="Brand"
                  ><NInput v-model:value="form.brand" placeholder="e.g. Dell"
                /></NFormItem>
              </NGi>
              <NGi>
                <NFormItem label="Model"
                  ><NInput v-model:value="form.model" placeholder="e.g. Inspiron 15"
                /></NFormItem>
              </NGi>
              <NGi>
                <NFormItem label="Serial / IMEI"><NInput v-model:value="form.serial" /></NFormItem>
              </NGi>
            </NGrid>
            <NFormItem
              label="Problem reported"
              :feedback="fb('fault')"
              :validation-status="st('fault')"
            >
              <NInput
                v-model:value="form.fault"
                type="textarea"
                :autosize="{ minRows: 2, maxRows: 5 }"
                placeholder="What the customer says is wrong"
              />
            </NFormItem>
            <NGrid cols="1 m:2" responsive="screen" :x-gap="16">
              <NGi>
                <NFormItem label="Accessories received">
                  <NInput v-model:value="form.accessories" placeholder="e.g. Charger, bag, SIM" />
                </NFormItem>
              </NGi>
              <NGi>
                <NFormItem label="Condition">
                  <NInput v-model:value="form.condition" placeholder="e.g. Scratches on the lid" />
                </NFormItem>
              </NGi>
            </NGrid>
            <NGrid cols="2 m:4" responsive="screen" :x-gap="16">
              <NGi>
                <NFormItem label="Estimate"><MoneyInput v-model="form.estimateCents" /></NFormItem>
              </NGi>
              <NGi>
                <NFormItem
                  label="Promised for"
                  :feedback="fb('promised_on')"
                  :validation-status="st('promised_on')"
                >
                  <NDatePicker
                    v-model:formatted-value="form.promisedOn"
                    value-format="yyyy-MM-dd"
                    type="date"
                    clearable
                    :is-date-disabled="job ? undefined : disablePast"
                  />
                </NFormItem>
              </NGi>
              <NGi>
                <NFormItem label="Repair warranty (days)">
                  <NInputNumber v-model:value="form.warrantyDays" :min="0" :max="730" />
                </NFormItem>
              </NGi>
              <NGi>
                <NFormItem v-if="staffOptions.length" label="Technician">
                  <NSelect v-model:value="form.technicianId" :options="staffOptions" clearable />
                </NFormItem>
                <NFormItem v-else-if="job?.technician_name" label="Technician">
                  {{ job.technician_name }}
                </NFormItem>
              </NGi>
            </NGrid>
            <NFormItem v-if="job" label="Diagnosis (internal)">
              <NInput
                v-model:value="form.diagnosis"
                type="textarea"
                :autosize="{ minRows: 2, maxRows: 6 }"
                placeholder="What was found and done"
              />
            </NFormItem>

            <template v-if="job">
              <h3 class="section">Parts and labour</h3>
              <p class="muted" style="margin-top: 0">
                Items from the catalog at the agreed price. Parts leave stock when the job is
                collected and paid at a till.
              </p>
              <div v-for="(line, i) in lines" :key="line.key" class="line">
                <div class="line__item">
                  <VariantPicker
                    v-model="line.variantId"
                    :initial-label="line.label"
                    :disabled="!editable"
                    @pick="onPick(line, $event)"
                  />
                </div>
                <NInputNumber
                  v-model:value="line.quantity"
                  :min="0"
                  :show-button="false"
                  style="width: 80px"
                />
                <div style="width: 150px">
                  <MoneyInput v-model="line.unitPriceCents" :disabled="!editable" />
                </div>
                <span class="line__total">{{ formatMoney(lineTotal(line)) }}</span>
                <NButton quaternary size="small" :disabled="!editable" @click="lines.splice(i, 1)"
                  >Remove</NButton
                >
              </div>
              <NButton
                v-if="editable"
                dashed
                size="small"
                data-test="add-part"
                style="margin-bottom: 16px"
                @click="lines.push(newLine())"
                >+ Add part or labour</NButton
              >
            </template>

            <NSpace v-if="editable" justify="end">
              <NButton type="primary" attr-type="submit" :loading="saving" :disabled="!ready">{{
                job ? 'Save job' : 'Book in'
              }}</NButton>
            </NSpace>
          </NForm>
        </NCard>
      </NGi>

      <NGi v-if="job">
        <NCard title="Status" size="small" style="margin-bottom: 16px">
          <template v-if="editable">
            <NSelect
              v-model:value="nextStatus"
              :options="statusOptions"
              placeholder="Move to…"
              data-test="next-status"
            />
            <NInput
              v-model:value="statusNote"
              placeholder="Note (optional), e.g. Called customer"
              style="margin-top: 8px"
            />
            <NButton
              type="primary"
              block
              style="margin-top: 8px"
              :disabled="!nextStatus"
              data-test="update-status"
              @click="changeStatus"
              >Update status</NButton
            >
          </template>
          <NTimeline style="margin-top: 16px">
            <NTimelineItem
              v-for="(e, i) in [...(job.events ?? [])].reverse()"
              :key="i"
              :type="repairStatus(e.status).type"
              :title="repairStatus(e.status).label"
              :content="e.note ?? undefined"
              :time="`${formatDateTime(e.created_at)}${e.user ? ' · ' + e.user : ''}`"
            />
          </NTimeline>
        </NCard>

        <NCard title="Bill" size="small">
          <div class="sum">
            <span>Parts and labour</span><span>{{ formatMoney(job.total_cents) }}</span>
          </div>
          <div v-if="editable && preview.totals.total_cents !== job.total_cents" class="muted adv">
            Unsaved: {{ formatMoney(preview.totals.total_cents) }}
          </div>
          <div class="sum">
            <span>Advance paid</span><span>{{ formatMoney(job.advance_cents) }}</span>
          </div>
          <div v-if="job.advance_used_cents" class="sum">
            <span>Advance used</span><span>{{ formatMoney(job.advance_used_cents) }}</span>
          </div>
          <div class="sum sum--total">
            <span>{{ isOpenRepair(job.status) ? 'To pay on collection' : 'Unused advance' }}</span>
            <span>{{
              formatMoney(
                isOpenRepair(job.status) ? job.balance_due_cents : job.unused_advance_cents,
              )
            }}</span>
          </div>
          <div v-for="(a, i) in job.advances ?? []" :key="i" class="muted adv">
            {{ formatDateTime(a.created_at) }} · {{ a.amount_cents < 0 ? 'Refund' : 'Advance' }}
            {{ a.method }} {{ formatMoney(Math.abs(a.amount_cents)) }}
          </div>
        </NCard>
      </NGi>
    </NGrid>
  </template>
</template>

<style scoped>
.section {
  margin: 8px 0 4px;
  font-size: 15px;
  font-weight: 600;
}
.line {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin-bottom: 10px;
}
.line__item {
  flex: 1 1 280px;
}
.line__total {
  width: 120px;
  text-align: right;
  font-variant-numeric: tabular-nums;
}
.sum {
  display: flex;
  justify-content: space-between;
  padding: 3px 0;
  font-variant-numeric: tabular-nums;
}
.sum--total {
  font-weight: 700;
  border-top: 1px solid #e5e7eb;
  margin-top: 4px;
  padding-top: 6px;
}
.adv {
  font-size: 12px;
  margin-top: 4px;
}
</style>
