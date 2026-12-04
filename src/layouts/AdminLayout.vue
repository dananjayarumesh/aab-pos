<script setup lang="ts">
import { RouterView, useRouter } from 'vue-router'
import { NButton, NIcon, NLayout, NLayoutContent, NLayoutHeader } from 'naive-ui'
import { LogOutOutline, ShieldCheckmarkOutline } from '@vicons/ionicons5'
import { useAdminStore } from '@/stores/admin'
import logoUrl from '@/assets/mytillo-white.svg'

const admin = useAdminStore()
const router = useRouter()

async function logout(): Promise<void> {
  await admin.logout()
  await router.push({ name: 'admin-login' })
}
</script>

<template>
  <NLayout style="min-height: 100vh">
    <NLayoutHeader inverted class="admin-bar">
      <img :src="logoUrl" alt="mytillo" class="admin-bar__logo" />
      <NIcon :component="ShieldCheckmarkOutline" size="20" />
      <strong class="admin-bar__title">Platform admin</strong>
      <span class="admin-bar__email">{{ admin.email }}</span>
      <NButton size="small" ghost color="#ffffff" @click="logout">
        <template #icon><NIcon :component="LogOutOutline" /></template>
        Sign out
      </NButton>
    </NLayoutHeader>
    <NLayoutContent content-style="padding: 24px; max-width: 1400px;">
      <RouterView />
    </NLayoutContent>
  </NLayout>
</template>

<style scoped>
.admin-bar {
  display: flex;
  align-items: center;
  gap: 12px;
  height: 56px;
  padding: 0 20px;
  color: #fff;
}
.admin-bar__logo {
  height: 32px;
}
.admin-bar__title {
  flex: 1;
}
.admin-bar__email {
  opacity: 0.75;
  font-size: 13px;
}
@media (max-width: 600px) {
  .admin-bar__email {
    display: none;
  }
}
</style>
