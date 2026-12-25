<script setup lang="ts">
import ConfirmDialog from 'primevue/confirmdialog'
import Toast from 'primevue/toast'
import { watch, watchEffect } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import PageMessage from './components/PageMessage.vue'
import { useAppStore } from './stores/app'
import { useAuthStore } from './stores/auth'

useAppStore()
const auth = useAuthStore()
const route = useRoute()
const router = useRouter()
const { t } = useI18n()

const appName = import.meta.env.VITE_APP_NAME || 'Admin Panel'
watchEffect(() => (document.title = route.meta.title ? `${t(route.meta.title)} · ${appName}` : appName))

// Signed out, here or in another tab.
watch(() => auth.user, (user) => {
  if (!user && !route.meta.guest) void router.push({ name: 'login' })
})

async function retry() {
  await auth.restore()
  if (!auth.offline) await router.replace(location.pathname.slice(import.meta.env.BASE_URL.length - 1) + location.search)
}
</script>

<template>
  <PageMessage v-if="auth.offline" kind="network" @retry="retry" />
  <RouterView v-else />
  <Toast position="bottom-right" />
  <!-- An open question names a user. It has to go when somebody signs out in another tab. -->
  <ConfirmDialog v-if="auth.user" />
</template>
