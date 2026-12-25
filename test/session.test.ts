import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { plain } from '../src/api/client'
import { api } from '../src/api/http'
import { SignedOut, useAuthStore } from '../src/stores/auth'
import { gate, wire } from './wire'

let clock = 0
let net: Awaited<ReturnType<typeof wire>>
const later = (seconds: number) => (clock += seconds * 1000)
const refreshes = () => net.log().filter((c) => c.includes('auth/refresh'))
const until = (check: () => boolean) => vi.waitFor(() => expect(check()).toBe(true))

beforeEach(async () => {
  clock = 1_000_000
  localStorage.clear()
  setActivePinia(createPinia())
  net = await wire([api, plain], { tokenSeconds: 60, now: () => clock })
})
afterEach(async () => {
  await net.close()
})

async function signedIn() {
  const auth = useAuthStore()
  await auth.login('mali@example.com', 'demo-admin')
  net.calls.length = 0
  return auth
}

describe('an expired access token', () => {
  it('is renewed once for all waiting requests, which are then repeated', async () => {
    await signedIn()
    later(61)
    const answers = await Promise.all([1, 2, 3, 4, 5].map((page) => api.get(`/api/v1/users?page=${page}`)))
    expect(answers.map((a) => a.status)).toEqual([200, 200, 200, 200, 200])
    expect(refreshes()).toEqual(['POST /api/v1/auth/refresh 200'])
  })

  it('is not renewed again for a request whose refusal arrives late', async () => {
    await signedIn()
    later(61)
    const slow = gate()
    net.after = (call) => (call.includes('page=9') && net.calls.length < 3 ? slow.wait : undefined)
    const late = api.get('/api/v1/users?page=9')
    await until(() => net.calls.length === 1)
    await api.get('/api/v1/users?page=1')
    slow.open()
    await late
    expect(refreshes()).toHaveLength(1)
  })

  it('does not lead into a circle when the new token is refused, too', async () => {
    await signedIn()
    net.after = (call) => void (call.includes('auth/refresh') && later(61))
    later(61)
    await expect(api.get('/api/v1/users')).rejects.toMatchObject({ response: { status: 401 } })
    expect(refreshes()).toHaveLength(1)
  })

  it('keeps the session when only the network is gone', async () => {
    const auth = await signedIn()
    later(61)
    net.after = (call) => void (call.includes('users') && (net.online = false))
    await expect(api.get('/api/v1/users')).rejects.toMatchObject({ code: 'ERR_NETWORK' })
    expect([auth.user?.name, auth.expired]).toEqual(['Mali Srisuk', false])
    net.online = true
    net.after = () => {}
    expect((await api.get('/api/v1/users')).status).toBe(200)
  })
})

describe('a session that has ended', () => {
  /** As if the server had thrown the session away. */
  const end = () => {
    later(61)
    net.cookie = ''
  }

  it('asks for the password and then sends the refused request again, with its data', async () => {
    const auth = await signedIn()
    end()
    const saving = api.patch<{ data: { name: string } }>('/api/v1/users/9', { name: 'Typed before' })
    const other = api.get('/api/v1/stats')
    await until(() => auth.expired)
    expect(auth.user?.name).toBe('Mali Srisuk')
    await expect(auth.login('mali@example.com', 'wrong')).rejects.toMatchObject({ response: { status: 422 } })
    expect(auth.expired).toBe(true)
    await auth.login('mali@example.com', 'demo-admin')
    expect((await saving).data.data.name).toBe('Typed before')
    expect((await other).status).toBe(200)
    expect(auth.expired).toBe(false)
  })

  it('lets go of the waiting requests when the user signs out instead', async () => {
    const auth = await signedIn()
    end()
    const saving = api.patch('/api/v1/users/9', { name: 'x' })
    await until(() => auth.expired)
    const failed = expect(saving).rejects.toBeInstanceOf(SignedOut)
    await auth.logout()
    await failed
    expect([auth.user, auth.expired, auth.token()]).toEqual([null, false, ''])
  })
})

describe('signing out', () => {
  it('wins against a renewal that is on its way', async () => {
    const auth = await signedIn()
    later(61)
    const slow = gate()
    net.after = (call) => (call.includes('auth/refresh') ? slow.wait : undefined)
    const request = expect(api.get('/api/v1/users')).rejects.toBeInstanceOf(SignedOut)
    await until(() => refreshes().length === 1)
    const out = auth.logout()
    slow.open()
    await Promise.all([request, out])
    expect([auth.user, auth.token(), net.cookie]).toEqual([null, '', ''])
  })

  it('is finished at the next start when there was no network', async () => {
    const auth = await signedIn()
    net.online = false
    await auth.logout()
    expect(net.cookie).not.toBe('')
    net.online = true

    setActivePinia(createPinia())
    const next = useAuthStore()
    await next.restore()
    expect(next.user).toBeNull()
    expect(net.cookie).toBe('')
    expect(refreshes()).toHaveLength(0)
  })

  it('offline is forgotten once somebody has signed in again', async () => {
    const auth = await signedIn()
    net.online = false
    await auth.logout()
    net.online = true
    await auth.login('tom@example.com', 'demo-editor')

    setActivePinia(createPinia())
    const next = useAuthStore()
    await next.restore()
    expect(next.user?.name).toBe('Tom Berg')
  })
})

