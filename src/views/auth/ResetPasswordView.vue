<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { NAlert, NButton, NCard, NForm, NFormItem, NInput, NResult } from 'naive-ui'
import { authApi } from '@/api/endpoints'
import { useFormErrors } from '@/composables/useFormErrors'
import FormErrors from '@/components/FormErrors.vue'

const route = useRoute()
const token = computed(() => (typeof route.query.token === 'string' ? route.query.token : ''))
const email = computed(() => (typeof route.query.email === 'string' ? route.query.email : ''))

const password = ref('')
const confirmation = ref('')
const done = ref(false)
const submitting = ref(false)
const errors = useFormErrors()

const mismatch = computed(() => confirmation.value !== '' && confirmation.value !== password.value)

async function submit(): Promise<void> {
  submitting.value = true
  errors.clear()
  try {
    await authApi.resetPassword({
      email: email.value,
      token: token.value,
      password: password.value,
    })
    done.value = true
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
      title="Password changed"
      description="Sign in with your new password. You've been signed out everywhere else."
    >
      <template #footer
        ><RouterLink :to="{ name: 'login' }"
          ><NButton type="primary">Sign in</NButton></RouterLink
        ></template
      >
    </NResult>
  </NCard>
  <NCard v-else title="Choose a new password" size="large">
    <NAlert v-if="!token || !email" type="warning" style="margin-bottom: 16px"
      >This link is incomplete. Open the link from the email again.</NAlert
    >
    <FormErrors :messages="errors.unmatched(['password'])" />
    <NForm @submit.prevent="submit">
      <NFormItem label="Email"><NInput :value="email" disabled /></NFormItem>
      <NFormItem
        label="New password"
        :feedback="errors.feedback('password') ?? 'At least 8 characters'"
        :validation-status="errors.status('password')"
      >
        <NInput
          v-model:value="password"
          type="password"
          show-password-on="click"
          :input-props="{ autocomplete: 'new-password' }"
        />
      </NFormItem>
      <NFormItem
        label="Confirm password"
        :feedback="mismatch ? 'Passwords do not match' : undefined"
        :validation-status="mismatch ? 'error' : undefined"
      >
        <NInput
          v-model:value="confirmation"
          type="password"
          :input-props="{ autocomplete: 'new-password' }"
        />
      </NFormItem>
      <NButton
        type="primary"
        attr-type="submit"
        block
        :loading="submitting"
        :disabled="!token || !email || password.length < 8 || password !== confirmation"
      >
        Change password
      </NButton>
    </NForm>
  </NCard>
</template>
