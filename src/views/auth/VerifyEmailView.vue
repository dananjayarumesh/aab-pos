<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { NButton, NCard, NInput, NResult, NSpin } from 'naive-ui'
import { authApi } from '@/api/endpoints'
import { errorMessage, notifySuccess } from '@/ui/feedback'

const route = useRoute()
const state = ref<'verifying' | 'verified' | 'failed'>('verifying')
const message = ref('')
const email = ref('')

onMounted(async () => {
  const token = typeof route.query.token === 'string' ? route.query.token : ''

  if (!token) {
    state.value = 'failed'
    message.value = 'This link is incomplete. Open the link from the email again.'
    return
  }

  try {
    await authApi.verifyEmail(token)
    state.value = 'verified'
  } catch (e) {
    state.value = 'failed'
    message.value = errorMessage(e)
  }
})

async function resend(): Promise<void> {
  await authApi.resendVerification(email.value.trim())
  notifySuccess('If the account needs verifying, a new link is on its way.')
}
</script>

<template>
  <NCard size="large">
    <div v-if="state === 'verifying'" style="text-align: center; padding: 24px">
      <NSpin />
      <p>Verifying your email…</p>
    </div>
    <NResult
      v-else-if="state === 'verified'"
      status="success"
      title="Email verified"
      description="Your account is ready."
    >
      <template #footer>
        <RouterLink :to="{ name: 'login' }"><NButton type="primary">Sign in</NButton></RouterLink>
      </template>
    </NResult>
    <NResult v-else status="warning" title="We couldn't verify your email" :description="message">
      <template #footer>
        <p class="muted">Enter your email to get a new link:</p>
        <NInput v-model:value="email" placeholder="you@business.lk" style="margin-bottom: 12px" />
        <NButton type="primary" :disabled="!email" @click="resend">Send a new link</NButton>
      </template>
    </NResult>
  </NCard>
</template>
