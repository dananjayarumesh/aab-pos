<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import {
  NButton,
  NCard,
  NCheckbox,
  NDescriptions,
  NDescriptionsItem,
  NInputNumber,
  NModal,
  NSkeleton,
  NSpace,
  NTable,
  NTag,
} from 'naive-ui'
import { transfersApi } from '@/api/endpoints'
import type { StockTransfer } from '@/api/types'
import FormErrors from '@/components/FormErrors.vue'
import PageHeader from '@/components/PageHeader.vue'
import { useFormErrors } from '@/composables/useFormErrors'
import { formatDateTime } from '@/lib/dates'
import { formatMoney, formatQuantity } from '@/lib/money'
import { TRANSFER_STATUS } from '@/lib/transfers'
import { useAuthStore } from '@/stores/auth'
import { confirmAction, notifyError, notifySuccess } from '@/ui/feedback'

/** One transfer: what was sent and received; the receiving store receives it here. */
const props = defineProps<{ id: string }>()
const auth = useAuthStore()
const router = useRouter()
const transfer = ref<StockTransfer | null>(null)
const loading = ref(true)
const inTransit = computed(
  () => transfer.value?.status === 'in_transit' && auth.can('stock.manage'),
)
const mine = (storeId: string | undefined) => !!storeId && auth.stores.some((s) => s.id === storeId)
const canReceive = computed(() => inTransit.value && mine(transfer.value?.to_store_id))
const canCancel = computed(() => inTransit.value && mine(transfer.value?.from_store_id))

onMounted(async () => {
  try {
    transfer.value = await transfersApi.get(props.id)
  } catch (e) {
    notifyError(e)
  } finally {
    loading.value = false
  }
})

// ---- Receiving ----
interface Arrival {
  lineId: string
  name: string
  sent: string
  serials: string[]
  quantity: number | null
  arrived: Record<string, boolean>
}
const showReceive = ref(false)
const arrivals = ref<Arrival[]>([])
const receiving = ref(false)
const errors = useFormErrors()
function openReceive(): void {
  arrivals.value = (transfer.value?.lines ?? []).map((l) => ({
    lineId: l.id,
    name: l.name ?? '',
    sent: l.quantity,
    serials: l.serials,
    quantity: Number(l.quantity),
    arrived: Object.fromEntries(l.serials.map((s) => [s, true])),
  }))
  errors.clear()
  showReceive.value = true
}
const arrivedQty = (a: Arrival) =>
  a.serials.length ? a.serials.filter((s) => a.arrived[s]).length : (a.quantity ?? 0)
const short = computed(() => arrivals.value.some((a) => arrivedQty(a) < Number(a.sent)))
async function receive(): Promise<void> {
  if (!transfer.value) return
  receiving.value = true
  errors.clear()
  try {
    transfer.value = await transfersApi.receive(
      transfer.value.id,
      arrivals.value.map((a) =>
        a.serials.length
          ? { line_id: a.lineId, serials: a.serials.filter((s) => a.arrived[s]) }
          : { line_id: a.lineId, quantity: a.quantity ?? 0 },
      ),
    )
    showReceive.value = false
    notifySuccess('Transfer received into stock')
  } catch (e) {
    errors.handle(e)
  } finally {
    receiving.value = false
  }
}

async function cancel(): Promise<void> {
  if (!transfer.value) return
  if (
    !(await confirmAction({
      title: `Cancel ${transfer.value.number}?`,
      content: 'Everything goes back into stock at the sending store.',
      positiveText: 'Cancel transfer',
      negativeText: 'Back',
    }))
  )
    return
  try {
    transfer.value = await transfersApi.cancel(transfer.value.id)
  } catch (e) {
    notifyError(e)
  }
}
const lost = (l: { quantity: string; received_quantity: string | null }) =>
  l.received_quantity !== null && Number(l.received_quantity) < Number(l.quantity)
</script>

