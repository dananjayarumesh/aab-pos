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
  NInput,
  NInputNumber,
  NSelect,
  NSkeleton,
  NSpace,
  NTag,
  type SelectOption,
} from 'naive-ui'
import { useDebounceFn } from '@vueuse/core'
import { api, listAll } from '@/api'
import { customersApi, quotationsApi, type QuotationInput } from '@/api/endpoints'
import type { Customer, ManualDiscount, Quotation, TaxRate } from '@/api/types'
import FormErrors from '@/components/FormErrors.vue'
import MoneyInput from '@/components/MoneyInput.vue'
import PageHeader from '@/components/PageHeader.vue'
import StoreSelect from '@/components/StoreSelect.vue'
import VariantPicker, { type PickedVariant } from '@/components/VariantPicker.vue'
import { useFormErrors } from '@/composables/useFormErrors'
import { addDays, formatDateTime, todayInColombo } from '@/lib/dates'
import { formatMoney, percentToBps, roundQuantity, rupeesToCents } from '@/lib/money'
import { localYmd, quotationStatus } from '@/lib/quotations'
import { calculateTotals, type TaxInput } from '@/lib/totals'
import { useAuthStore } from '@/stores/auth'
import { confirmAction, notifyError, notifySuccess } from '@/ui/feedback'

/** Create or edit a quotation; converted and cancelled quotes are read-only. */
const props = defineProps<{ id?: string }>()

const auth = useAuthStore()
const router = useRouter()
const canManage = computed(() => auth.can('quotations.manage'))

type DiscountKind = 'none' | 'percent' | 'fixed'

interface Line {
  key: number
  variantId: string | null
  label: string | null
  quantity: number | null
  unitPriceCents: number | null
  catalogPriceCents: number | null
  unitType: 'each' | 'weight'
  taxes: TaxInput[]
  warrantyMonths: number | null
  discountKind: DiscountKind
  /** Percent (e.g. 10) or rupees, depending on the kind. */
  discountValue: number | null
}

let nextKey = 1
const newLine = (): Line => ({
  key: nextKey++,
  variantId: null,
  label: null,
  quantity: 1,
  unitPriceCents: null,
  catalogPriceCents: null,
  unitType: 'each',
  taxes: [],
  warrantyMonths: null,
  discountKind: 'none',
  discountValue: null,
})

const quote = ref<Quotation | null>(null)
const loading = ref(!!props.id)
const saving = ref(false)
const errors = useFormErrors()
const taxRates = ref<TaxRate[]>([])

const form = reactive({
  storeId: auth.stores.length === 1 ? (auth.stores[0]?.id ?? null) : (null as string | null),
  customerId: null as string | null,
  validUntil: null as string | null,
  notes: '',
  discountKind: 'none' as DiscountKind,
  discountValue: null as number | null,
  lines: [newLine()] as Line[],
})

const editable = computed(
  () =>
    canManage.value &&
    (!quote.value || quote.value.status === 'open' || quote.value.status === 'expired'),
)

// ---- Customers (remote search) ----
const customerOptions = ref<SelectOption[]>([])
const customerLoading = ref(false)
const searchCustomers = useDebounceFn(async (query: string) => {
  if (query.trim().length < 2) return
  customerLoading.value = true
  try {
    const page = await customersApi.list({ q: query.trim(), limit: 20 })
    customerOptions.value = page.data.map(customerOption)
  } catch (e) {
    notifyError(e)
  } finally {
    customerLoading.value = false
  }
}, 250)
const customerOption = (c: Customer): SelectOption => ({
  label: c.phone ? `${c.name} · ${c.phone}` : c.name,
  value: c.id,
})

