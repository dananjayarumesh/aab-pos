<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { config } from '@/lib/config'

/** Cloudflare Turnstile captcha for signup. Renders nothing when no site key is configured. */
const emit = defineEmits<{ token: [value: string | null] }>()
const container = ref<HTMLElement | null>(null)
let widgetId: string | null = null

interface Turnstile {
  render: (el: HTMLElement, options: Record<string, unknown>) => string
  remove: (id: string) => void
}

declare global {
  interface Window {
    turnstile?: Turnstile
  }
}

const SCRIPT_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'

function loadScript(): Promise<Turnstile> {
  if (window.turnstile) {
    return Promise.resolve(window.turnstile)
  }

  return new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = SCRIPT_SRC
    script.async = true
    script.onload = () =>
      window.turnstile ? resolve(window.turnstile) : reject(new Error('Turnstile failed to load'))
    script.onerror = () => reject(new Error('Turnstile failed to load'))
    document.head.appendChild(script)
  })
}

onMounted(async () => {
  if (!config.turnstileSiteKey || !container.value) {
    return
  }

  const turnstile = await loadScript()
  widgetId = turnstile.render(container.value, {
    sitekey: config.turnstileSiteKey,
    callback: (token: string) => emit('token', token),
    'expired-callback': () => emit('token', null),
    'error-callback': () => emit('token', null),
  })
})

onBeforeUnmount(() => {
  if (widgetId && window.turnstile) {
    window.turnstile.remove(widgetId)
  }
})
</script>

<template>
  <div v-if="config.turnstileSiteKey" ref="container" class="turnstile" />
</template>

<style scoped>
.turnstile {
  margin-bottom: 16px;
}
</style>
