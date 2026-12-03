<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { kitchenApi } from '@/api/endpoints'
import type { KitchenTicket } from '@/api/types'
import { safeStorage } from '@/lib/storage'
import { useAuthStore } from '@/stores/auth'

/**
 * The kitchen display: full screen, for a tablet or screen in the kitchen or bar. Tickets move
 * New → Preparing → Ready → Done with a tap; new tickets beep, and late ones turn red.
 */
const auth = useAuthStore()
const router = useRouter()

const KEY = 'aab_pos.kitchen'
const saved =
  safeStorage.get<{ store?: string; station?: string | null; sound?: boolean }>(KEY) ?? {}
const storeId = ref<string | null>(saved.store ?? auth.stores[0]?.id ?? null)
const station = ref<string | null>(saved.station ?? null)
const tickets = ref<KitchenTicket[]>([])
const stations = ref<string[]>([])
const error = ref<string | null>(null)
const now = ref(Date.now())
const sound = ref(saved.sound !== false)
let seen = new Set<string>()
let first = true

// The screen remembers its store, station and sound on this device.
watch([storeId, station, sound], () =>
  safeStorage.set(KEY, { store: storeId.value, station: station.value, sound: sound.value }),
)

function beep(): void {
  if (!sound.value) return
  try {
    const ctx = new AudioContext()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.frequency.value = 880
    gain.gain.value = 0.2
    osc.connect(gain).connect(ctx.destination)
    osc.start()
    osc.stop(ctx.currentTime + 0.35)
  } catch {
    // No audio (e.g. not allowed yet): the screen still updates.
  }
}

async function load(): Promise<void> {
  if (!storeId.value) return
  try {
    const res = await kitchenApi.tickets(storeId.value, station.value || null)
    stations.value = res.meta.stations
    const fresh = res.data.filter((t) => !seen.has(t.id))
    if (!first && fresh.some((t) => t.status === 'new')) beep()
    seen = new Set(res.data.map((t) => t.id))
    first = false
    tickets.value = res.data
    error.value = null
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Cannot reach the server.'
  }
}

let poll: ReturnType<typeof setInterval> | undefined
let clock: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  void load()
  poll = setInterval(load, 4000)
  clock = setInterval(() => (now.value = Date.now()), 15000)
})
onUnmounted(() => {
  clearInterval(poll)
  clearInterval(clock)
})
watch([storeId, station], () => {
  first = true
  void load()
})

const columns = computed(() => [
  { status: 'new' as const, title: 'New', list: tickets.value.filter((t) => t.status === 'new') },
  {
    status: 'preparing' as const,
    title: 'Preparing',
    list: tickets.value.filter((t) => t.status === 'preparing'),
  },
  {
    status: 'ready' as const,
    title: 'Ready',
    list: tickets.value.filter((t) => t.status === 'ready'),
  },
])

const NEXT: Record<KitchenTicket['status'], KitchenTicket['status']> = {
  new: 'preparing',
  preparing: 'ready',
  ready: 'done',
  done: 'done',
}
const ACTION: Record<KitchenTicket['status'], string> = {
  new: 'Start',
  preparing: 'Ready',
  ready: 'Served',
  done: '',
}

async function advance(t: KitchenTicket, to?: KitchenTicket['status']): Promise<void> {
  const status = to ?? (t.kind === 'void' ? 'done' : NEXT[t.status])
  const before = t.status
  t.status = status
  if (status === 'done') tickets.value = tickets.value.filter((x) => x.id !== t.id)
  try {
    await kitchenApi.setStatus(t.id, status)
  } catch (e) {
    t.status = before
    error.value = e instanceof Error ? e.message : 'Could not update the ticket.'
    await load()
  }
}

const minutes = (t: KitchenTicket) =>
  Math.max(0, Math.floor((now.value - new Date(t.created_at).getTime()) / 60000))
const qty = (q: string) => (Number.isInteger(Number(q)) ? String(Number(q)) : Number(q).toFixed(3))
const storeOptions = computed(() => auth.stores)
</script>