// ---- Discounts ----
function toDiscount(kind: DiscountKind, value: number | null): ManualDiscount | null {
  if (kind === 'none' || !value) return null
  const amount = kind === 'percent' ? percentToBps(value) : rupeesToCents(value)
  return amount ? { type: kind, value: amount } : null
}
function fromDiscount(d: ManualDiscount | null): { kind: DiscountKind; value: number | null } {
  if (!d) return { kind: 'none', value: null }
  return { kind: d.type, value: d.type === 'percent' ? d.value / 100 : d.value / 100 }
}
const discountKinds = [
  { label: 'None', value: 'none' },
  { label: '% off', value: 'percent' },
  { label: 'Rs off', value: 'fixed' },
]

// ---- Lines ----
function taxesFor(ids: string[]): TaxInput[] {
  return taxRates.value
    .filter((t) => ids.includes(t.id))
    .sort((a, b) => (a.id < b.id ? -1 : 1))
    .map((t) => ({ rate_bps: t.rate_bps, is_inclusive: t.is_inclusive }))
}

function onPick(line: Line, v: PickedVariant | null): void {
  line.label = v?.label ?? null
  line.catalogPriceCents = v?.priceCents ?? null
  line.unitPriceCents = v?.priceCents ?? null
  line.unitType = v?.unitType ?? 'each'
  line.taxes = v ? taxesFor(v.taxRateIds) : []
  line.warrantyMonths = v?.warrantyMonths ?? null
}

const qty = (line: Line): number => roundQuantity(line.quantity ?? 0, line.unitType)

const ready = computed(
  () =>
    !!form.storeId &&
    form.lines.length > 0 &&
    form.lines.every((l) => l.variantId && qty(l) > 0 && l.unitPriceCents !== null),
)

/** Live totals with the same rules as the API (shown before saving). */
const preview = computed(() => {
  const lines = form.lines.filter((l) => l.variantId && qty(l) > 0)
  return calculateTotals(
    lines.map((l) => ({
      unit_price_cents: l.unitPriceCents ?? 0,
      quantity: qty(l).toFixed(3),
      taxes: l.taxes,
      discount: toDiscount(l.discountKind, l.discountValue),
    })),
    toDiscount(form.discountKind, form.discountValue),
    false,
  )
})
const lineTotal = (line: Line): number | null => {
  const lines = form.lines.filter((l) => l.variantId && qty(l) > 0)
  const i = lines.indexOf(line)
  return i < 0 ? null : (preview.value.lines[i]?.line_total_cents ?? null)
}

// ---- Load / save ----
function fill(q: Quotation): void {
  quote.value = q
  form.storeId = q.store_id
  form.customerId = q.customer_id
  customerOptions.value = q.customer ? [customerOption(q.customer)] : []
  form.validUntil = q.valid_until
  form.notes = q.notes ?? ''
  const d = fromDiscount(q.manual_discount)
  form.discountKind = d.kind
  form.discountValue = d.value
  form.lines = (q.lines ?? []).map((l) => {
    const ld = fromDiscount(l.manual_discount)
    return {
      key: nextKey++,
      variantId: l.variant_id,
      label: `${l.name} · ${l.sku}`,
      quantity: Number(l.quantity),
      unitPriceCents: l.unit_price_cents,
      catalogPriceCents: null,
      unitType: l.unit_type ?? 'each',
      taxes: (l.taxes ?? []).map((t) => ({ rate_bps: t.rate_bps, is_inclusive: t.is_inclusive })),
      warrantyMonths: l.warranty_months,
      discountKind: ld.kind,
      discountValue: ld.value,
    }
  })
}

onMounted(async () => {
  try {
    const [rates, q] = await Promise.all([
      listAll<TaxRate>(api, '/tax-rates'),
      props.id ? quotationsApi.get(props.id) : Promise.resolve(null),
    ])
    taxRates.value = rates
    if (q) fill(q)
  } catch (e) {
    notifyError(e)
  } finally {
    loading.value = false
  }
})
watch(
  () => props.id,
  async (id) => {
    if (id && id !== quote.value?.id) fill(await quotationsApi.get(id))
  },
)