describe('when somebody else signs in', () => {
  // The page then starts over, which jsdom cannot do; it only notes that on the console.
  beforeEach(() => void vi.spyOn(console, 'error').mockImplementation(() => {}))
  afterEach(() => void vi.restoreAllMocks())
  const saved = () => net.log().filter((c) => c.startsWith('PATCH') && c.endsWith('200'))

  it('in the dialog, the waiting request of the first user is not sent in his name', async () => {
    const auth = await signedIn()
    later(61)
    net.cookie = ''
    const failed = expect(api.patch('/api/v1/users/9', { name: 'x' })).rejects.toBeInstanceOf(SignedOut)
    await until(() => auth.expired)
    void auth.login('tom@example.com', 'demo-editor')
    await failed
    expect([auth.user, auth.token(), saved()]).toEqual([null, '', []])
  })

  it('in another tab without this one hearing of it, the renewal notices', async () => {
    const auth = await signedIn()
    await net.send('POST', '/api/v1/auth/login', { email: 'tom@example.com', password: 'demo-editor' })
    later(61)
    void api.patch('/api/v1/users/9', { name: 'x' })
    await until(() => auth.user === null)
    expect([auth.token(), saved()]).toEqual(['', []])
  })
})

describe('taking turns with the other tabs', () => {
  beforeEach(() => {
    let last: Promise<unknown> = Promise.resolve()
    const request = (_name: string, work: () => Promise<unknown>) => (last = last.then(work, work))
    Object.defineProperty(navigator, 'locks', { configurable: true, value: { request } })
  })
  afterEach(() => void Reflect.deleteProperty(navigator, 'locks'))

  it('signs out after a renewal that has begun, so that its new cookie does not stay behind', async () => {
    const auth = await signedIn()
    later(61)
    const slow = gate()
    let begun = false
    net.before = (call) => (call.includes('auth/refresh') ? ((begun = true), slow.wait) : undefined)
    const failed = expect(api.get('/api/v1/users')).rejects.toBeInstanceOf(SignedOut)
    await until(() => begun)
    const out = auth.logout()
    slow.open()
    await Promise.all([failed, out])
    expect(net.log().slice(1)).toEqual(['POST /api/v1/auth/refresh 200', 'POST /api/v1/auth/logout 204'])
  })

  it('does not renew any more when the user signed out while it was waiting', async () => {
    const auth = await signedIn()
    later(61)
    const slow = gate()
    void navigator.locks.request('admin-kit-session', () => slow.wait)
    const failed = expect(api.get('/api/v1/users')).rejects.toBeInstanceOf(SignedOut)
    await until(() => net.calls.length === 1)
    const out = auth.logout()
    slow.open()
    await Promise.all([failed, out])
    expect(refreshes()).toEqual([])
  })
})

describe('the start of the page', () => {
  it('finds the session of last time, and asks for it once', async () => {
    await signedIn()
    setActivePinia(createPinia())
    const auth = useAuthStore()
    await Promise.all([auth.restore(), auth.restore()])
    expect(auth.user?.email).toBe('mali@example.com')
    expect(refreshes()).toHaveLength(1)
    expect(auth.can('users.delete')).toBe(true)
    expect(auth.can('users.fly')).toBe(false)
  })

  it('tells "nobody is signed in" from "the server does not answer"', async () => {
    const auth = useAuthStore()
    net.online = false
    await auth.restore()
    expect([auth.offline, auth.user]).toEqual([true, null])
    net.online = true
    await auth.restore()
    expect([auth.offline, auth.user]).toEqual([false, null])
  })
})

it('sends the token to its own API only, whatever address it is given', async () => {
  await signedIn()
  await api.get('https://elsewhere.example/api/v1/stats').catch(() => {})
  expect(net.calls[0]!.path).toBe('/https://elsewhere.example/api/v1/stats')
})

it('leaves no token where a script could read it later', async () => {
  const auth = await signedIn()
  expect(auth.token()).not.toBe('')
  expect(JSON.stringify([{ ...localStorage }, { ...sessionStorage }, document.cookie])).not.toContain(auth.token())
  expect(JSON.stringify(auth.$state)).not.toContain(auth.token())
})
