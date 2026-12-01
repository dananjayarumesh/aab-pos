import { config } from './config'

const dateTime = new Intl.DateTimeFormat('en-GB', {
  timeZone: config.displayTimezone,
  dateStyle: 'medium',
  timeStyle: 'short',
})

const date = new Intl.DateTimeFormat('en-GB', {
  timeZone: config.displayTimezone,
  dateStyle: 'medium',
})

/** ISO (UTC) → "1 Dec 2026, 14:30" in Asia/Colombo. */
export function formatDateTime(iso: string | null | undefined): string {
  return iso ? dateTime.format(new Date(iso)) : '—'
}

/** ISO (UTC) → "1 Dec 2026" in Asia/Colombo. */
export function formatDate(iso: string | null | undefined): string {
  return iso ? date.format(new Date(iso)) : '—'
}

/** Today's calendar date in Asia/Colombo as YYYY-MM-DD (the API's business-date format). */
export function todayInColombo(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: config.displayTimezone }).format(now)
}

/** Adds days to a YYYY-MM-DD date string. */
export function addDays(ymd: string, days: number): string {
  const d = new Date(`${ymd}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)

  return d.toISOString().slice(0, 10)
}

/** Whole days from now until an ISO timestamp (negative when past). */
export function daysUntil(iso: string, now: Date = new Date()): number {
  return Math.ceil((new Date(iso).getTime() - now.getTime()) / 86_400_000)
}
