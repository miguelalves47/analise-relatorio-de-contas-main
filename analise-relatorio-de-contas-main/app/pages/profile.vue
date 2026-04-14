<script setup lang="ts">
import { toTypedSchema } from '@vee-validate/zod'
import { toast } from 'vue-sonner'
import { z } from 'zod'

const { t } = useI18n()

useSeoMeta({
  title: () => t('seo.profileTitle'),
  ogTitle: () => t('seo.profileTitle'),
  description: () => t('seo.profileDescription'),
  ogDescription: () => t('seo.profileDescription'),
})

const { fetch: fetchSession } = useUserSession()
const { data: profile, refresh, status } = useFetch('/api/profile')

const AVATAR_ICONS = ['👤', '👩', '👨', '🧑', '👩‍💼', '👨‍💼', '🦸', '🧙', '🦊', '🐱', '🐶', '🦁']

const profileSchema = computed(() =>
  toTypedSchema(
    z.object({
      firstName: z.string().min(1, t('validation.required', { field: t('profile.firstName') })),
      lastName: z.string().min(1, t('validation.required', { field: t('profile.lastName') })),
      email: z.string().email(t('validation.email')),
    }),
  ),
)

const passwordSchema = computed(() =>
  toTypedSchema(
    z.object({
      currentPassword: z
        .string()
        .min(1, t('validation.required', { field: t('profile.currentPassword') })),
      newPassword: z
        .string()
        .min(8, t('validation.minLength', { field: t('profile.newPassword'), min: 8 })),
      confirmPassword: z
        .string()
        .min(1, t('validation.required', { field: t('profile.confirmPassword') })),
    }),
  ),
)

const savingProfile = ref(false)
const savingPassword = ref(false)
const selectedAvatar = ref(profile.value?.avatarUrl ?? '')

watch(
  profile,
  (val) => {
    if (val?.avatarUrl)
      selectedAvatar.value = val.avatarUrl
  },
  { immediate: true },
)

async function onSaveProfile(values: Record<string, any>) {
  savingProfile.value = true
  try {
    await $fetch('/api/profile', {
      method: 'PUT',
      body: {
        firstName: values.firstName,
        lastName: values.lastName,
        email: values.email,
        avatarUrl: selectedAvatar.value || null,
      },
    })
    await fetchSession()
    await refresh()
    toast.success(t('profile.profileUpdated'))
  }
  catch (err: any) {
    toast.error(err?.data?.statusMessage || t('profile.failedUpdate'))
  }
  finally {
    savingProfile.value = false
  }
}

async function onChangePassword(values: Record<string, any>) {
  if (values.newPassword !== values.confirmPassword) {
    toast.error(t('profile.passwordsDoNotMatch'))
    return
  }

  savingPassword.value = true
  try {
    await $fetch('/api/profile/password', {
      method: 'PUT',
      body: {
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
      },
    })
    toast.success(t('profile.passwordChanged'))
  }
  catch (err: any) {
    toast.error(err?.data?.statusMessage || t('profile.failedPasswordChange'))
  }
  finally {
    savingPassword.value = false
  }
}
</script>

