<script setup lang="ts" generic="T extends object">
/** PrimeVue's DataTable for rows that come page by page from the server. Columns go into the default slot. */
import Button from 'primevue/button'
import DataTable from 'primevue/datatable'
import IconField from 'primevue/iconfield'
import InputIcon from 'primevue/inputicon'
import InputText from 'primevue/inputtext'
import Message from 'primevue/message'
import { onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { errorText } from '../api/errors'
import type { Pagination } from '../api/types'
import type { ListQuery } from '../composables/useListQuery'

const props = defineProps<{
  items: T[]
  pagination: Pagination
  query: ListQuery
  loading: boolean
  error: unknown
  searchLabel: string
  emptyText: string
  label: string
}>()
const emit = defineEmits<{ change: [part: Partial<ListQuery>, how?: 'push' | 'replace']; retry: [] }>()
defineSlots<{ default(): unknown; actions(): unknown }>()
const { t } = useI18n()

const search = ref(props.query.search)
let typing: ReturnType<typeof setTimeout> | undefined
function type(value: string | undefined) {
  search.value = value ?? ''
  clearTimeout(typing)
  typing = setTimeout(() => emit('change', { search: search.value.trim() }, 'replace'), 300)
}
// The back button changes the address; the field follows, but never while somebody types.
watch(() => props.query.search, (value) => {
  if (value !== search.value.trim()) search.value = value
})
onBeforeUnmount(() => clearTimeout(typing))
</script>

<template>
  <div class="toolbar">
    <IconField>
      <InputIcon class="pi pi-search" />
      <InputText :model-value="search" type="search" :placeholder="searchLabel" :aria-label="searchLabel" @update:model-value="type" />
    </IconField>
    <slot name="actions" />
  </div>
  <Message v-if="error" severity="error" role="alert" class="gap-below">
    {{ errorText(error) }}
    <Button :label="t('error.retry')" size="small" severity="danger" variant="text" @click="$emit('retry')" />
  </Message>
  <DataTable
    lazy
    paginator
    scrollable
    data-key="id"
    :value="items"
    :loading="loading"
    :rows="query.per_page"
    :first="(pagination.current_page - 1) * query.per_page"
    :total-records="pagination.total"
    :rows-per-page-options="[10, 25, 50]"
    :sort-field="query.sort.replace(/^-/, '')"
    :sort-order="query.sort.startsWith('-') ? -1 : 1"
    :table-props="{ 'aria-label': label }"
    paginator-template="PrevPageLink PageLinks NextPageLink RowsPerPageDropdown"
    @page="$emit('change', { page: $event.page + 1, per_page: $event.rows })"
    @sort="$emit('change', { sort: `${$event.sortOrder === -1 ? '-' : ''}${$event.sortField}` })"
  >
    <template #empty>{{ loading || error ? '' : emptyText }}</template>
    <slot />
  </DataTable>
</template>
