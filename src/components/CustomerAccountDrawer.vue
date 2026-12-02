<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import {
  NButton,
  NDataTable,
  NDrawer,
  NDrawerContent,
  NForm,
  NFormItem,
  NInput,
  NRadioButton,
  NRadioGroup,
  NSpace,
  NStatistic,
  type DataTableColumns,
} from 'naive-ui'
import { customersApi } from '@/api/endpoints'
import type { AccountEntry, Customer } from '@/api/types'
import FormErrors from '@/components/FormErrors.vue'
import MoneyInput from '@/components/MoneyInput.vue'
import { useFormErrors } from '@/composables/useFormErrors'
import { formatDateTime } from '@/lib/dates'
import { formatMoney } from '@/lib/money'
import { notifyError, notifySuccess } from '@/ui/feedback'

/** A customer's account: what they owe, the history, and recording a payment. */
const props = defineProps<{ customer: Customer | null; canRecord: boolean }>()
const emit = defineEmits<{ close: []; changed: [] }>()

const balance = ref(0)
const entries = ref<AccountEntry[]>([])
const nextCursor = ref<string | null>(null)
const loading = ref(false)

async function load(more = false): Promise<void> {
  if (!props.customer) return
  loading.value = true
  try {
    const page = await customersApi.account(props.customer.id, more ? nextCursor.value : null)
    balance.value = page.data.balance_cents
    entries.value = more ? [...entries.value, ...page.data.entries] : page.data.entries
    nextCursor.value = page.meta.next_cursor
  } catch (e) {
    notifyError(e)
  } finally {
    loading.value = false
  }
}

watch(
  () => props.customer?.id,
  (id) => {
    entries.value = []
    showPayment.value = false
    if (id) void load()
  },
)

const TYPE_LABEL = { sale: 'Sale on account', payment: 'Payment', refund: 'Refund to account' }
const METHOD_LABEL = { cash: 'cash', card: 'card', other: 'other' }

const columns: DataTableColumns<AccountEntry> = [
  { title: 'Date', key: 'created_at', render: (r) => formatDateTime(r.created_at) },
  {
    title: 'Entry',
    key: 'type',
    render: (r) =>
      [
        TYPE_LABEL[r.type],
        r.receipt_no ? `#${r.receipt_no}` : null,
        r.method ? `(${METHOD_LABEL[r.method]}${r.reference ? ` ${r.reference}` : ''})` : null,
      ]
        .filter(Boolean)
        .join(' '),
  },
  {
    title: 'Amount',
    key: 'amount_cents',
    align: 'right',
    render: (r) => (r.amount_cents > 0 ? '+' : '−') + formatMoney(Math.abs(r.amount_cents)),
  },
  {
    title: 'Owed after',
    key: 'balance_after_cents',
    align: 'right',
    render: (r) => formatMoney(r.balance_after_cents),
  },
]

// ---- Record a payment ----
const showPayment = ref(false)
const payment = reactive({
  amount_cents: null as number | null,
  method: 'cash' as 'cash' | 'card' | 'other',
  reference: '',
  note: '',
})
const saving = ref(false)
const errors = useFormErrors()
const canPay = computed(() => props.canRecord && balance.value > 0)

function startPayment(): void {
  Object.assign(payment, { amount_cents: balance.value, method: 'cash', reference: '', note: '' })
  errors.clear()
  showPayment.value = true
}

async function savePayment(): Promise<void> {
  if (!props.customer || !payment.amount_cents) return
  saving.value = true
  errors.clear()
  try {
    await customersApi.recordPayment(props.customer.id, {
      amount_cents: payment.amount_cents,
      method: payment.method,
      reference: payment.reference.trim() || null,
      note: payment.note.trim() || null,
    })
    notifySuccess('Payment recorded')
    showPayment.value = false
    await load()
    emit('changed')
  } catch (e) {
    errors.handle(e)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <NDrawer :show="!!customer" :width="620" @update:show="(v: boolean) => !v && emit('close')">
    <NDrawerContent v-if="customer" :title="`${customer.name} · account`" closable>
      <NSpace justify="space-between" align="center" style="margin-bottom: 16px">
        <NStatistic :label="balance < 0 ? 'In credit' : 'Owes'">
          <span :class="{ owes: balance > 0 }">{{ formatMoney(Math.abs(balance)) }}</span>
        </NStatistic>
        <NButton v-if="canPay && !showPayment" type="primary" @click="startPayment"
          >Record payment</NButton
        >
      </NSpace>

      <NForm v-if="showPayment" class="payment" @submit.prevent="savePayment">
        <FormErrors :messages="errors.unmatched(['amount_cents', 'method', 'reference', 'note'])" />
        <NSpace :size="16" :wrap="true">
          <NFormItem
            label="Amount"
            :feedback="errors.feedback('amount_cents')"
            :validation-status="errors.status('amount_cents')"
            style="width: 180px"
          >
            <MoneyInput v-model="payment.amount_cents" />
          </NFormItem>
          <NFormItem label="Paid by">
            <NRadioGroup v-model:value="payment.method">
              <NRadioButton value="cash">Cash</NRadioButton>
              <NRadioButton value="card">Card</NRadioButton>
              <NRadioButton value="other">Other</NRadioButton>
            </NRadioGroup>
          </NFormItem>
        </NSpace>
        <NFormItem label="Reference (optional)">
          <NInput v-model:value="payment.reference" placeholder="e.g. cheque or transfer number" />
        </NFormItem>
        <p class="muted" style="margin-top: 0">
          Payments recorded here are not part of any till's cash count.
        </p>
        <NSpace justify="end">
          <NButton @click="showPayment = false">Cancel</NButton>
          <NButton
            type="primary"
            attr-type="submit"
            :loading="saving"
            :disabled="!payment.amount_cents"
            >Save payment</NButton
          >
        </NSpace>
      </NForm>

      <NDataTable
        :columns="columns"
        :data="entries"
        :loading="loading"
        :bordered="false"
        size="small"
      />
      <NButton
        v-if="nextCursor"
        size="small"
        style="margin-top: 12px"
        :loading="loading"
        @click="load(true)"
        >Load older entries</NButton
      >
    </NDrawerContent>
  </NDrawer>
</template>

<style scoped>
.owes {
  color: #b45309;
}
.payment {
  padding: 16px;
  margin-bottom: 16px;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
}
</style>
