import axios from 'axios'
import { defineStore } from 'pinia'
import { computed, ref, shallowRef } from 'vue'
import { plain } from '../api/client'
import type { Me, Session } from '../api/types'
import { storage } from '../storage'

/** Requests that wait for a renewal fail with this when the user signs out instead. */
export class SignedOut extends Error {
  constructor() {
    super('Signed out')
    this.name = 'SignedOut'
  }
}

type News = { type: 'in'; id: number } | { type: 'out' }

/**
 * The session. The access token stays in this closure, not in localStorage, where any script could read it
 * for later. The refresh token is an HttpOnly cookie that this code never sees.
 *
 * When the session ends while somebody works, nothing is thrown away: `expired` turns true, the page asks for
 * the password on top of the open form, and the requests that were refused go out again after that.
 */
export const useAuthStore = defineStore('auth', () => {
  const user = shallowRef<Me | null>(null)
  const expired = ref(false)
  /** The server could not be reached at the start, so nobody knows yet whether there is a session. */
  const offline = ref(false)

  let accessToken = ''
  /** Counts up with every sign-in and sign-out. An answer that belongs to an older round is dropped. */
  let round = 0
  let renewing: Promise<void> | null = null
  let restoring: Promise<void> | null = null
  let back: { resolve(): void; reject(reason: Error): void } | null = null

  const news = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('admin-kit-session')
  const permissions = computed(() => new Set(user.value?.permissions))
  const can = (permission: string) => permissions.value.has(permission)

  /**
   * One at a time over all tabs. They share the cookie, and a server that accepts each refresh token only once
   * takes two tabs that renew together for a thief.
   */
  const alone = <T>(work: () => Promise<T>): Promise<T> =>
    navigator.locks ? (navigator.locks.request('admin-kit-session', work)) : work()

  function accept(session: Session) {
    accessToken = session.access_token
    user.value = session.user
    expired.value = false
    back?.resolve()
    back = null
  }

  function forget() {
    round++
    accessToken = ''
    user.value = null
    expired.value = false
    back?.reject(new SignedOut())
    back = null
  }

  async function ask(): Promise<Session> {
    const started = round
    const { data } = await alone(async () => {
      if (started !== round) throw new SignedOut()
      return plain.post<Session>('/api/v1/auth/refresh')
    })
    if (started !== round) throw new SignedOut()
    return data
  }

  const refused = (error: unknown) => axios.isAxiosError(error) && error.response?.status === 401

  async function renewOnce(): Promise<void> {
    try {
      const session = await ask()
      // The cookie now belongs to somebody else who signed in from another tab. This page shows the old
      // user's data, and the waiting request was his: start over instead of sending it in a wrong name.
      if (user.value && session.user.id !== user.value.id) return startOver()
      accept(session)
    } catch (error) {
      // Only a clear "no" ends the session. Without network it may be as good as ever.
      if (!refused(error) || !user.value) throw error
      accessToken = ''
      expired.value = true
      await new Promise<void>((resolve, reject) => (back = { resolve, reject }))
    }
  }

  /** Gets a new token. However many requests ask, there is one renewal, and one question for the password. */
  function renew(): Promise<void> {
    renewing ??= renewOnce().finally(() => (renewing = null))
    return renewing
  }

  /** At the start of the page: is there still a session from last time? */
  function restore(): Promise<void> {
    restoring ??= (async () => {
      offline.value = false
      try {
        if (storage.get('signed-out')) return await endOnServer()
        accept(await ask())
      } catch (error) {
        if (refused(error) || error instanceof SignedOut) return
        offline.value = true
        restoring = null
      }
    })()
    return restoring
  }

  async function login(email: string, password: string): Promise<void> {
    const { data } = await alone(() => plain.post<Session>('/api/v1/auth/login', { email, password }))
    news?.postMessage({ type: 'in', id: data.user.id } satisfies News)
    if (user.value && user.value.id !== data.user.id) return startOver()
    round++
    storage.set('signed-out', null)
    accept(data)
  }

  async function logout(): Promise<void> {
    forget()
    news?.postMessage({ type: 'out' } satisfies News)
    // Without network the cookie stays valid. The note makes the next start finish the job instead of
    // letting the next person at this computer in.
    storage.set('signed-out', '1')
    await endOnServer().catch(() => {})
  }

  /** Waits for a renewal that is still on its way, or its new cookie would outlive the sign-out. */
  async function endOnServer(): Promise<void> {
    await alone(() => plain.post('/api/v1/auth/logout'))
    storage.set('signed-out', null)
  }

  /** Reloading is the only way to be sure that nothing of the other user stays in memory. */
  function startOver(): Promise<never> {
    forget()
    location.assign(import.meta.env.BASE_URL)
    return new Promise(() => {})
  }

  news?.addEventListener('message', ({ data }: MessageEvent<News>) => {
    if (data.type === 'out') forget()
    else if (!user.value) location.reload()
    else if (user.value.id !== data.id) void startOver()
    else if (expired.value) ask().then(accept, () => { /* the question stays open */ })
  })

  return { user, expired, offline, can, token: () => accessToken, renew, restore, login, logout }
})
