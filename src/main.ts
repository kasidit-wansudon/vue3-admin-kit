import { definePreset } from '@primeuix/themes'
import Aura from '@primeuix/themes/aura'
import 'primeicons/primeicons.css'
import PrimeVue from 'primevue/config'
import ConfirmationService from 'primevue/confirmationservice'
import ToastService from 'primevue/toastservice'
import { createPinia } from 'pinia'
import { createApp } from 'vue'
import App from './App.vue'
import { i18n } from './i18n'
import { createAppRouter } from './router'
import './style.css'

const shades = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950]
const palette = (name: string) => Object.fromEntries(shades.map((s) => [s, `{${name}.${s}}`]))

/** The colours of the panel. Change them here; everything else uses the variables PrimeVue makes from them. */
const preset = definePreset(Aura, {
  semantic: {
    primary: palette('teal'),
    colorScheme: {
      light: { primary: { color: '{teal.700}', hoverColor: '{teal.800}', activeColor: '{teal.900}' }, surface: { 0: '#ffffff', ...palette('stone') } },
      dark: { surface: { 0: '#ffffff', ...palette('stone') } },
    },
  },
  // Aura's grey on grey for the option that is not chosen is just too weak to read (4.5:1 is the limit).
  components: { togglebutton: { colorScheme: { light: { root: { color: '{surface.600}' } } } } },
})

createApp(App)
  .use(createPinia())
  .use(i18n)
  .use(PrimeVue, { theme: { preset, options: { darkModeSelector: '.dark' } } })
  .use(ToastService)
  .use(ConfirmationService)
  .use(createAppRouter())
  .mount('#app')
