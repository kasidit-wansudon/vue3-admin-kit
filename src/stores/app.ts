import { defineStore } from 'pinia'
import { en as primeEnglish } from 'primelocale/js/en.js'
import { th as primeThai } from 'primelocale/js/th.js'
import { usePrimeVue } from 'primevue/config'
import { computed, ref, watch } from 'vue'
import { plain } from '../api/client'
import { api } from '../api/http'
import { i18n, type Locale } from '../i18n'
import { storage } from '../storage'

export type Theme = 'light' | 'dark' | 'system'

const oneOf = <T extends string>(value: string | null | undefined, allowed: readonly T[], otherwise: T): T =>
  allowed.includes(value as T) ? (value as T) : otherwise

/** Theme and language: kept in the browser, applied to everything that has to know. */
export const useAppStore = defineStore('app', () => {
  const theme = ref(oneOf<Theme>(storage.get('theme'), ['light', 'dark', 'system'], 'system'))
  const locale = ref(oneOf<Locale>(storage.get('locale') ?? import.meta.env.VITE_DEFAULT_LOCALE, ['en', 'th'], 'en'))

  const system = matchMedia('(prefers-color-scheme: dark)')
  const systemDark = ref(system.matches)
  system.addEventListener('change', (event) => (systemDark.value = event.matches))
  const dark = computed(() => theme.value === 'dark' || (theme.value === 'system' && systemDark.value))

  watch(theme, (value) => storage.set('theme', value))
  watch(dark, (on) => document.documentElement.classList.toggle('dark', on), { immediate: true })

  const prime = usePrimeVue()
  watch(locale, (value) => {
    storage.set('locale', value)
    i18n.global.locale.value = value
    document.documentElement.lang = value
    // PrimeVue has its own texts: "Next page", "Close", what a screen reader hears.
    prime.config.locale = { ...prime.config.locale, ...(value === 'th' ? primeThai : primeEnglish) }
    // The messages next to the fields come from the server.
    for (const client of [api, plain]) client.defaults.headers.common['Accept-Language'] = value
  }, { immediate: true, flush: 'sync' })

  return { theme, locale, dark }
})
