<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import {
  NAlert,
  NButton,
  NCard,
  NDescriptions,
  NDescriptionsItem,
  NForm,
  NFormItem,
  NGi,
  NGrid,
  NInput,
  NInputNumber,
  NSkeleton,
  NSpace,
  NSwitch,
  NTag,
} from 'naive-ui'
import { tenantApi } from '@/api/endpoints'
import type { Tenant } from '@/api/types'
import FormErrors from '@/components/FormErrors.vue'
import PageHeader from '@/components/PageHeader.vue'
import { useFormErrors } from '@/composables/useFormErrors'
import { businessTypeLabel } from '@/lib/businessTypes'
import { formatDate } from '@/lib/dates'
import { useAuthStore } from '@/stores/auth'
import { notifyError, notifySuccess } from '@/ui/feedback'

const auth = useAuthStore()
const canManage = computed(() => auth.can('tenant.manage'))
const weighedGoods = computed(() => auth.hasFeature('weighed_goods'))
const quotations = computed(() => auth.hasFeature('quotations'))
const repairs = computed(() => auth.hasFeature('repairs'))
const tenant = ref<Tenant | null>(null)
const saving = ref(false)
const errors = useFormErrors()

const form = reactive({
  name: '',
  receipt_footer: '',
  vat_registration_no: '',
  prices_include_tax: true,
  default_allow_negative_stock: true,
  quotation_validity_days: 7 as number | null,
  quotation_terms: '',
  repair_warranty_days: 30 as number | null,
  repair_terms: '',
  weight: { enabled: true, prefix: '2', item_code_digits: 6, weight_digits: 5, divisor: 1000 },
})

function fill(t: Tenant): void {
  form.name = t.name
  form.receipt_footer = t.settings.receipt_footer ?? ''
  form.vat_registration_no = t.settings.vat_registration_no ?? ''
  form.prices_include_tax = t.settings.prices_include_tax
  form.default_allow_negative_stock = t.settings.default_allow_negative_stock
  form.quotation_validity_days = t.settings.quotation_validity_days ?? 7
  form.quotation_terms = t.settings.quotation_terms ?? ''
  form.repair_warranty_days = t.settings.repair_warranty_days ?? 30
  form.repair_terms = t.settings.repair_terms ?? ''
  Object.assign(form.weight, t.settings.weight_barcode)
}

onMounted(async () => {
  try {
    tenant.value = await tenantApi.get()
    fill(tenant.value)
  } catch (e) {
    notifyError(e)
  }
})

// EAN-13 = prefix + item code + weight + 1 check digit.
const layoutLength = computed(
  () => form.weight.prefix.length + form.weight.item_code_digits + form.weight.weight_digits + 1,
)
const layoutExample = computed(() => {
  const w = form.weight
  return `${w.prefix}${'I'.repeat(w.item_code_digits)}${'W'.repeat(w.weight_digits)}C`
})

