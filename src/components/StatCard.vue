<script setup lang="ts">
import type { Component } from 'vue'
import { NCard, NIcon, NSkeleton } from 'naive-ui'

defineProps<{
  label: string
  value: string
  icon: Component
  color?: string
  hint?: string
  loading?: boolean
}>()
</script>

<template>
  <NCard size="small" class="stat-card">
    <div class="stat-card__body">
      <div class="stat-card__icon" :style="{ background: color ?? '#2563eb' }">
        <NIcon :component="icon" size="26" color="#fff" />
      </div>
      <div class="stat-card__text">
        <div class="stat-card__label">{{ label }}</div>
        <NSkeleton v-if="loading" text style="width: 120px" />
        <div v-else class="stat-card__value">{{ value }}</div>
        <div v-if="hint" class="stat-card__hint">{{ hint }}</div>
      </div>
    </div>
  </NCard>
</template>

<style scoped>
.stat-card__body {
  display: flex;
  align-items: center;
  gap: 16px;
}
.stat-card__icon {
  display: flex;
  align-items: center;
  justify-content: center;
  flex: none;
  width: 52px;
  height: 52px;
  border-radius: 8px;
}
.stat-card__label {
  color: var(--text-muted);
  font-size: 13px;
  text-transform: uppercase;
  letter-spacing: 0.02em;
}
.stat-card__value {
  font-size: 22px;
  font-weight: 600;
}
.stat-card__hint {
  color: var(--text-muted);
  font-size: 12px;
}
</style>
