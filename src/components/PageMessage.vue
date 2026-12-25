<script setup lang="ts">
import Button from 'primevue/button'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

const props = defineProps<{ kind: 'missing' | 'forbidden' | 'network' }>()
defineEmits<{ retry: [] }>()
const { t } = useI18n()

const texts = computed(() => ({
  missing: { icon: 'pi-search', title: t('error.missing'), help: t('error.missingHelp') },
  forbidden: { icon: 'pi-lock', title: t('error.forbidden'), help: t('error.forbiddenHelp') },
  network: { icon: 'pi-wifi', title: t('error.title'), help: t('error.network') },
})[props.kind])
</script>

<template>
  <div class="message" role="alert">
    <i :class="['pi', texts.icon]" aria-hidden="true" />
    <h1>{{ texts.title }}</h1>
    <p>{{ texts.help }}</p>
    <Button v-if="kind === 'network'" :label="t('error.retry')" @click="$emit('retry')" />
    <RouterLink v-else to="/">{{ t('error.home') }}</RouterLink>
  </div>
</template>
