<script setup lang="ts">
import { computed } from 'vue'
import { NAlert } from 'naive-ui'
import { useAuthStore } from '@/stores/auth'
import { daysUntil, formatDate } from '@/lib/dates'

/** Trial countdown and read-only / suspended notices for the current tenant. */
const auth = useAuthStore()

const banner = computed(() => {
  const tenant = auth.tenant

  if (!tenant) {
    return null
  }

  if (tenant.effective_status === 'expired') {
    return {
      type: 'warning' as const,
      title: 'Your account is read-only',
      text: 'Your trial or subscription has ended. You can view and export your data, but changes are disabled until the subscription is renewed.',
    }
  }

  if (tenant.effective_status === 'trial' && tenant.trial_ends_at) {
    const days = daysUntil(tenant.trial_ends_at)
    if (days <= 7) {
      return {
        type: 'info' as const,
        title: days <= 1 ? 'Your trial ends tomorrow' : `Your trial ends in ${days} days`,
        text: `The free trial ends on ${formatDate(tenant.trial_ends_at)}. After that the account becomes read-only until a subscription is active.`,
      }
    }
  }

  return null
})
</script>

<template>
  <NAlert v-if="banner" :type="banner.type" :title="banner.title" style="margin-bottom: 20px">
    {{ banner.text }}
  </NAlert>
</template>
