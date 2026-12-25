import { createI18n } from 'vue-i18n'
import en from './en.json'
import th from './th.json'

export type Locale = 'en' | 'th'

// `typeof en` for both: a text that is missing in Thai is a type error, not a key on the screen.
export const i18n = createI18n<[typeof en], Locale, false>({
  legacy: false,
  locale: 'en',
  fallbackLocale: 'en',
  messages: { en, th },
})
