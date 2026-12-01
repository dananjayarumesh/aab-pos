<script setup lang="ts">
import { reactive, ref } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import {
  NAlert,
  NButton,
  NCard,
  NForm,
  NFormItem,
  NInput,
  NRadio,
  NRadioGroup,
  NSpace,
} from 'naive-ui'
import { ApiError } from '@/api/client'
import { authApi } from '@/api/endpoints'
import type { TenantChoice } from '@/api/types'
import { useAuthStore } from '@/stores/auth'
import { errorMessage, notifySuccess } from '@/ui/feedback'

const auth = useAuthStore()
const route = useRoute()
const router = useRouter()

const form = reactive({ email: '', password: '' })
const submitting = ref(false)
const error = ref<string | null>(null)
const unverified = ref(false)
/** Set when the credentials match accounts in several businesses. */
const tenants = ref<TenantChoice[] | null>(null)
const tenantId = ref<string | null>(null)

async function submit(): Promise<void> {
  error.value = null
  unverified.value = false
  submitting.value = true

  try {
    const result = await auth.login(form.email.trim(), form.password, tenantId.value ?? undefined)

    if (result.status === 'select_tenant') {
      tenants.value = result.tenants
      tenantId.value = result.tenants[0]?.id ?? null
      return
    }

    const redirect =
      typeof route.query.redirect === 'string' && route.query.redirect.startsWith('/')
        ? route.query.redirect
        : '/'
    await router.replace(redirect)
  } catch (e) {
    unverified.value = e instanceof ApiError && e.code === 'email_unverified'
    error.value = errorMessage(e)
  } finally {
    submitting.value = false
  }
}

function backToCredentials(): void {
  tenants.value = null
  tenantId.value = null
  form.password = ''
}

async function resend(): Promise<void> {
  try {
    await authApi.resendVerification(form.email.trim())
    notifySuccess('If the account needs verifying, a new link is on its way.')
  } catch (e) {
    error.value = errorMessage(e)
  }
}
</script>

<template>
  <NCard title="Sign in" size="large">
    <NAlert v-if="error" type="error" style="margin-bottom: 16px">
      {{ error }}
      <div v-if="unverified" style="margin-top: 8px">
        <NButton size="small" @click="resend">Resend verification email</NButton>
      </div>
    </NAlert>

    <NForm v-if="!tenants" @submit.prevent="submit">
      <NFormItem label="Email" path="email">
        <NInput
          v-model:value="form.email"
          type="text"
          :input-props="{ type: 'email', autocomplete: 'username' }"
          placeholder="you@business.lk"
        />
      </NFormItem>
      <NFormItem label="Password" path="password">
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
      >
        Sign in
      </NButton>
    </NForm>

    <NForm v-else @submit.prevent="submit">
      <p style="margin-top: 0">
        This email is used in more than one business. Which one do you want to open?
      </p>
      <NRadioGroup v-model:value="tenantId" name="tenant" style="margin-bottom: 16px">
        <NSpace vertical>
          <NRadio v-for="t in tenants" :key="t.id" :value="t.id" :label="t.name" />
        </NSpace>
      </NRadioGroup>
      <NButton type="primary" attr-type="submit" block :loading="submitting" :disabled="!tenantId"
        >Continue</NButton
      >
      <NButton text block style="margin-top: 12px" @click="backToCredentials"
        >Use a different account</NButton
      >
    </NForm>

    <template #footer>
      <div class="auth-links">
        <RouterLink :to="{ name: 'forgot-password' }">Forgot password?</RouterLink>
        <RouterLink :to="{ name: 'signup' }">Create an account</RouterLink>
      </div>
    </template>
  </NCard>
</template>

<style scoped>
.auth-links {
  display: flex;
  justify-content: space-between;
  font-size: 14px;
}
</style>