function body(): QuotationInput {
  return {
    customer_id: form.customerId,
    valid_until: form.validUntil,
    notes: form.notes.trim() || null,
    manual_discount: toDiscount(form.discountKind, form.discountValue),
    lines: form.lines.map((l) => ({
      variant_id: l.variantId!,
      quantity: qty(l),
      unit_price_cents: l.unitPriceCents,
      manual_discount: toDiscount(l.discountKind, l.discountValue),
    })),
  }
}

async function save(thenPrint = false): Promise<void> {
  if (!form.storeId) return
  saving.value = true
  errors.clear()
  try {
    const saved = quote.value
      ? await quotationsApi.update(quote.value.id, body())
      : await quotationsApi.create({ ...body(), store_id: form.storeId })
    fill(saved)
    notifySuccess(`Quotation ${saved.number} saved`)
    if (!props.id) await router.replace({ name: 'quotation-edit', params: { id: saved.id } })
    if (thenPrint) print()
  } catch (e) {
    errors.handle(e)
  } finally {
    saving.value = false
  }
}

function print(): void {
  if (!quote.value) return
  const url = router.resolve({ name: 'quotation-print', params: { id: quote.value.id } }).href
  window.open(url, '_blank')
}

async function cancelQuote(): Promise<void> {
  if (!quote.value) return
  const ok = await confirmAction({
    title: `Cancel ${quote.value.number}?`,
    content: 'A cancelled quotation can no longer be sold or changed.',
    positiveText: 'Cancel quotation',
    negativeText: 'Keep it',
  })
  if (!ok) return
  try {
    fill(await quotationsApi.cancel(quote.value.id))
    notifySuccess('Quotation cancelled')
  } catch (e) {
    notifyError(e)
  }
}

const lineFields = computed(() =>
  form.lines.flatMap((_, i) => [
    `lines.${i}.variant_id`,
    `lines.${i}.quantity`,
    `lines.${i}.unit_price_cents`,
    `lines.${i}.manual_discount.value`,
  ]),
)
const lineError = (i: number): string | undefined =>
  [
    `lines.${i}.variant_id`,
    `lines.${i}.quantity`,
    `lines.${i}.unit_price_cents`,
    `lines.${i}.manual_discount.value`,
  ]
    .map((k) => errors.feedback(k))
    .find(Boolean) ?? undefined

const status = computed(() => (quote.value ? quotationStatus(quote.value.status) : null))
const defaultValidity = computed(() =>
  addDays(todayInColombo(), auth.tenant?.settings?.quotation_validity_days ?? 7),
)
const disablePast = (ts: number): boolean => localYmd(ts) < todayInColombo()
</script>

