import axios, { type InternalAxiosRequestConfig } from 'axios'
import { useAuthStore } from '../stores/auth'
import { createClient } from './client'

/** For everything behind the sign-in: adds the token, and renews it when it has expired. */
export const api = createClient()

type Sent = InternalAxiosRequestConfig & { sentToken?: string; repeated?: boolean }

api.interceptors.request.use((config: Sent) => {
  config.sentToken = useAuthStore().token()
  if (config.sentToken) config.headers.Authorization = `Bearer ${config.sentToken}`
  return config
})

api.interceptors.response.use(null, async (error: unknown) => {
  const config = axios.isAxiosError(error) ? (error.config as Sent | undefined) : undefined
  if (!config || config.repeated || (error as { response?: { status: number } }).response?.status !== 401) throw error
  const auth = useAuthStore()
  // Another request may have renewed the token while this one was on its way. Then it only needs repeating.
  if (auth.token() === config.sentToken) await auth.renew()
  config.repeated = true
  return api(config)
})
