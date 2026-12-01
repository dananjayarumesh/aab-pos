<script setup lang="ts">
import { useRouter } from 'vue-router'
import { NButton, NResult } from 'naive-ui'
import { useAuthStore } from '@/stores/auth'

const auth = useAuthStore()
const router = useRouter()

async function logout(): Promise<void> {
  await auth.logout()
  await router.push({ name: 'login' })
}
</script>

<template>
  <div style="padding: 64px 16px">
    <NResult
      status="warning"
      title="This account is suspended"
      :description="`${auth.tenant?.name ?? 'This business'} can't use AAB POS right now. Please contact support to restore access.`"
    >
      <template #footer><NButton @click="logout">Sign out</NButton></template>
    </NResult>
  </div>
</template>
