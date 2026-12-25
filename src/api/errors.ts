import axios from 'axios'
import { i18n } from '../i18n'

/** First message per field of a 422 answer, or null when it was some other failure. */
export function fieldErrors(error: unknown): Record<string, string> | null {
  if (!axios.isAxiosError(error) || error.response?.status !== 422) return null
  const errors = (error.response.data as { errors?: Record<string, unknown> } | null)?.errors
  if (!errors || typeof errors !== 'object') return null
  const first = Object.entries(errors).map(([field, texts]) => [field, String(Array.isArray(texts) ? texts[0] : texts)])
  return first.length ? Object.fromEntries(first) : null
}

/** One sentence for the user. Texts of the server count only where they are meant for people. */
export function errorText(error: unknown): string {
  const { t } = i18n.global
  if (!axios.isAxiosError(error)) return t('error.unknown')
  if (!error.response) return t('error.network')
  const { status, data } = error.response
  const message = (data as { message?: unknown } | null)?.message
  // A 500 may carry a stack trace or an SQL statement in "message".
  if (status < 500 && typeof message === 'string' && message) return message
  return t(status === 404 ? 'error.missing' : status >= 500 ? 'error.server' : 'error.unknown')
}
