<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useAuthStore } from '../stores/auth'

const auth = useAuthStore()
const { t } = useI18n()

/** The menu. A new page needs a route in router/index.ts and a line here. */
const links = computed(() =>
  [
    { to: '/', icon: 'pi-home', label: t('nav.dashboard') },
    { to: '/users', icon: 'pi-users', label: t('nav.users'), permission: 'users.view' },
  ].filter((link) => !link.permission || auth.can(link.permission)),
)
</script>

<template>
  <nav :aria-label="t('nav.main')">
    <RouterLink v-for="link in links" :key="link.to" :to="link.to" :class="{ within: link.to !== '/' && $route.path.startsWith(link.to) }">
      <i :class="['pi', link.icon]" aria-hidden="true" />{{ link.label }}
    </RouterLink>
  </nav>
</template>
