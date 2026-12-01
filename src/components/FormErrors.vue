<script setup lang="ts">
import { NAlert } from 'naive-ui'

/** Lists validation messages that aren't shown next to a field. */
defineProps<{ messages: string[]; title?: string }>()
</script>

<template>
  <NAlert
    v-if="messages.length"
    type="error"
    :title="title ?? 'Please fix the following'"
    style="margin-bottom: 16px"
  >
    <ul class="form-errors">
      <li v-for="(message, i) in messages" :key="i">{{ message }}</li>
    </ul>
  </NAlert>
</template>

<style scoped>
.form-errors {
  margin: 0;
  padding-left: 18px;
}
</style>
