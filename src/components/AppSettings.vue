<script setup lang="ts">
import Select from 'primevue/select'
import SelectButton from 'primevue/selectbutton'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useAppStore, type Theme } from '../stores/app'

const app = useAppStore()
const { t } = useI18n()
const themes = computed(() => (['light', 'dark', 'system'] satisfies Theme[]).map((value) => ({ value, label: t(`theme.${value}`) })))
</script>

<template>
  <div class="settings">
    <SelectButton
      v-model="app.locale"
      :options="[{ value: 'en', label: 'EN' }, { value: 'th', label: 'ไทย' }]"
      option-label="label"
      option-value="value"
      :allow-empty="false"
      size="small"
      :aria-label="t('language')"
    />
    <Select v-model="app.theme" :options="themes" option-label="label" option-value="value" size="small" :aria-label="t('theme.label')" />
  </div>
</template>
