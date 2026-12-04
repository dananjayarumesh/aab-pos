<script setup lang="ts">
import { RouterView } from 'vue-router'
import logoUrl from '@/assets/mytillo-white.svg'
</script>

<template>
  <div class="auth">
    <div class="auth__panel">
      <div class="auth__brand">
        <img :src="logoUrl" alt="mytillo" class="auth__logo" />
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
  margin-bottom: 20px;
}
.auth__logo {
  height: 60px;
}
</style>
