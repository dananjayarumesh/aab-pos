<script setup lang="ts">
import { reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { NAlert, NButton, NCard, NForm, NFormItem, NInput } from 'naive-ui'
import { useAdminStore } from '@/stores/admin'
import { errorMessage } from '@/ui/feedback'

const admin = useAdminStore()
const router = useRouter()
const form = reactive({ email: '', password: '' })
const submitting = ref(false)
const error = ref<string | null>(null)

async function submit(): Promise<void> {
  submitting.value = true
  error.value = null
  try {
    await admin.login(form.email.trim(), form.password)
    await router.replace({ name: 'admin-tenants' })
  } catch (e) {
    error.value = errorMessage(e)
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <NCard title="Platform admin" size="large">
    <NAlert v-if="error" type="error" style="margin-bottom: 16px">{{ error }}</NAlert>
    <NForm @submit.prevent="submit">
      <NFormItem label="Email"
        ><NInput
          v-model:value="form.email"
          :input-props="{ type: 'email', autocomplete: 'username' }"
      /></NFormItem>
      <NFormItem label="Password">
        <NInput
          v-model:value="form.password"
          type="password"
          show-password-on="click"
          :input-props="{ autocomplete: 'current-password' }"
        />
      </NFormItem>
      <NButton
        type="primary"
        attr-type="submit"
        block
        :loading="submitting"
        :disabled="!form.email || !form.password"
        >Sign in</NButton
      >
    </NForm>
  </NCard>
</template>