<template>
  <div class="kds">
    <header class="bar">
      <strong>Kitchen screen</strong>
      <select v-if="storeOptions.length > 1" v-model="storeId" class="pick">
        <option v-for="s in storeOptions" :key="s.id" :value="s.id">{{ s.name }}</option>
      </select>
      <div class="stations">
        <button type="button" :class="{ on: !station }" @click="station = null">All</button>
        <button
          v-for="s in stations"
          :key="s"
          type="button"
          :class="{ on: station === s }"
          :data-test="`station-${s}`"
          @click="station = s"
        >
          {{ s }}
        </button>
      </div>
      <label class="sound"><input v-model="sound" type="checkbox" /> Sound</label>
      <span v-if="error" class="err">{{ error }}</span>
      <button type="button" class="exit" @click="router.push({ name: 'dashboard' })">Exit</button>
    </header>

    <main class="cols">
      <section
        v-for="col in columns"
        :key="col.status"
        class="col"
        :data-test="`col-${col.status}`"
      >
        <h2>
          {{ col.title }} <span class="count">{{ col.list.length }}</span>
        </h2>
        <article
          v-for="t in col.list"
          :key="t.id"
          class="ticket"
          :class="{
            'ticket--void': t.kind === 'void',
            'ticket--late': t.kind === 'order' && col.status !== 'ready' && minutes(t) >= 15,
          }"
          data-test="kds-ticket"
        >
          <header class="ticket__head">
            <strong class="ticket__order">{{ t.content.order }}</strong>
            <span>{{ minutes(t) }} min</span>
          </header>
          <div class="ticket__meta">
            #{{ t.ticket_no }} · {{ t.station
            }}{{ t.content.round > 1 ? ` · round ${t.content.round}` : ''
            }}{{ t.content.waiter ? ` · ${t.content.waiter}` : '' }}
          </div>
          <div v-if="t.kind === 'void'" class="void">VOID — take off</div>
          <div v-if="t.unpaid" class="unpaid" data-test="kds-unpaid">
            NOT PAID — collect payment before handing over
          </div>
          <ul>
            <li v-for="(l, i) in t.content.lines" :key="i">
              <strong>{{ qty(l.quantity) }} × {{ l.name }}</strong>
              <div v-for="o in l.options" :key="o" class="opt">+ {{ o }}</div>
              <div v-if="l.note" class="note">{{ l.note }}</div>
            </li>
          </ul>
          <footer class="ticket__actions">
            <button
              v-if="col.status !== 'new' && t.kind === 'order'"
              type="button"
              class="back"
              @click="advance(t, col.status === 'ready' ? 'preparing' : 'new')"
            >
              Back
            </button>
            <button type="button" class="go" data-test="kds-advance" @click="advance(t)">
              {{ t.kind === 'void' ? 'OK' : ACTION[t.status] }}
            </button>
          </footer>
        </article>
      </section>
    </main>
  </div>
</template>

<style scoped>
.kds {
  min-height: 100vh;
  background: #111827;
  color: #f9fafb;
  font:
    16px/1.35 system-ui,
    'Segoe UI',
    'Nirmala UI',
    sans-serif;
  display: flex;
  flex-direction: column;
}
.bar {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 10px 16px;
  background: #1f2937;
  flex-wrap: wrap;
}
.pick {
  font: inherit;
  padding: 4px 8px;
}
.stations {
  display: flex;
  gap: 6px;
}
.stations button,
.exit {
  font: inherit;
  padding: 6px 14px;
  border-radius: 6px;
  border: 1px solid #4b5563;
  background: transparent;
  color: inherit;
  cursor: pointer;
}
.stations .on {
  background: #2563eb;
  border-color: #2563eb;
}
.sound {
  display: flex;
  gap: 6px;
  align-items: center;
}
.err {
  color: #fca5a5;
}
.exit {
  margin-left: auto;
}
.cols {
  flex: 1;
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 12px;
  padding: 12px;
}
.col h2 {
  font-size: 18px;
  margin: 0 0 10px;
}
.count {
  background: #374151;
  border-radius: 10px;
  padding: 0 8px;
  font-size: 14px;
}
.ticket {
  background: #f9fafb;
  color: #111827;
  border-radius: 10px;
  padding: 12px;
  margin-bottom: 12px;
  border-top: 6px solid #2563eb;
}
.ticket--late {
  border-top-color: #dc2626;
}
.ticket--void {
  border-top-color: #9333ea;
  background: #f3e8ff;
}
.ticket__head {
  display: flex;
  justify-content: space-between;
  font-size: 18px;
}
.ticket__meta {
  color: #6b7280;
  font-size: 13px;
  margin-bottom: 6px;
}
.void {
  font-weight: 700;
  color: #7e22ce;
}
.unpaid {
  font-weight: 700;
  color: #fff;
  background: #dc2626;
  border-radius: 4px;
  padding: 4px 8px;
  margin-bottom: 8px;
}
ul {
  list-style: none;
  padding: 0;
  margin: 0 0 10px;
}
li {
  padding: 4px 0;
  border-bottom: 1px dashed #d1d5db;
  font-size: 18px;
}
.opt {
  font-size: 15px;
  color: #374151;
  padding-left: 12px;
}
.note {
  font-size: 15px;
  font-weight: 700;
  color: #b45309;
  padding-left: 12px;
}
.ticket__actions {
  display: flex;
  gap: 8px;
}
.ticket__actions button {
  flex: 1;
  font: inherit;
  font-size: 18px;
  padding: 12px;
  border-radius: 8px;
  border: 0;
  cursor: pointer;
}
.go {
  background: #16a34a;
  color: #fff;
}
.back {
  background: #e5e7eb;
  flex: 0 0 90px !important;
}
@media (max-width: 900px) {
  .cols {
    grid-template-columns: 1fr;
  }
}
</style>
