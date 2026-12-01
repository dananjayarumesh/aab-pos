<script setup lang="ts">
import { computed } from 'vue'
import { NSelect } from 'naive-ui'
import { useAuthStore } from '@/stores/auth'

/** Picks one of the stores the signed-in user can access. */
defineProps<{ placeholder?: string; clearable?: boolean; disabled?: boolean }>()
const model = defineModel<string | null>({ default: null })

const auth = useAuthStore()
const options = computed(() => auth.stores.map((s) => ({ label: s.name, value: s.id })))
</script>

<template>
  <NSelect
    v-model:value="model"
    :options="options"
    :clearable="clearable"
    :disabled="disabled"
    :placeholder="placeholder ?? 'Choose a store'"
    filterable
  />
</template>
