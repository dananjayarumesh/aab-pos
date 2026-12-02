import type { RepairStatus } from '@/api/types'

type Tone = 'success' | 'default' | 'warning' | 'info' | 'error'

/** Labels and colours for repair statuses, in workflow order. */
export const REPAIR_STATUSES: { value: RepairStatus; label: string; type: Tone }[] = [
  { value: 'received', label: 'Received', type: 'default' },
  { value: 'diagnosing', label: 'Diagnosing', type: 'info' },
  { value: 'awaiting_approval', label: 'Waiting for customer approval', type: 'warning' },
  { value: 'waiting_parts', label: 'Waiting for parts', type: 'warning' },
  { value: 'in_progress', label: 'In repair', type: 'info' },
  { value: 'ready', label: 'Ready to collect', type: 'success' },
  { value: 'collected', label: 'Collected', type: 'default' },
  { value: 'cancelled', label: 'Cancelled', type: 'error' },
]

export const repairStatus = (status: RepairStatus) =>
  REPAIR_STATUSES.find((s) => s.value === status) ?? REPAIR_STATUSES[0]!

/** Statuses a job in the shop can move to (collected only happens at a till). */
export const NEXT_STATUSES = REPAIR_STATUSES.filter((s) => s.value !== 'collected')

export const isOpenRepair = (status: RepairStatus): boolean =>
  status !== 'collected' && status !== 'cancelled'

export const DEVICE_TYPES = [
  'Phone',
  'Laptop',
  'Desktop',
  'Tablet',
  'Printer',
  'Monitor',
  'Game console',
  'Other',
]
