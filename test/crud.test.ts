import axios from 'axios'
import { effectScope, type EffectScope } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { User } from '../src/api/types'
import { useCrud } from '../src/composables/useCrud'
import { gate, wire } from './wire'

// Without the session around it: here the requests carry one token that stays valid.
const http = axios.create()
let net: Awaited<ReturnType<typeof wire>>
let scope: EffectScope
let users: ReturnType<typeof useCrud<User>>
const names = () => users.items.value.map((u) => u.name)

beforeEach(async () => {
  net = await wire([http], { tokenSeconds: 3600 })
  const { data } = await http.post<{ access_token: string }>('/api/v1/auth/login', { email: 'mali@example.com', password: 'demo-admin' })
  http.defaults.headers.common.Authorization = `Bearer ${data.access_token}`
  scope = effectScope()
  users = scope.run(() => useCrud<User>('/api/v1/users', http))!
  net.calls.length = 0
})
afterEach(async () => {
  scope.stop()
  await net.close()
})

it('loads a page with its pagination', async () => {
  const loading = users.fetchList({ per_page: 20, page: 3, search: undefined })
  expect(users.loading.value).toBe(true)
  await loading
  expect(users.loading.value).toBe(false)
  expect(users.pagination.value).toEqual({ current_page: 3, per_page: 20, total: 60, last_page: 3 })
  expect(net.log()).toEqual(['GET /api/v1/users?per_page=20&page=3 200'])
})

it('shows the newest search, not the slowest one', async () => {
  const slow = gate()
  net.after = (call) => (call.includes('search=mali') ? slow.wait : undefined)
  const first = users.fetchList({ search: 'mali' })
  await vi.waitFor(() => expect(net.calls).toHaveLength(1))
  await users.fetchList({ search: 'tom' })
  slow.open()
  await first
  expect(names()).toEqual(['Tom Berg'])
  expect([users.loading.value, users.error.value]).toEqual([false, null])
})

it('cancels the older request, and ignores its answer from a client that cannot cancel', async () => {
  const signals: AbortSignal[] = []
  const answers: ((name: string) => void)[] = []
  const deaf = {
    get: (_url: string, { signal }: { signal: AbortSignal }) => {
      signals.push(signal)
      return new Promise((resolve) => answers.push((name) => resolve({ data: { data: [{ name }], meta: { current_page: 1, per_page: 15, total: 1, last_page: 1 } } })))
    },
  }
  const list = scope.run(() => useCrud<User>('/x', deaf as never))!
  const both = [list.fetchList({ search: 'a' }), list.fetchList({ search: 'ab' })]
  expect(signals.map((s) => s.aborted)).toEqual([true, false])
  answers[1]!('new')
  answers[0]!('old')
  await Promise.all(both)
  expect(list.items.value).toEqual([{ name: 'new' }])
})

it('keeps the rows when a reload fails, and forgets the error when it works again', async () => {
  await users.fetchList({ search: 'mali' })
  net.online = false
  await users.fetchList()
  expect(axios.isAxiosError(users.error.value)).toBe(true)
  expect(names()).toEqual(['Mali Srisuk'])
  net.online = true
  await users.fetchList()
  expect(users.error.value).toBeNull()
})

it('goes back a page when the last row of the last page is deleted', async () => {
  await users.fetchList({ per_page: 59, page: 2, sort: 'name' })
  expect(users.items.value).toHaveLength(1)
  await users.remove(users.items.value[0]!.id)
  expect(users.pagination.value).toMatchObject({ current_page: 1, total: 59, last_page: 1 })
  expect(users.items.value).toHaveLength(59)
})

it('does not ask forever when an API reports zero pages', async () => {
  let asked = 0
  const odd = { get: () => (asked++, Promise.resolve({ data: { data: [], meta: { current_page: 1, per_page: 15, total: 0, last_page: 0 } } })) }
  const list = scope.run(() => useCrud<User>('/x', odd as never))!
  await list.fetchList()
  expect(asked).toBe(1)
})

it('loads the list again after a change, but only if there is one', async () => {
  const made = await users.create({ name: 'Zoe', email: 'zoe@example.com', role: 'guest' })
  expect(net.log()).toEqual(['POST /api/v1/users 201'])
  await users.fetchList({ search: 'zoe' })
  await users.update(made.id, { name: 'Zoë' })
  expect(names()).toEqual(['Zoë'])
  expect((await users.find(made.id)).name).toBe('Zoë')
})

it('reports a refused change to the caller, and a change that worked as one that worked', async () => {
  await users.fetchList({ search: 'tom' })
  await expect(users.create({ name: '' })).rejects.toMatchObject({ response: { status: 422 } })
  expect(names()).toEqual(['Tom Berg'])
  net.after = (call) => void (call.startsWith('PATCH') && (net.online = false))
  await expect(users.update(2, { name: 'Tom B.' })).resolves.toMatchObject({ name: 'Tom B.' })
  expect(users.error.value).not.toBeNull()
})

it('stops with the page it belongs to', async () => {
  const slow = gate()
  net.before = () => slow.wait
  const loading = users.fetchList()
  scope.stop()
  slow.open()
  await loading
  expect(users.items.value).toEqual([])
  expect(net.calls).toHaveLength(0)
})

it('does not let an id climb out of its address', async () => {
  await users.find('../stats').catch(() => {})
  expect(net.calls[0]!.path).toBe('/api/v1/users/..%2Fstats')
})
