<script setup lang="ts">
import Button from 'primevue/button'
import InputText from 'primevue/inputtext'
import Message from 'primevue/message'
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { errorText } from '../api/errors'
import { useAuthStore } from '../stores/auth'

const props = defineProps<{ email?: string }>()
const { t } = useI18n()
const auth = useAuthStore()

const email = ref(props.email ?? '')
const password = ref('')
const problem = ref('')
const busy = ref(false)

async function submit() {
  if (busy.value) return
  busy.value = true
  problem.value = ''
  try {
    await auth.login(email.value, password.value)
  } catch (error) {
    problem.value = errorText(error)
    password.value = ''
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <form class="form" @submit.prevent="submit">
    <Message v-if="problem" severity="error" role="alert">{{ problem }}</Message>
    <label for="login-email">{{ t('login.email') }}</label>
    <InputText id="login-email" v-model="email" type="email" autocomplete="username" required :autofocus="!props.email" />
    <label for="login-password">{{ t('login.password') }}</label>
    <InputText id="login-password" v-model="password" type="password" autocomplete="current-password" required :autofocus="!!props.email" />
    <Button type="submit" :label="t('login.submit')" :loading="busy" />
  </form>
</template>
