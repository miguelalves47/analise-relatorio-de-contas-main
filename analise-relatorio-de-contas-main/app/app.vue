<script setup lang="ts">
import type {} from '~/types/auth'
import { Toaster } from '@/components/ui/sonner'

const { t } = useI18n()

useHead({
  titleTemplate: (titleChunk) => {
    return titleChunk || t('seo.siteName')
  },
  htmlAttrs: {
    lang: 'pt',
  },
})

useSeoMeta({
  ogSiteName: () => t('seo.siteName'),
  ogType: 'website',
  robots: 'noindex, nofollow',
})
</script>

<template>
  <NuxtLoadingIndicator color="#4F5BD5" />
  <NuxtLayout>
    <NuxtPage />
  </NuxtLayout>
  <ClientOnly>
    <Toaster rich-colors position="bottom-right" />
  </ClientOnly>
</template>
