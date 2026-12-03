<script setup lang="ts">
import { computed, h, onMounted, ref } from 'vue'
import { refDebounced } from '@vueuse/core'
import {
  NButton,
  NCard,
  NDataTable,
  NDrawer,
  NDrawerContent,
  NInput,
  NSelect,
  NSpace,
  NTag,
  NTimeline,
  NTimelineItem,
  type DataTableColumns,
} from 'naive-ui'
import { vouchersApi } from '@/api/endpoints'
import type { Voucher, VoucherState } from '@/api/types'
import CursorPager from '@/components/CursorPager.vue'
import PageHeader from '@/components/PageHeader.vue'
import { useCursorList } from '@/composables/useCursorList'
import { formatDate, formatDateTime } from '@/lib/dates'
import { formatMoney } from '@/lib/money'
import { useAuthStore } from '@/stores/auth'
import { confirmAction, notifyError, notifySuccess } from '@/ui/feedback'

/** Gift vouchers and store credit: find one, see its history, cancel what's left. */
const auth = useAuthStore()
/** Exchanges without gift vouchers (electronics): only store credit is listed here. */
const giftVouchers = computed(() => auth.hasFeature('vouchers'))
const canVoid = computed(() => auth.can('customers.delete'))
const search = ref('')
const q = refDebounced(search, 300)
const state = ref<VoucherState | null>('active')
const list = useCursorList<Voucher>(vouchersApi.list, () => ({
  q: q.value.trim(),
  state: state.value,
}))
onMounted(() => list.load())

const STATES: Record<
  VoucherState,
  { label: string; type: 'success' | 'default' | 'warning' | 'error' }
> = {
  active: { label: 'Active', type: 'success' },
  used: { label: 'Used', type: 'default' },
  expired: { label: 'Expired', type: 'warning' },
  void: { label: 'Cancelled', type: 'error' },
}
const KINDS = { gift: 'Gift voucher', credit: 'Store credit', exchange: 'Exchange credit' }
const TX = { issued: 'Issued', sold: 'Sold', redeemed: 'Spent', voided: 'Cancelled' }
const stateOptions = (Object.keys(STATES) as VoucherState[]).map((s) => ({
  label: STATES[s].label,
  value: s,
}))

const columns: DataTableColumns<Voucher> = [
  { title: 'Code', key: 'code', render: (v) => h('code', v.formatted_code) },
  { title: 'Type', key: 'kind', render: (v) => KINDS[v.kind] },
  { title: 'Customer', key: 'customer', render: (v) => v.customer?.name ?? '—' },
  { title: 'Issued', key: 'created_at', render: (v) => formatDate(v.created_at) },
  { title: 'Valid until', key: 'expires_on', render: (v) => v.expires_on ?? 'No expiry' },
  {
    title: 'Status',
    key: 'state',
    render: (v) =>
      h(
        NTag,
        { size: 'small', bordered: false, type: STATES[v.state].type },
        () => STATES[v.state].label,
      ),
  },
  {
    title: 'Balance',
    key: 'balance_cents',
    align: 'right',
    render: (v) =>
      h('div', [
        h('div', formatMoney(v.balance_cents)),
        h(
          'div',
          { class: 'muted', style: 'font-size: 12px' },
          `of ${formatMoney(v.initial_cents)}`,
        ),
      ]),
  },
]

const open = ref<Voucher | null>(null)
async function show(v: Voucher): Promise<void> {
  try {
    open.value = await vouchersApi.get(v.id)
  } catch (e) {
    notifyError(e)
  }
}
async function cancel(): Promise<void> {
  if (!open.value) return
  const ok = await confirmAction({
    title: `Cancel voucher ${open.value.formatted_code}?`,
    content: `The ${formatMoney(open.value.balance_cents)} left on it can no longer be spent.`,
    positiveText: 'Cancel voucher',
    negativeText: 'Keep it',
  })
  if (!ok) return
  try {
    open.value = await vouchersApi.void(open.value.id, 'Cancelled in the back office')
    notifySuccess('Voucher cancelled')
    await list.reload()
  } catch (e) {
    notifyError(e)
  }
}
const rowProps = (v: Voucher) => ({ style: 'cursor: pointer', onClick: () => show(v) })
</script>

<template>
  <PageHeader
    :title="giftVouchers ? 'Vouchers' : 'Store credit'"
    :subtitle="
      giftVouchers
        ? 'Gift vouchers sold and store credit given at the tills.'
        : 'Store credit given for returns and exchanges at the tills.'
    "
  />
  <NCard>
    <div class="toolbar">
      <NInput
        v-model:value="search"
        clearable
        placeholder="Voucher code or customer"
        class="toolbar__search"
      />
      <NSelect
        v-model:value="state"
        :options="stateOptions"
        clearable
        placeholder="Any status"
        style="width: 180px"
      />
    </div>
    <NDataTable
      :columns="columns"
      :data="list.rows.value"
      :loading="list.loading.value"
      :row-props="rowProps"
      :bordered="false"
      data-test="vouchers-table"
    />
    <CursorPager
      :has-prev="!!list.prevCursor.value"
      :has-next="!!list.nextCursor.value"
      :loading="list.loading.value"
      @prev="list.prev"
      @next="list.next"
    />
  </NCard>

  <NDrawer :show="!!open" :width="440" @update:show="(v: boolean) => !v && (open = null)">
    <NDrawerContent v-if="open" :title="`Voucher ${open.formatted_code}`" closable>
      <p style="margin-top: 0">
        {{ KINDS[open.kind] }} ·
        <NTag size="small" :bordered="false" :type="STATES[open.state].type">{{
          STATES[open.state].label
        }}</NTag>
      </p>
      <div class="balance">{{ formatMoney(open.balance_cents) }}</div>
      <p class="muted">
        of {{ formatMoney(open.initial_cents) }} · valid until {{ open.expires_on ?? 'no expiry' }}
        <template v-if="open.customer"> · {{ open.customer.name }}</template>
      </p>
      <NTimeline>
        <NTimelineItem
          v-for="(t, i) in [...(open.transactions ?? [])].reverse()"
          :key="i"
          :title="`${TX[t.type]} ${formatMoney(Math.abs(t.amount_cents))}`"
          :content="
            [t.receipt_no ? `Receipt #${t.receipt_no}` : '', t.method ?? '', t.reference ?? '']
              .filter(Boolean)
              .join(' · ') || undefined
          "
          :time="`${formatDateTime(t.created_at)}${t.user ? ' · ' + t.user : ''} · balance ${formatMoney(t.balance_after_cents)}`"
        />
      </NTimeline>
      <template #footer>
        <NSpace justify="end">
          <NButton
            v-if="canVoid && open.state !== 'void' && open.balance_cents > 0"
            type="error"
            ghost
            data-test="void-voucher"
            @click="cancel"
            >Cancel voucher</NButton
          >
        </NSpace>
      </template>
    </NDrawerContent>
  </NDrawer>
</template>

<style scoped>
.balance {
  font-size: 36px;
  font-weight: 700;
}
</style>