async function save(): Promise<void> {
  saving.value = true
  try {
    tenant.value = await tenantApi.update({
      name: form.name.trim(),
      settings: {
        receipt_footer: form.receipt_footer.trim() || null,
        vat_registration_no: form.vat_registration_no.trim() || null,
        prices_include_tax: form.prices_include_tax,
        default_allow_negative_stock: form.default_allow_negative_stock,
        // Only sent when the business sells weighed goods (otherwise the section is hidden).
        ...(weighedGoods.value ? { weight_barcode: { ...form.weight } } : {}),
        ...(quotations.value
          ? {
              quotation_validity_days: Math.round(form.quotation_validity_days ?? 7),
              quotation_terms: form.quotation_terms.trim() || null,
            }
          : {}),
        ...(repairs.value
          ? {
              repair_warranty_days: Math.round(form.repair_warranty_days ?? 0),
              repair_terms: form.repair_terms.trim() || null,
            }
          : {}),
      },
    })
    fill(tenant.value)
    await auth.fetchMe()
    notifySuccess('Settings saved')
  } catch (e) {
    errors.handle(e)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <PageHeader title="Settings" subtitle="Business details and how the tills behave." />
  <NSkeleton v-if="!tenant" text :repeat="6" />

  <NGrid v-else cols="1 l:3" responsive="screen" :x-gap="16" :y-gap="16">
    <NGi span="1 l:2">
      <NCard title="Business">
        <FormErrors
          :messages="
            errors.unmatched([
              'name',
              'settings.receipt_footer',
              'settings.vat_registration_no',
              'settings.quotation_validity_days',
              'settings.quotation_terms',
              'settings.repair_warranty_days',
              'settings.repair_terms',
            ])
          "
        />
        <NForm :disabled="!canManage" @submit.prevent="save">
          <NFormItem
            label="Business name"
            :feedback="errors.feedback('name')"
            :validation-status="errors.status('name')"
            ><NInput v-model:value="form.name"
          /></NFormItem>
          <NFormItem
            label="Receipt footer"
            :feedback="
              errors.feedback('settings.receipt_footer') ??
              'Printed on every receipt unless a store sets its own.'
            "
          >
            <NInput
              v-model:value="form.receipt_footer"
              type="textarea"
              placeholder="e.g. Thank you, come again!"
              :autosize="{ minRows: 2, maxRows: 4 }"
            />
          </NFormItem>
          <NFormItem
            label="VAT registration number"
            :feedback="
              errors.feedback('settings.vat_registration_no') ??
              'When set, receipts print as tax invoices showing this number.'
            "
            :validation-status="errors.status('settings.vat_registration_no')"
          >
            <NInput
              v-model:value="form.vat_registration_no"
              :maxlength="32"
              placeholder="e.g. 123456789-7000"
            />
          </NFormItem>
          <NFormItem
            label="Prices include tax"
            feedback="How prices are entered and shown. Each tax rate's own setting decides how it is calculated."
          >
            <NSwitch v-model:value="form.prices_include_tax" />
          </NFormItem>
          <NFormItem label="New stores allow selling below zero stock">
            <NSwitch v-model:value="form.default_allow_negative_stock" />
          </NFormItem>

          <template v-if="quotations">
            <h3 class="section-title">Quotations</h3>
            <NFormItem
              label="Quotes are valid for (days)"
              :feedback="
                errors.feedback('settings.quotation_validity_days') ??
                'The default validity of a new quote; each quote can change it.'
              "
              :validation-status="errors.status('settings.quotation_validity_days')"
            >
              <NInputNumber
                v-model:value="form.quotation_validity_days"
                :min="1"
                :max="365"
                style="width: 160px"
              />
            </NFormItem>
            <NFormItem
              label="Terms and conditions"
              :feedback="
                errors.feedback('settings.quotation_terms') ??
                'Printed at the bottom of every quotation (payment terms, delivery, bank details).'
              "
              :validation-status="errors.status('settings.quotation_terms')"
            >
              <NInput
                v-model:value="form.quotation_terms"
                type="textarea"
                :autosize="{ minRows: 3, maxRows: 8 }"
                :maxlength="2000"
              />
            </NFormItem>
          </template>

          <template v-if="repairs">
            <h3 class="section-title">Repairs</h3>
            <NFormItem
              label="Warranty on repairs (days)"
              :feedback="
                errors.feedback('settings.repair_warranty_days') ??
                'Default for new jobs, printed on the collection receipt. 0 for none.'
              "
              :validation-status="errors.status('settings.repair_warranty_days')"
            >
              <NInputNumber
                v-model:value="form.repair_warranty_days"
                :min="0"
                :max="730"
                style="width: 160px"
              />
            </NFormItem>
            <NFormItem
              label="Job ticket terms"
              :feedback="
                errors.feedback('settings.repair_terms') ??
                'Printed on job tickets (data loss, uncollected devices, collection).'
              "
              :validation-status="errors.status('settings.repair_terms')"
            >
              <NInput
                v-model:value="form.repair_terms"
                type="textarea"
                :autosize="{ minRows: 3, maxRows: 8 }"
                :maxlength="2000"
              />
            </NFormItem>
          </template>

          <template v-if="weighedGoods">
            <h3 class="section-title">Scale barcodes (weighed items)</h3>
            <p class="muted" style="margin-top: 0">
              For EAN-13 labels printed by a scale: prefix, item code, weight in grams and a check
              digit. The item code is looked up as an item's barcode.
            </p>
            <NFormItem label="Read weight from scale barcodes"
              ><NSwitch v-model:value="form.weight.enabled"
            /></NFormItem>
            <NGrid cols="2 m:4" responsive="screen" :x-gap="12">
              <NGi
                ><NFormItem label="Prefix"
                  ><NInput
                    v-model:value="form.weight.prefix"
                    :maxlength="2"
                    :allow-input="(v: string) => /^\d*$/.test(v)" /></NFormItem
              ></NGi>
              <NGi
                ><NFormItem label="Item code digits"
                  ><NInputNumber
                    v-model:value="form.weight.item_code_digits"
                    :min="4"
                    :max="6" /></NFormItem
              ></NGi>
              <NGi
                ><NFormItem label="Weight digits"
                  ><NInputNumber
                    v-model:value="form.weight.weight_digits"
                    :min="4"
                    :max="6" /></NFormItem
              ></NGi>
              <NGi
                ><NFormItem label="Weight divisor"
                  ><NInputNumber
                    v-model:value="form.weight.divisor"
                    :min="1"
                    :max="1000" /></NFormItem
              ></NGi>
            </NGrid>
            <NAlert :type="layoutLength === 13 ? 'default' : 'error'" style="margin-bottom: 16px">
              Layout: <code>{{ layoutExample }}</code> ({{ layoutLength }} digits{{
                layoutLength === 13 ? '' : ' — must total 13'
              }})
            </NAlert>
          </template>

          <NSpace v-if="canManage" justify="end">
            <NButton
              type="primary"
              attr-type="submit"
              :loading="saving"
              :disabled="!form.name.trim() || (weighedGoods && layoutLength !== 13)"
              >Save settings</NButton
            >
          </NSpace>
        </NForm>
      </NCard>
    </NGi>

    <NGi>
      <NCard title="Plan">
        <NDescriptions :column="1" label-placement="left" size="small">
          <NDescriptionsItem label="Status">
            <NTag
              size="small"
              :bordered="false"
              :type="
                tenant.effective_status === 'active'
                  ? 'success'
                  : tenant.effective_status === 'trial'
                    ? 'info'
                    : 'warning'
              "
            >
              {{ tenant.effective_status }}
            </NTag>
          </NDescriptionsItem>
          <NDescriptionsItem label="Business type">{{
            businessTypeLabel(tenant.business_type)
          }}</NDescriptionsItem>
          <NDescriptionsItem v-if="tenant.trial_ends_at" label="Trial ends">{{
            formatDate(tenant.trial_ends_at)
          }}</NDescriptionsItem>
          <NDescriptionsItem label="Paid until">{{
            formatDate(tenant.paid_until)
          }}</NDescriptionsItem>
          <NDescriptionsItem label="Stores"
            >{{ tenant.usage?.stores ?? '—' }} of {{ tenant.max_stores }}</NDescriptionsItem
          >
          <NDescriptionsItem label="Devices"
            >{{ tenant.usage?.devices ?? '—' }} of {{ tenant.max_devices }}</NDescriptionsItem
          >
          <NDescriptionsItem label="Owner email">{{ tenant.owner_email }}</NDescriptionsItem>
        </NDescriptions>
      </NCard>
    </NGi>
  </NGrid>
</template>

<style scoped>
.section-title {
  margin: 8px 0 4px;
  font-size: 15px;
  font-weight: 600;
}
</style>
