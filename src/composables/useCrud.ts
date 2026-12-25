import axios, { type AxiosInstance } from 'axios'
import { getCurrentScope, onScopeDispose, ref, shallowRef } from 'vue'
import { api } from '../api/http'
import type { Page, Pagination } from '../api/types'

export type ListParams = Record<string, string | number | boolean | undefined>
export type Id = number | string

/**
 * List, read, create, change and delete one kind of resource.
 *
 *   const { items: users, fetchList } = useCrud<User>('/api/v1/users')
 *
 * `fetchList` never rejects; a failure is in `error`, and the rows from before stay. `find`, `create`, `update`
 * and `remove` reject, because the page has to do something about it. After a change the list loads again.
 */
export function useCrud<T extends object>(url: string, http: AxiosInstance = api) {
  const items = shallowRef<T[]>([])
  const loading = ref(false)
  const error = shallowRef<unknown>(null)
  const pagination = ref<Pagination>({ current_page: 1, per_page: 15, total: 0, last_page: 1 })

  let running: AbortController | null = null
  let last: ListParams | null = null

  /** Without parameters it repeats the last request. */
  async function fetchList(params: ListParams = last ?? {}): Promise<void> {
    last = params
    // Only the newest request counts. Answers overtake each other, and an old one must not win.
    running?.abort()
    const mine = (running = new AbortController())
    loading.value = true
    try {
      const { data: page } = await http.get<Page<T>>(url, { params, signal: mine.signal })
      if (running !== mine) return
      if (!page.data.length && page.meta.last_page > 0 && page.meta.current_page > page.meta.last_page) {
        // The last row of the last page is gone. Show the page that is the last one now, not an empty one.
        return await fetchList({ ...params, page: page.meta.last_page })
      }
      items.value = page.data
      pagination.value = page.meta
      error.value = null
    } catch (reason) {
      if (running === mine && !axios.isCancel(reason)) error.value = reason
    } finally {
      if (running === mine) {
        running = null
        loading.value = false
      }
    }
  }

  const one = (id: Id) => `${url}/${encodeURIComponent(id)}`

  async function changed<R>(request: Promise<R>): Promise<R> {
    const result = await request
    if (last) await fetchList()
    return result
  }

  const find = async (id: Id): Promise<T> => (await http.get<{ data: T }>(one(id))).data.data
  const create = (data: Partial<T>): Promise<T> => changed(http.post<{ data: T }>(url, data).then((r) => r.data.data))
  const update = (id: Id, data: Partial<T>): Promise<T> => changed(http.patch<{ data: T }>(one(id), data).then((r) => r.data.data))
  const remove = (id: Id): Promise<void> => changed(http.delete(one(id)).then(() => undefined))

  if (getCurrentScope()) {
    onScopeDispose(() => {
      running?.abort()
      running = null
      last = null
    })
  }

  return { items, loading, error, pagination, fetchList, find, create, update, remove }
}
