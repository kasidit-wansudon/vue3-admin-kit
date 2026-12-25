<script setup lang="ts">
import Button from 'primevue/button'
import Column from 'primevue/column'
import Tag from 'primevue/tag'
import { useConfirm } from 'primevue/useconfirm'
import { useToast } from 'primevue/usetoast'
import { computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { errorText } from '../api/errors'
import type { User } from '../api/types'
import AppDataTable from '../components/AppDataTable.vue'
import { useCrud } from '../composables/useCrud'
import { useListQuery } from '../composables/useListQuery'
import { SignedOut, useAuthStore } from '../stores/auth'

const { t, locale } = useI18n()
const auth = useAuthStore()
const confirm = useConfirm()
const toast = useToast()
const { items: users, loading, error, pagination, fetchList, remove } = useCrud<User>('/api/v1/users')
const { query, change } = useListQuery({ sort: 'name', sortable: ['name', 'email', 'role', 'created_at'] })
const day = computed(() => new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium' }))

watch(query, (now, before) => {
  if (JSON.stringify(now) !== JSON.stringify(before)) void fetchList({ ...now, search: now.search || undefined })
}, { immediate: true })
// The address asked for page 9 of 6, or the last row of the last page was deleted.
watch(pagination, ({ current_page: page }) => page < query.value.page && change({ page }, 'replace'))

async function deleteNow(user: User) {
  try {
    await remove(user.id)
    toast.add({ severity: 'success', summary: t('user.deleted', { name: user.name }), life: 4000 })
  } catch (reason) {
    if (reason instanceof SignedOut) return
    toast.add({ severity: 'error', summary: t('error.title'), detail: errorText(reason) })
  }
}

function askDelete(user: User) {
  confirm.require({
    header: t('user.delete'),
    message: t('user.deleteAsk', { name: user.name }),
    acceptProps: { label: t('user.delete'), severity: 'danger' },
    rejectProps: { label: t('user.cancel'), severity: 'secondary', variant: 'outlined' },
    defaultFocus: 'reject',
    accept: () => void deleteNow(user),
  })
}
</script>

<template>
  <h1>{{ t('nav.users') }} <small>{{ t('user.count', pagination.total) }}</small></h1>
  <AppDataTable
    :items="users"
    :pagination="pagination"
    :query="query"
    :loading="loading"
    :error="error"
    :label="t('nav.users')"
    :search-label="t('user.search')"
    :empty-text="t('user.none')"
    @change="change"
    @retry="fetchList()"
  >
    <template #actions>
      <Button v-if="auth.can('users.create')" as="router-link" to="/users/create" icon="pi pi-plus" :label="t('user.create')" />
    </template>
    <Column field="name" :header="t('user.name')" sortable />
    <Column field="email" :header="t('user.email')" sortable />
    <Column field="role" :header="t('user.role')" sortable>
      <template #body="{ data }: { data: User }">{{ t(`role.${data.role}`) }}</template>
    </Column>
    <Column field="active" :header="t('user.status')">
      <template #body="{ data }: { data: User }"><Tag :severity="data.active ? 'success' : 'secondary'" :value="t(data.active ? 'user.active' : 'user.inactive')" /></template>
    </Column>
    <Column field="created_at" :header="t('user.created')" sortable>
      <template #body="{ data }: { data: User }">{{ day.format(new Date(data.created_at)) }}</template>
    </Column>
    <Column v-if="auth.can('users.edit') || auth.can('users.delete')" :header="t('user.actions')" class="actions" frozen align-frozen="right">
      <template #body="{ data }: { data: User }">
        <Button v-if="auth.can('users.edit')" as="router-link" :to="`/users/${data.id}/edit`" icon="pi pi-pencil" variant="text" severity="secondary" :aria-label="t('user.editNamed', { name: data.name })" />
        <Button v-if="auth.can('users.delete')" icon="pi pi-trash" variant="text" severity="danger" :aria-label="t('user.deleteNamed', { name: data.name })" @click="askDelete(data)" />
      </template>
    </Column>
  </AppDataTable>
</template>
