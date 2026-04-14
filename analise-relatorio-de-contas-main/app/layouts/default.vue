<script setup lang="ts">
import { ChevronDown, FileText, LogOut, Moon, Settings, Sun, User } from 'lucide-vue-next'

const { user, clear } = useUserSession()
const colorMode = useColorMode()
const { t } = useI18n()
const route = useRoute()

const isAdmin = computed(() => user.value?.role === 'admin' || user.value?.role === 'manager')

const isDark = computed(() => colorMode.value === 'dark')

function toggleColorMode() {
  colorMode.preference = isDark.value ? 'light' : 'dark'
}

async function logout() {
  await $fetch('/api/auth/logout', { method: 'POST' })
  await clear()
  await navigateTo('/login')
}

function isActive(path: string) {
  return route.path.startsWith(path)
}

const userInitials = computed(() => {
  if (!user.value?.name)
    return '?'
  const parts = user.value.name.split(' ')
  if (parts.length >= 2)
    return (parts[0][0] + parts.at(-1)[0]).toUpperCase()
  return parts[0][0].toUpperCase()
})
</script>

<template>
  <div class="min-h-screen bg-background text-foreground">
    <header class="sticky top-0 z-40 border-b bg-card" style="view-transition-name: header">
      <div class="mx-auto flex h-14 max-w-6xl items-center justify-between px-6">
        <!-- Left: Logo -->
        <NuxtLink to="/" class="text-foreground dark:text-white">
          <AppLogo class="h-5 -translate-y-0.5" />
        </NuxtLink>

        <template v-if="user">
          <!-- Right: Nav + User dropdown + Theme toggle -->
          <div class="flex items-center gap-1">
            <NuxtLink
              to="/analyses"
              class="hidden sm:flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors"
              :class="isActive('/analyses') ? 'bg-muted text-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground'"
            >
              <FileText class="h-4 w-4" />
              {{ t('nav.analyses') }}
            </NuxtLink>

            <UIDropdownMenu>
              <UIDropdownMenuTrigger as-child>
                <button
                  class="flex items-center gap-2 rounded-lg px-1.5 py-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground data-[state=open]:bg-muted data-[state=open]:text-foreground"
                  :aria-label="t('nav.profile')"
                >
                  <span class="flex h-7 w-7 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                    {{ userInitials }}
                  </span>
                  <span class="text-sm font-medium hidden md:inline">
                    {{ user.name }}
                  </span>
                  <ChevronDown class="h-3.5 w-3.5 text-muted-foreground" />
                </button>
              </UIDropdownMenuTrigger>

              <UIDropdownMenuContent align="end" class="w-52">
                <!-- User info -->
                <UIDropdownMenuLabel class="font-normal">
                  <div class="flex flex-col gap-0.5">
                    <p class="text-sm font-medium">
                      {{ user.name }}
                    </p>
                    <p class="text-xs text-muted-foreground">
                      {{ user.email }}
                    </p>
                  </div>
                </UIDropdownMenuLabel>

                <UIDropdownMenuSeparator />

                <!-- Mobile-only: Analyses link -->
                <UIDropdownMenuItem as-child class="sm:hidden">
                  <NuxtLink to="/analyses">
                    <FileText class="h-4 w-4" />
                    {{ t('nav.analyses') }}
                  </NuxtLink>
                </UIDropdownMenuItem>

                <!-- Profile -->
                <UIDropdownMenuItem as-child>
                  <NuxtLink to="/profile">
                    <User class="h-4 w-4" />
                    {{ t('nav.profile') }}
                  </NuxtLink>
                </UIDropdownMenuItem>

                <!-- Settings (admin only) -->
                <UIDropdownMenuItem v-if="isAdmin" as-child>
                  <NuxtLink to="/admin">
                    <Settings class="h-4 w-4" />
                    {{ t('nav.settings') }}
                  </NuxtLink>
                </UIDropdownMenuItem>

                <UIDropdownMenuSeparator />

                <!-- Logout -->
                <UIDropdownMenuItem @click="logout">
                  <LogOut class="h-4 w-4" />
                  {{ t('auth.logout') }}
                </UIDropdownMenuItem>
              </UIDropdownMenuContent>
            </UIDropdownMenu>

            <button
              class="rounded-lg p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              :aria-label="isDark ? t('colorMode.switchToLight') : t('colorMode.switchToDark')"
              @click="toggleColorMode"
            >
              <ClientOnly>
                <Sun v-if="isDark" class="h-4 w-4" />
                <Moon v-else class="h-4 w-4" />
              </ClientOnly>
            </button>
          </div>
        </template>
      </div>
    </header>
    <main class="mx-auto max-w-6xl px-6 py-8">
      <slot />
    </main>
  </div>
</template>
