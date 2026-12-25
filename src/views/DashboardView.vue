<script setup lang="ts">
import Message from 'primevue/message'
import Skeleton from 'primevue/skeleton'
import { computed, onMounted, shallowRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { errorText } from '../api/errors'
import { api } from '../api/http'
import type { Stats } from '../api/types'

const { t, locale } = useI18n()
const stats = shallowRef<Stats | null>(null)
const problem = shallowRef<unknown>(null)
const day = computed(() => new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium' }))
const most = computed(() => Math.max(1, ...(stats.value?.by_role.map((r) => r.count) ?? [])))

onMounted(async () => {
  try {
    stats.value = (await api.get<{ data: Stats }>('/api/v1/stats')).data.data
  } catch (error) {
    problem.value = error
  }
})
</script>

<template>
  <h1>{{ t('nav.dashboard') }}</h1>
  <Message v-if="problem" severity="error" role="alert">{{ errorText(problem) }}</Message>
  <Skeleton v-else-if="!stats" height="20rem" />
  <div v-else class="overview">
    <dl class="figures">
      <div><dt>{{ t('dashboard.total') }}</dt><dd>{{ stats.total }}</dd></div>
      <div><dt>{{ t('dashboard.active') }}</dt><dd>{{ stats.active }}</dd></div>
      <div><dt>{{ t('dashboard.inactive') }}</dt><dd>{{ stats.total - stats.active }}</dd></div>
    </dl>
    <section>
      <h2>{{ t('dashboard.roles') }}</h2>
      <ul class="roles">
        <li v-for="r in stats.by_role" :key="r.role">
          <span>{{ t(`role.${r.role}`) }}</span><span class="bar" :style="{ '--part': r.count / most }" /><b>{{ r.count }}</b>
        </li>
      </ul>
    </section>
    <section>
      <h2>{{ t('dashboard.newest') }}</h2>
      <ul class="newest">
        <li v-for="u in stats.newest" :key="u.id"><span>{{ u.name }}</span><time :datetime="u.created_at">{{ day.format(new Date(u.created_at)) }}</time></li>
      </ul>
    </section>
  </div>
</template>