<template>
  <div class="max-w-2xl mx-auto">
    <h1 class="text-2xl font-semibold tracking-tight mb-8">
      {{ t('profile.title') }}
    </h1>

    <div v-if="status === 'pending'" class="py-12 text-center">
      <p class="text-sm text-muted-foreground animate-pulse">
        {{ t('common.loading') }}
      </p>
    </div>

    <div v-else-if="status === 'error' || !profile" class="py-12 text-center">
      <p class="text-sm text-destructive">
        {{ t('profile.failedLoad') }}
      </p>
      <UIButton variant="outline" size="sm" class="mt-4" @click="refresh()">
        {{ t('common.retry') }}
      </UIButton>
    </div>

    <div v-else class="space-y-6">
      <UICard class="p-6">
        <div class="flex items-center gap-4 mb-6">
          <div class="w-14 h-14 rounded-full bg-muted flex items-center justify-center text-2xl">
            {{ selectedAvatar || '👤' }}
          </div>
          <div>
            <p class="text-sm font-medium">
              {{ profile.firstName }} {{ profile.lastName }}
            </p>
            <p class="text-xs text-muted-foreground">
              {{ profile.email }}
            </p>
          </div>
        </div>

        <p class="text-sm font-medium text-muted-foreground uppercase tracking-wider mb-3">
          {{ t('profile.avatar') }}
        </p>
        <div class="grid grid-cols-6 sm:grid-cols-12 gap-2 mb-6">
          <button
            v-for="icon in AVATAR_ICONS"
            :key="icon"
            type="button"
            class="w-11 h-11 rounded-lg border text-xl flex items-center justify-center transition-all"
            :class="
              selectedAvatar === icon
                ? 'border-primary bg-primary/10 ring-2 ring-primary/20'
                : 'border-border hover:border-muted-foreground/30 hover:bg-muted'
            "
            :aria-label="`Select avatar ${icon}`"
            :aria-pressed="selectedAvatar === icon"
            @click="selectedAvatar = icon"
          >
            {{ icon }}
          </button>
        </div>

        <div class="border-t pt-6">
          <p class="text-sm font-medium text-muted-foreground uppercase tracking-wider mb-4">
            {{ t('profile.details') }}
          </p>
        </div>
        <UIForm
          :validation-schema="profileSchema"
          :initial-values="{
            firstName: profile.firstName,
            lastName: profile.lastName,
            email: profile.email,
          }"
          class="space-y-4"
          @submit="onSaveProfile"
        >
          <div class="grid grid-cols-2 gap-4">
            <UIFormField v-slot="{ componentField }" name="firstName">
              <UIFormItem>
                <UIFormLabel>{{ t('profile.firstName') }}</UIFormLabel>
                <UIFormControl>
                  <UIInput v-bind="componentField" />
                </UIFormControl>
                <UIFormMessage />
              </UIFormItem>
            </UIFormField>

            <UIFormField v-slot="{ componentField }" name="lastName">
              <UIFormItem>
                <UIFormLabel>{{ t('profile.lastName') }}</UIFormLabel>
                <UIFormControl>
                  <UIInput v-bind="componentField" />
                </UIFormControl>
                <UIFormMessage />
              </UIFormItem>
            </UIFormField>
          </div>

          <UIFormField v-slot="{ componentField }" name="email">
            <UIFormItem>
              <UIFormLabel>{{ t('profile.email') }}</UIFormLabel>
              <UIFormControl>
                <UIInput v-bind="componentField" type="email" />
              </UIFormControl>
              <UIFormMessage />
            </UIFormItem>
          </UIFormField>

          <div class="flex justify-end pt-2">
            <UIButton type="submit" :loading="savingProfile">
              {{ t('profile.saveProfile') }}
            </UIButton>
          </div>
        </UIForm>
      </UICard>

      <UICard class="p-6">
        <p class="text-sm font-medium text-muted-foreground uppercase tracking-wider mb-4">
          {{ t('profile.changePassword') }}
        </p>
        <UIForm :validation-schema="passwordSchema" class="space-y-4" @submit="onChangePassword">
          <UIFormField v-slot="{ componentField }" name="currentPassword">
            <UIFormItem>
              <UIFormLabel>{{ t('profile.currentPassword') }}</UIFormLabel>
              <UIFormControl>
                <UIInput v-bind="componentField" type="password" />
              </UIFormControl>
              <UIFormMessage />
            </UIFormItem>
          </UIFormField>

          <UIFormField v-slot="{ componentField }" name="newPassword">
            <UIFormItem>
              <UIFormLabel>{{ t('profile.newPassword') }}</UIFormLabel>
              <UIFormControl>
                <UIInput v-bind="componentField" type="password" />
              </UIFormControl>
              <UIFormMessage />
            </UIFormItem>
          </UIFormField>

          <UIFormField v-slot="{ componentField }" name="confirmPassword">
            <UIFormItem>
              <UIFormLabel>{{ t('profile.confirmPassword') }}</UIFormLabel>
              <UIFormControl>
                <UIInput v-bind="componentField" type="password" />
              </UIFormControl>
              <UIFormMessage />
            </UIFormItem>
          </UIFormField>

          <div class="flex justify-end pt-2">
            <UIButton type="submit" :disabled="savingPassword">
              {{ savingPassword ? t('profile.changingPassword') : t('profile.changePassword') }}
            </UIButton>
          </div>
        </UIForm>
      </UICard>
    </div>
  </div>
</template>