<template>
  <PageHeader
    :title="quote ? `Quotation ${quote.number}` : 'New quotation'"
    :subtitle="
      quote
        ? `Created ${formatDateTime(quote.created_at)}${quote.user_name ? ` by ${quote.user_name}` : ''}`
        : 'Quote prices for a customer. It can be sold at any till until it expires.'
    "
  >
    <template #actions>
      <NSpace>
        <NButton @click="router.push({ name: 'quotations' })">All quotations</NButton>
        <NButton v-if="quote" @click="print">Print / PDF</NButton>
        <NButton
          v-if="quote && editable"
          type="error"
          ghost
          data-test="cancel-quote"
          @click="cancelQuote"
          >Cancel quotation</NButton
        >
      </NSpace>
    </template>
  </PageHeader>

  <NSkeleton v-if="loading" text :repeat="6" />
  <template v-else>
    <NAlert v-if="quote && status" :type="status.alert" style="margin-bottom: 16px">
      <NTag size="small" :bordered="false" :type="status.type">{{ status.label }}</NTag>
      <span v-if="quote.status === 'converted'" style="margin-left: 8px"
        >Sold on receipt #{{ quote.receipt_no ?? '—' }} on
        {{ formatDateTime(quote.converted_at) }}.</span
      >
      <span v-else-if="quote.status === 'cancelled'" style="margin-left: 8px"
        >Cancelled {{ formatDateTime(quote.cancelled_at) }}.</span
      >
      <span v-else-if="quote.status === 'expired'" style="margin-left: 8px"
        >Expired on {{ quote.valid_until }}. Set a new “valid until” date and save to sell it.</span
      >
      <span v-else style="margin-left: 8px"
        >Valid until {{ quote.valid_until }}. Sell it at a till: Menu → Quotations.</span
      >
    </NAlert>

    <NCard>
      <FormErrors
        :messages="
          errors.unmatched([
            'store_id',
            'customer_id',
            'valid_until',
            'notes',
            'manual_discount.value',
            ...lineFields,
          ])
        "
      />
      <NForm :disabled="!editable" @submit.prevent="save()">
        <NSpace :size="16" :wrap="true">
          <NFormItem
            label="Store"
            :feedback="errors.feedback('store_id')"
            :validation-status="errors.status('store_id')"
            style="min-width: 220px"
          >
            <StoreSelect v-model="form.storeId" :disabled="!!quote" />
          </NFormItem>
          <NFormItem
            label="Customer"
            :feedback="errors.feedback('customer_id')"
            :validation-status="errors.status('customer_id')"
            style="min-width: 320px"
          >
            <NSelect
              v-model:value="form.customerId"
              :options="customerOptions"
              :loading="customerLoading"
              filterable
              remote
              clearable
              placeholder="Search by name or phone (optional)"
              @search="searchCustomers"
            />
          </NFormItem>
          <NFormItem
            label="Valid until"
            :feedback="errors.feedback('valid_until')"
            :validation-status="errors.status('valid_until')"
          >
            <NDatePicker
              v-model:formatted-value="form.validUntil"
              value-format="yyyy-MM-dd"
              type="date"
              clearable
              :is-date-disabled="disablePast"
              :placeholder="defaultValidity"
            />
          </NFormItem>
        </NSpace>

        <div class="lines">
          <div class="lines__head">
            <span class="c-item">Item</span>
            <span class="c-qty">Qty</span>
            <span class="c-price">Unit price</span>
            <span class="c-disc">Discount</span>
            <span class="c-total">Total</span>
            <span class="c-rm" />
          </div>
          <div v-for="(line, i) in form.lines" :key="line.key" class="line">
            <div class="c-item">
              <VariantPicker
                v-model="line.variantId"
                :initial-label="line.label"
                :disabled="!editable"
                @pick="onPick(line, $event)"
              />
              <div v-if="line.warrantyMonths" class="hint">
                {{ line.warrantyMonths }} months warranty
              </div>
            </div>
            <div class="c-qty">
              <NInputNumber v-model:value="line.quantity" :min="0" :show-button="false" />
            </div>
            <div class="c-price">
              <MoneyInput v-model="line.unitPriceCents" :disabled="!editable" />
              <div
                v-if="
                  line.catalogPriceCents !== null && line.unitPriceCents !== line.catalogPriceCents
                "
                class="hint"
              >
                Catalog {{ formatMoney(line.catalogPriceCents) }}
              </div>
            </div>
            <div class="c-disc">
              <NSelect
                v-model:value="line.discountKind"
                :options="discountKinds"
                size="small"
                style="width: 120px"
              />
              <NInputNumber
                v-if="line.discountKind !== 'none'"
                v-model:value="line.discountValue"
                :min="0"
                :max="line.discountKind === 'percent' ? 100 : undefined"
                :show-button="false"
                size="small"
                style="width: 90px"
              />
            </div>
            <div class="c-total">{{ formatMoney(lineTotal(line)) }}</div>
            <div class="c-rm">
              <NButton
                quaternary
                size="small"
                :disabled="form.lines.length === 1 || !editable"
                @click="form.lines.splice(i, 1)"
                >Remove</NButton
              >
            </div>
            <div v-if="lineError(i)" class="line__error">{{ lineError(i) }}</div>
          </div>
          <NButton
            v-if="editable"
            dashed
            size="small"
            data-test="add-line"
            @click="form.lines.push(newLine())"
            >+ Add item</NButton
          >
        </div>

        <div class="bottom">
          <NFormItem label="Notes for the customer" class="bottom__notes">
            <NInput
              v-model:value="form.notes"
              type="textarea"
              :maxlength="2000"
              :autosize="{ minRows: 3, maxRows: 6 }"
              placeholder="e.g. Delivery and installation within Colombo included."
            />
          </NFormItem>
          <div class="totals">
            <div class="totals__row">
              <span>Subtotal</span><span>{{ formatMoney(preview.totals.subtotal_cents) }}</span>
            </div>
            <div class="totals__row">
              <span>Discount on the whole quote</span>
              <span class="totals__disc">
                <NSelect
                  v-model:value="form.discountKind"
                  :options="discountKinds"
                  size="small"
                  style="width: 120px"
                />
                <NInputNumber
                  v-if="form.discountKind !== 'none'"
                  v-model:value="form.discountValue"
                  :min="0"
                  :max="form.discountKind === 'percent' ? 100 : undefined"
                  :show-button="false"
                  size="small"
                  style="width: 90px"
                />
              </span>
            </div>
            <div v-if="preview.totals.discount_cents" class="totals__row">
              <span>Total discounts</span
              ><span>−{{ formatMoney(preview.totals.discount_cents) }}</span>
            </div>
            <div class="totals__row">
              <span>Tax</span><span>{{ formatMoney(preview.totals.tax_cents) }}</span>
            </div>
            <div class="totals__row totals__grand">
              <span>Total</span><span>{{ formatMoney(preview.totals.total_cents) }}</span>
            </div>
          </div>
        </div>

        <NSpace v-if="editable" justify="end">
          <NButton :loading="saving" :disabled="!ready" @click="save(true)">Save and print</NButton>
          <NButton type="primary" attr-type="submit" :loading="saving" :disabled="!ready"
            >Save quotation</NButton
          >
        </NSpace>
      </NForm>
    </NCard>
  </template>
