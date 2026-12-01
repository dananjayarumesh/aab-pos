<script setup lang="ts">
import { RouterLink } from 'vue-router'
import { NButton, NResult } from 'naive-ui'
</script>

<template>
  <NResult
    status="403"
    title="Not allowed"
    description="Your role doesn't have access to this page."
  >
    <template #footer
      ><RouterLink :to="{ name: 'dashboard' }"
        ><NButton>Go to dashboard</NButton></RouterLink
      ></template
    >
  </NResult>
</template>
