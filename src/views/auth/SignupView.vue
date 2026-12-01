<script setup lang="ts">
import { reactive, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { NButton, NCard, NForm, NFormItem, NInput, NResult } from 'naive-ui'
import { authApi } from '@/api/endpoints'
import FormErrors from '@/components/FormErrors.vue'
import TurnstileWidget from '@/components/TurnstileWidget.vue'
import { useFormErrors } from '@/composables/useFormErrors'
import { config } from '@/lib/config'
import { formatDate } from '@/lib/dates'

const form = reactive({ business_name: '', owner_name: '', email: '', password: '' })
const captcha = ref<string | null>(null)
const submitting = ref(false)
const done = ref<{ email: string; trialEndsAt: string } | null>(null)
const errors = useFormErrors()
const inline = ['business_name', 'owner_name', 'email', 'password']

async function submit(): Promise<void> {
  submitting.value = true
  errors.clear()

  try {
    const result = await authApi.signup({
      ...form,
      email: form.email.trim(),
      turnstile_token: captcha.value ?? undefined,
    })
    done.value = { email: form.email.trim(), trialEndsAt: result.trial_ends_at }
  } catch (e) {
    errors.handle(e)
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <NCard v-if="done" size="large">
    <NResult
      status="success"
      title="Check your email"
      :description="`We sent a verification link to ${done.email}. Your 30-day free trial runs until ${formatDate(done.trialEndsAt)}.`"
    >
      <template #footer>
        <RouterLink :to="{ name: 'login' }">Back to sign in</RouterLink>
      </template>
    </NResult>
  </NCard>

  <NCard v-else title="Start your free trial" size="large">
    <FormErrors :messages="errors.unmatched(inline)" />
    <NForm @submit.prevent="submit">
      <NFormItem
        label="Business name"
        :feedback="errors.feedback('business_name')"
        :validation-status="errors.status('business_name')"
      >
        <NInput v-model:value="form.business_name" placeholder="e.g. Lanka Mart" />
      </NFormItem>
      <NFormItem
        label="Your name"
        :feedback="errors.feedback('owner_name')"
        :validation-status="errors.status('owner_name')"
      >
        <NInput v-model:value="form.owner_name" :input-props="{ autocomplete: 'name' }" />
      </NFormItem>
      <NFormItem
        label="Email"
        :feedback="errors.feedback('email')"
        :validation-status="errors.status('email')"
      >
        <NInput
          v-model:value="form.email"
          :input-props="{ type: 'email', autocomplete: 'email' }"
        />
      </NFormItem>
      <NFormItem
        label="Password"
        :feedback="errors.feedback('password') ?? 'At least 8 characters'"
        :validation-status="errors.status('password')"
      >
        <NInput
          v-model:value="form.password"
          type="password"
          show-password-on="click"
          :input-props="{ autocomplete: 'new-password' }"
        />
      </NFormItem>
      <TurnstileWidget @token="captcha = $event" />
      <NButton
        type="primary"
        attr-type="submit"
        block
        :loading="submitting"
        :disabled="
          !form.business_name ||
          !form.owner_name ||
          !form.email ||
          form.password.length < 8 ||
          (!!config.turnstileSiteKey && !captcha)
        "
      >
        Create account
      </NButton>
    </NForm>
    <template #footer>
      Already have an account? <RouterLink :to="{ name: 'login' }">Sign in</RouterLink>
    </template>
  </NCard>
</template>
