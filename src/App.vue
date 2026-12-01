<script setup lang="ts">
import { RouterView } from 'vue-router'
import { NConfigProvider, NGlobalStyle, dateEnUS } from 'naive-ui'
import { locale } from '@/ui/locale'
import { themeOverrides } from '@/ui/theme'
</script>

<template>
  <NConfigProvider :theme-overrides="themeOverrides" :locale="locale" :date-locale="dateEnUS">
    <NGlobalStyle />
    <RouterView />
  </NConfigProvider>
</template>
