<script setup lang="ts">
import { Moon, Sun } from 'lucide-vue-next'

const colorMode = useColorMode()
const { t } = useI18n()

function toggleColorMode() {
  colorMode.preference = colorMode.value === 'dark' ? 'light' : 'dark'
}
</script>

<template>
  <div class="min-h-screen bg-background text-foreground flex flex-col">
    <header class="flex items-center justify-center py-6 relative">
      <AppLogo class="h-6 text-foreground dark:text-white" />
      <button
        class="absolute right-4 rounded-lg p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        :aria-label="
          colorMode.value === 'dark' ? t('colorMode.switchToLight') : t('colorMode.switchToDark')
        "
        @click="toggleColorMode"
      >
        <ClientOnly>
          <Sun v-if="colorMode.value === 'dark'" class="h-4 w-4" />
          <Moon v-else class="h-4 w-4" />
        </ClientOnly>
      </button>
    </header>
    <div class="flex flex-1 items-center justify-center">
      <div class="w-full max-w-sm px-6">
        <slot />
      </div>
    </div>
  </div>
</template>