<template>
  <PageHeader
    :title="transfer ? `Transfer ${transfer.number}` : 'Transfer'"
    :subtitle="transfer ? `${transfer.from_store_name} → ${transfer.to_store_name}` : ''"
  >
    <template #actions>
      <NSpace>
        <NButton @click="router.push({ name: 'transfers' })">All transfers</NButton>
        <NButton v-if="canCancel" type="error" ghost @click="cancel">Cancel transfer</NButton>
        <NButton v-if="canReceive" type="primary" data-test="tr-receive" @click="openReceive"
          >Receive</NButton
        >
      </NSpace>
    </template>
  </PageHeader>
  <NSkeleton v-if="loading" text :repeat="6" />
  <template v-else-if="transfer">
    <NCard style="margin-bottom: 16px">
      <NDescriptions :column="3" label-placement="top">
        <NDescriptionsItem label="Status">
          <NTag
            :bordered="false"
            :type="TRANSFER_STATUS[transfer.status].type"
            data-test="tr-status"
            >{{ TRANSFER_STATUS[transfer.status].label }}</NTag
          >
        </NDescriptionsItem>
        <NDescriptionsItem label="Sent"
          >{{ formatDateTime(transfer.created_at) }} ·
          {{ transfer.sent_by_name ?? '—' }}</NDescriptionsItem
        >
        <NDescriptionsItem label="Received">
          {{
            transfer.received_at
              ? `${formatDateTime(transfer.received_at)} · ${transfer.received_by_name ?? ''}`
              : '—'
          }}
        </NDescriptionsItem>
        <NDescriptionsItem v-if="transfer.note" label="Note">{{ transfer.note }}</NDescriptionsItem>
      </NDescriptions>
    </NCard>
    <NCard>
      <NTable :bordered="false" size="small">
        <thead>
          <tr>
            <th>Item</th>
            <th class="r">Sent</th>
            <th class="r">Received</th>
            <th class="r">Value at cost</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="l in transfer.lines" :key="l.id">
            <td>
              <div>
                {{ l.name }} <span class="muted">· {{ l.sku }}</span>
              </div>
              <div v-if="l.serials.length" class="muted small">
                <span
                  v-for="s in l.serials"
                  :key="s"
                  :class="{ lostSerial: l.received_serials && !l.received_serials.includes(s) }"
                  >{{ s }}
                </span>
              </div>
            </td>
            <td class="r">{{ formatQuantity(l.quantity) }}</td>
            <td class="r" :class="{ lost: lost(l) }">
              {{ l.received_quantity === null ? '—' : formatQuantity(l.received_quantity) }}
              <span v-if="lost(l)">
                ({{
                  formatQuantity(String(Number(l.quantity) - Number(l.received_quantity)))
                }}
                lost)</span
              >
            </td>
            <td class="r">{{ l.value_cents === null ? '—' : formatMoney(l.value_cents) }}</td>
          </tr>
        </tbody>
      </NTable>
    </NCard>
  </template>

  <NModal
    v-model:show="showReceive"
    preset="card"
    title="Receive transfer"
    style="max-width: 640px"
  >
    <FormErrors :messages="errors.unmatched([])" />
    <p class="muted" style="margin-top: 0">
      Check what arrived. Anything missing is recorded as lost in transit.
    </p>
    <div v-for="(a, n) in arrivals" :key="a.lineId" class="arr">
      <div class="arr__name">
        {{ a.name }} <span class="muted">· {{ formatQuantity(a.sent) }} sent</span>
      </div>
      <NSpace v-if="a.serials.length">
        <NCheckbox v-for="s in a.serials" :key="s" v-model:checked="a.arrived[s]">{{
          s
        }}</NCheckbox>
      </NSpace>
      <NInputNumber
        v-else
        v-model:value="a.quantity"
        :min="0"
        :max="Number(a.sent)"
        :show-button="false"
        style="width: 140px"
        :data-test="`arr-qty-${n}`"
      />
    </div>
    <p v-if="short" class="warn">Less than was sent: the difference will be recorded as lost.</p>
    <NSpace justify="end" style="margin-top: 16px">
      <NButton @click="showReceive = false">Back</NButton>
      <NButton type="primary" :loading="receiving" data-test="arr-save" @click="receive"
        >Receive into stock</NButton
      >
    </NSpace>
  </NModal>
</template>

<style scoped>
.r {
  text-align: right;
}
.small {
  font-size: 12px;
}
.lost,
.warn {
  color: #d03050;
}
.lostSerial {
  text-decoration: line-through;
  color: #d03050;
}
.arr {
  padding: 10px 0;
  border-bottom: 1px solid #f3f4f6;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.arr__name {
  font-weight: 600;
}
</style>
