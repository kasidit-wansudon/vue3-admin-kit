<script setup lang="ts">
import Button from 'primevue/button'
import InputText from 'primevue/inputtext'
import Message from 'primevue/message'
import Select from 'primevue/select'
import Skeleton from 'primevue/skeleton'
import ToggleSwitch from 'primevue/toggleswitch'
import { useConfirm } from 'primevue/useconfirm'
import { useToast } from 'primevue/usetoast'
import axios from 'axios'
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, shallowRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { onBeforeRouteLeave, useRouter } from 'vue-router'
import { errorText, fieldErrors } from '../api/errors'
import type { User } from '../api/types'
import PageMessage from '../components/PageMessage.vue'
import { useCrud } from '../composables/useCrud'
import { useAuthStore } from '../stores/auth'

/** Without an id this is the form for a new user. */
const props = defineProps<{ id?: string }>()
type Fields = Pick<User, 'name' | 'email' | 'role' | 'active'>
const empty: Fields = { name: '', email: '', role: 'guest', active: true }

const { t } = useI18n()
const router = useRouter()
const auth = useAuthStore()
const confirm = useConfirm()
const toast = useToast()
const { find, create, update } = useCrud<User>('/api/v1/users')

const saved = shallowRef<Fields | null>(props.id ? null : empty)
const form = reactive({ ...empty })
const errors = ref<Record<string, string>>({})
const problem = ref('')
const missing = ref(false)
const busy = ref(false)
const roles = computed(() => (['admin', 'editor', 'guest'] as const).map((value) => ({ value, label: t(`role.${value}`) })))

/** Only what was changed goes to the server, so two people can work on different fields. */
const changes = computed<Partial<Fields>>(() =>
  Object.fromEntries(Object.entries(form).filter(([key, value]) => saved.value && value !== saved.value[key as keyof Fields])))
const dirty = computed(() => Object.keys(changes.value).length > 0)

async function load() {
  problem.value = ''
  try {
    const { name, email, role, active } = await find(props.id!)
    saved.value = { name, email, role, active }
    Object.assign(form, saved.value)
  } catch (error) {
    if (axios.isAxiosError(error) && error.response?.status === 404) missing.value = true
    else problem.value = errorText(error)
  }
}

async function submit() {
  if (busy.value) return
  busy.value = true
  errors.value = {}
  problem.value = ''
  try {
    const sent = { ...form }
    const user = props.id ? await update(props.id, changes.value) : await create(sent)
    // Not the form as it is now: what was typed while the request was on its way is not saved yet.
    saved.value = sent
    toast.add({ severity: 'success', summary: t('user.saved', { name: user.name }), life: 4000 })
    await router.push({ name: 'users' })
  } catch (error) {
    errors.value = fieldErrors(error) ?? {}
    // A message for a field that this form does not have would otherwise be lost.
    if (!Object.keys(errors.value).some((field) => field in empty)) problem.value = errorText(error)
    await nextTick()
    document.querySelector<HTMLElement>('.form [aria-invalid=true]')?.focus()
  } finally {
    busy.value = false
  }
}

const protect = () => dirty.value && auth.user !== null
onBeforeRouteLeave(() => {
  if (!protect()) return true
  return new Promise<boolean>((resolve) => {
    confirm.require({
      header: t('form.leave'),
      message: t('form.leaveHelp'),
      acceptProps: { label: t('form.leaveYes'), severity: 'danger' },
      rejectProps: { label: t('form.stay'), severity: 'secondary', variant: 'outlined' },
      defaultFocus: 'reject',
      accept: () => resolve(true),
      reject: () => resolve(false),
      onHide: () => resolve(false),
    })
  })
})
const beforeUnload = (event: BeforeUnloadEvent) => protect() && event.preventDefault()
onMounted(() => {
  window.addEventListener('beforeunload', beforeUnload)
  if (props.id) void load()
})
onBeforeUnmount(() => window.removeEventListener('beforeunload', beforeUnload))
</script>

<template>
  <PageMessage v-if="missing" kind="missing" />
  <template v-else>
    <h1>{{ t(id ? 'user.edit' : 'user.create') }}</h1>
    <Message v-if="problem" severity="error" role="alert" class="gap-below">
      {{ problem }}
      <Button v-if="!saved" :label="t('error.retry')" size="small" severity="danger" variant="text" @click="load" />
    </Message>
    <Skeleton v-if="!saved && !problem" height="20rem" />
    <form v-if="saved" class="form" novalidate @submit.prevent="submit">
      <label for="name">{{ t('user.name') }}</label>
      <InputText id="name" v-model="form.name" autocomplete="off" :invalid="!!errors.name" aria-describedby="name-error" />
      <small v-if="errors.name" id="name-error" class="wrong">{{ errors.name }}</small>

      <label for="email">{{ t('user.email') }}</label>
      <InputText id="email" v-model="form.email" type="email" autocomplete="off" :invalid="!!errors.email" aria-describedby="email-error" />
      <small v-if="errors.email" id="email-error" class="wrong">{{ errors.email }}</small>

      <label id="role-label" for="role">{{ t('user.role') }}</label>
      <Select v-model="form.role" label-id="role" :options="roles" option-label="label" option-value="value" aria-labelledby="role-label" :invalid="!!errors.role" />
      <small v-if="errors.role" class="wrong">{{ errors.role }}</small>

      <div class="switch">
        <ToggleSwitch v-model="form.active" input-id="active" />
        <label for="active">{{ t('user.activeHelp') }}</label>
      </div>
      <small v-if="errors.active" class="wrong">{{ errors.active }}</small>

      <div class="buttons">
        <Button type="submit" :label="t('user.save')" :loading="busy" :disabled="!dirty" />
        <Button as="router-link" to="/users" :label="t('user.cancel')" severity="secondary" variant="text" />
      </div>
    </form>
  </template>
</template>
