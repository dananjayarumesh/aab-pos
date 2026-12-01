<script setup lang="ts">
import { RouterLink } from 'vue-router'
import { NButton, NResult } from 'naive-ui'
</script>

<template>
  <div style="padding: 48px 16px">
    <NResult
      status="404"
      title="Page not found"
      description="The page you're looking for doesn't exist."
    >
      <template #footer
        ><RouterLink to="/"><NButton>Go home</NButton></RouterLink></template
      >
    </NResult>
  </div>
</template>
