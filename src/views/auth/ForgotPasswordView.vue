<script setup lang="ts">
import { ref } from 'vue'
import { RouterLink } from 'vue-router'
import { NButton, NCard, NForm, NFormItem, NInput, NResult } from 'naive-ui'
import { authApi } from '@/api/endpoints'
import { notifyError } from '@/ui/feedback'

const email = ref('')
const sent = ref(false)
const submitting = ref(false)

async function submit(): Promise<void> {
  submitting.value = true
  try {
    await authApi.forgotPassword(email.value.trim())
    sent.value = true
  } catch (e) {
    notifyError(e)
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <NCard v-if="sent" size="large">
    <NResult
      status="info"
      title="Check your email"
      description="If an account uses this email, we've sent a link to reset the password. It expires in 60 minutes."
    >
      <template #footer><RouterLink :to="{ name: 'login' }">Back to sign in</RouterLink></template>
    </NResult>
  </NCard>
  <NCard v-else title="Reset your password" size="large">
    <NForm @submit.prevent="submit">
      <NFormItem label="Email">
        <NInput v-model:value="email" :input-props="{ type: 'email', autocomplete: 'email' }" />
      </NFormItem>
      <NButton type="primary" attr-type="submit" block :loading="submitting" :disabled="!email"
        >Send reset link</NButton
      >
    </NForm>
    <template #footer><RouterLink :to="{ name: 'login' }">Back to sign in</RouterLink></template>
  </NCard>
</template>
