<script setup lang="ts">
import { toTypedSchema } from '@vee-validate/zod'
import { z } from 'zod'

definePageMeta({
  layout: 'auth',
})

const { t } = useI18n()

useSeoMeta({
  title: () => t('seo.loginTitle'),
  ogTitle: () => t('seo.loginTitle'),
  description: () => t('seo.loginDescription'),
  ogDescription: () => t('seo.loginDescription'),
})

const formSchema = computed(() =>
  toTypedSchema(
    z.object({
      email: z.string().email(t('validation.email')),
      password: z.string().min(1, t('validation.required', { field: t('auth.password') })),
    }),
  ),
)

const loading = ref(false)
const errorMessage = ref('')

async function onSubmit(values: Record<string, any>) {
  loading.value = true
  errorMessage.value = ''

  try {
    await $fetch('/api/auth/login', {
      method: 'POST',
      body: values,
    })
    await useUserSession().fetch()
    await navigateTo('/')
  }
  catch (err: any) {
    errorMessage.value = err?.data?.statusMessage || t('auth.loginFailed')
  }
  finally {
    loading.value = false
  }
}
</script>

<template>
  <div>
    <div class="mb-8">
      <h1 class="text-3xl font-semibold tracking-tight mb-1">
        {{ t('auth.signIn') }}
      </h1>
      <p class="text-sm text-muted-foreground">
        {{ t('auth.signInDescription') }}
      </p>
    </div>

    <UIForm class="space-y-4" :validation-schema="formSchema" @submit="onSubmit">
      <div
        v-if="errorMessage"
        class="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
      >
        {{ errorMessage }}
      </div>

      <UIFormField v-slot="{ componentField }" name="email">
        <UIFormItem>
          <UIFormLabel>{{ t('auth.email') }}</UIFormLabel>
          <UIFormControl>
            <UIInput
              v-bind="componentField"
              type="email"
              :placeholder="t('auth.emailPlaceholder')"
            />
          </UIFormControl>
          <UIFormMessage />
        </UIFormItem>
      </UIFormField>

      <UIFormField v-slot="{ componentField }" name="password">
        <UIFormItem>
          <UIFormLabel>{{ t('auth.password') }}</UIFormLabel>
          <UIFormControl>
            <UIInput
              v-bind="componentField"
              type="password"
              :placeholder="t('auth.passwordPlaceholder')"
            />
          </UIFormControl>
          <UIFormMessage />
        </UIFormItem>
      </UIFormField>

      <UIButton type="submit" class="w-full" :disabled="loading">
        {{ loading ? t('auth.signingIn') : t('auth.signIn') }}
      </UIButton>
    </UIForm>

    <p class="mt-6 text-center text-xs text-muted-foreground">
      {{ t('auth.contactAdmin') }}
    </p>
  </div>
</template>
