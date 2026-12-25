<script setup lang="ts">
import { watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import AppSettings from '../components/AppSettings.vue'
import LoginForm from '../components/LoginForm.vue'
import { safeTarget } from '../router'
import { useAuthStore } from '../stores/auth'

const auth = useAuthStore()
const route = useRoute()
const router = useRouter()
const { t } = useI18n()
const appName = import.meta.env.VITE_APP_NAME || 'Admin Panel'

watch(() => auth.user, (user) => user && router.replace(safeTarget(route.query.redirect)))
</script>

<template>
  <main class="login">
    <p class="brand">{{ appName }}</p>
    <h1>{{ t('login.title') }}</h1>
    <LoginForm />
    <AppSettings />
  </main>
</template>
