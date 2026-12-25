<script setup lang="ts">
import Button from 'primevue/button'
import Dialog from 'primevue/dialog'
import Drawer from 'primevue/drawer'
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import AppNav from '../components/AppNav.vue'
import AppSettings from '../components/AppSettings.vue'
import LoginForm from '../components/LoginForm.vue'
import PageMessage from '../components/PageMessage.vue'
import { useAuthStore } from '../stores/auth'

const auth = useAuthStore()
const route = useRoute()
const { t } = useI18n()
const appName = import.meta.env.VITE_APP_NAME || 'Admin Panel'
const menuOpen = ref(false)
const main = useTemplateRef('main')

// Here and not in the router: rights may change while the page is open, and the address should stay.
const allowed = computed(() => !route.meta.permission || auth.can(route.meta.permission))

watch(() => route.path, async () => {
  menuOpen.value = false
  await nextTick()
  // A new page without a reload says nothing to a screen reader, unless the focus moves there.
  main.value?.focus({ preventScroll: true })
})
</script>

<template>
  <div v-if="auth.user" class="shell">
    <a class="skip" href="#main" @click.prevent="main?.focus()">{{ t('nav.skip') }}</a>
    <aside class="side"><strong class="brand">{{ appName }}</strong><AppNav /></aside>
    <Drawer v-model:visible="menuOpen" :header="appName"><AppNav /><AppSettings class="in-drawer" /></Drawer>

    <header class="top">
      <Button class="menu-button" icon="pi pi-bars" variant="text" severity="secondary" :aria-label="t('nav.menu')" @click="menuOpen = true" />
      <AppSettings />
      <span class="who">{{ auth.user.name }}</span>
      <Button icon="pi pi-sign-out" variant="text" severity="secondary" :aria-label="t('nav.signOut')" :title="t('nav.signOut')" @click="auth.logout()" />
    </header>

    <main id="main" ref="main" tabindex="-1">
      <RouterView v-if="allowed" :key="route.path" />
      <PageMessage v-else kind="forbidden" />
    </main>

    <Dialog :visible="auth.expired" modal :closable="false" :close-on-escape="false" :header="t('login.expired')" class="login-again">
      <p>{{ t('login.expiredHelp') }}</p>
      <LoginForm :email="auth.user.email" />
      <Button :label="t('nav.signOut')" variant="link" size="small" @click="auth.logout()" />
    </Dialog>
  </div>
</template>