</template>

<style scoped>
.lines {
  margin: 8px 0 16px;
}
.lines__head,
.line {
  display: grid;
  grid-template-columns: minmax(240px, 1fr) 90px 150px 220px 130px 80px;
  gap: 10px;
  align-items: start;
}
.lines__head {
  font-size: 12px;
  color: #6b7280;
  margin-bottom: 6px;
}
.line {
  margin-bottom: 10px;
}
.c-disc {
  display: flex;
  gap: 6px;
}
.c-total {
  text-align: right;
  padding-top: 6px;
  font-variant-numeric: tabular-nums;
}
.line__error {
  grid-column: 1 / -1;
  color: #d03050;
  font-size: 12px;
}
.hint {
  font-size: 12px;
  color: #6b7280;
  margin-top: 2px;
}
.bottom {
  display: flex;
  flex-wrap: wrap;
  gap: 24px;
  justify-content: space-between;
}
.bottom__notes {
  flex: 1 1 320px;
}
.totals {
  flex: 0 1 380px;
  font-variant-numeric: tabular-nums;
}
.totals__row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 4px 0;
  gap: 12px;
}
.totals__disc {
  display: flex;
  gap: 6px;
}
.totals__grand {
  font-weight: 700;
  font-size: 16px;
  border-top: 1px solid #e5e7eb;
  margin-top: 4px;
  padding-top: 8px;
}
@media (max-width: 900px) {
  .lines__head {
    display: none;
  }
  .line {
    grid-template-columns: 1fr 1fr;
  }
  .c-item {
    grid-column: 1 / -1;
  }
}
</style>
