import { ref, shallowRef, watch, type Ref } from 'vue'
import type { Paginated } from '@/api/types'
import type { Query } from '@/api/client'
import { notifyError } from '@/ui/feedback'

/**
 * A cursor-paginated list (?limit=&cursor=). Reloads from the first page whenever the
 * query changes. Previous/next use the cursors the API returns.
 */
export function useCursorList<T>(
  fetchPage: (query: Query) => Promise<Paginated<T>>,
  query: Ref<Query> | (() => Query) = () => ({}),
  limit = 25,
) {
  const rows = shallowRef<T[]>([])
  const loading = ref(false)
  const nextCursor = ref<string | null>(null)
  const prevCursor = ref<string | null>(null)
  const cursor = ref<string | null>(null)
  let requestId = 0

  const currentQuery = (): Query => (typeof query === 'function' ? query() : query.value)

  async function load(at: string | null = cursor.value): Promise<void> {
    const id = ++requestId
    loading.value = true

    try {
      const page = await fetchPage({ ...currentQuery(), limit, cursor: at })

      // Ignore responses that arrive after a newer request started.
      if (id !== requestId) {
        return
      }

      rows.value = page.data
      nextCursor.value = page.meta.next_cursor
      prevCursor.value = page.meta.prev_cursor
      cursor.value = at
    } catch (e) {
      if (id === requestId) {
        notifyError(e)
      }
    } finally {
      if (id === requestId) {
        loading.value = false
      }
    }
  }

  const next = () => nextCursor.value && load(nextCursor.value)
  const prev = () => prevCursor.value && load(prevCursor.value)
  const reload = () => load(cursor.value)

  watch(currentQuery, () => load(null), { deep: true })

  return { rows, loading, nextCursor, prevCursor, load, next, prev, reload }
}
