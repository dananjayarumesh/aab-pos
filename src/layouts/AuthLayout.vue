<script setup lang="ts">
import { RouterView } from 'vue-router'
import { NIcon } from 'naive-ui'
import { StorefrontOutline } from '@vicons/ionicons5'
</script>

<template>
  <div class="auth">
    <div class="auth__panel">
      <div class="auth__brand">
        <NIcon :component="StorefrontOutline" size="30" color="#2563eb" />
        <span>AAB POS</span>
      </div>
      <RouterView />
    </div>
  </div>
</template>

<style scoped>
.auth {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 100vh;
  padding: 24px 16px;
  background: linear-gradient(135deg, #1f2937 0%, #1e3a8a 100%);
}
.auth__panel {
  width: 100%;
  max-width: 420px;
}
.auth__brand {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  margin-bottom: 20px;
  color: #fff;
  font-size: 24px;
  font-weight: 700;
}
.auth__brand :deep(.n-icon) {
  color: #93c5fd !important;
}
</style>
