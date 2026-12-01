<script setup lang="ts">
import { NButton, NFlex } from 'naive-ui'

defineProps<{ hasPrev: boolean; hasNext: boolean; loading?: boolean }>()
defineEmits<{ prev: []; next: [] }>()
</script>

<template>
  <NFlex v-if="hasPrev || hasNext" justify="end" style="margin-top: 12px">
    <NButton size="small" :disabled="!hasPrev || loading" @click="$emit('prev')">Previous</NButton>
    <NButton size="small" :disabled="!hasNext || loading" @click="$emit('next')">Next</NButton>
  </NFlex>
</template>
