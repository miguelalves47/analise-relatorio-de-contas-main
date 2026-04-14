<script setup lang="ts">
import { toTypedSchema } from '@vee-validate/zod'
import { toast } from 'vue-sonner'
import { z } from 'zod'

const { t, locale, locales } = useI18n()
const { formatDateTime } = useDateFormat()
const { user: currentUser } = useUserSession()

useSeoMeta({
  title: () => t('seo.adminTitle'),
  ogTitle: () => t('seo.adminTitle'),
  description: () => t('seo.adminDescription'),
  ogDescription: () => t('seo.adminDescription'),
})

if (currentUser.value) {
  const role = currentUser.value.role
  if (role !== 'admin' && role !== 'manager') {
    await navigateTo('/')
  }
}

const { data: users, refresh } = useFetch('/api/admin/users')

const showCreateDialog = ref(false)
const showDeleteDialog = ref(false)
const userToDelete = ref<{ id: string, name: string } | null>(null)
const loading = ref(false)
const errorMessage = ref('')

// Prompt template
const { data: promptData, refresh: refreshPrompt } = useFetch('/api/admin/prompt-template')
const promptTemplate = ref('')
const savingPrompt = ref(false)
const showResetPromptDialog = ref(false)

watch(promptData, (data) => {
  if (data) {
    promptTemplate.value = data.template
  }
}, { immediate: true })

async function savePromptTemplate() {
  savingPrompt.value = true
  try {
    await $fetch('/api/admin/prompt-template', {
      method: 'PUT',
      body: { template: promptTemplate.value },
    })
    await refreshPrompt()
    toast.success(t('admin.promptSaved'))
  }
  catch {
    toast.error(t('admin.promptSaveFailed'))
  }
  finally {
    savingPrompt.value = false
  }
}

async function resetPromptTemplate() {
  savingPrompt.value = true
  try {
    await $fetch('/api/admin/prompt-template', {
      method: 'DELETE',
    })
    await refreshPrompt()
    showResetPromptDialog.value = false
    toast.success(t('admin.promptReset'))
  }
  catch {
    toast.error(t('admin.promptResetFailed'))
  }
  finally {
    savingPrompt.value = false
  }
}

const formSchema = computed(() =>
  toTypedSchema(
    z.object({
      firstName: z.string().min(1, t('validation.required', { field: t('admin.firstName') })),
      lastName: z.string().min(1, t('validation.required', { field: t('admin.lastName') })),
      email: z.string().email(t('validation.email')),
      password: z.string().min(8, t('validation.minLength', { field: t('auth.password'), min: 8 })),
      role: z.enum(['admin', 'manager', 'user']).default('user'),
    }),
  ),
)

async function onCreateUser(values: Record<string, any>) {
  loading.value = true
  errorMessage.value = ''

  try {
    await $fetch('/api/admin/users', {
      method: 'POST',
      body: values,
    })
    showCreateDialog.value = false
    await refresh()
  }
  catch (err: any) {
    errorMessage.value = err?.data?.statusMessage || t('admin.failedCreate')
  }
  finally {
    loading.value = false
  }
}

function confirmDelete(user: any) {
  userToDelete.value = {
    id: user.id,
    name: `${user.firstName} ${user.lastName}`,
  }
  showDeleteDialog.value = true
}

async function deleteUserConfirmed() {
  if (!userToDelete.value)
    return

  try {
    await $fetch(`/api/admin/users/${userToDelete.value.id}`, {
      method: 'DELETE',
    })
    showDeleteDialog.value = false
    userToDelete.value = null
    await refresh()
  }
  catch (err: any) {
    errorMessage.value = err?.data?.statusMessage || t('admin.failedDelete')
    showDeleteDialog.value = false
  }
}
</script>

<template>
  <div>
    <div class="flex items-center justify-between mb-8">
      <div>
        <h1 class="text-2xl font-semibold tracking-tight mb-1">
          {{ t('admin.title') }}
        </h1>
        <p class="text-sm text-muted-foreground">
          {{ t('admin.subtitle') }}
        </p>
      </div>
      <UIButton type="button" @click="showCreateDialog = true">
        {{ t('admin.addUser') }}
      </UIButton>
    </div>

    <div
      v-if="errorMessage"
      class="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive mb-4"
    >
      {{ errorMessage }}
    </div>

    <!-- Users Table -->
    <UICard class="overflow-x-auto">
      <table class="w-full min-w-[600px]">
        <thead>
          <tr class="border-b bg-muted/50">
            <th class="text-left p-3 text-sm font-medium text-muted-foreground">
              {{ t('admin.name') }}
            </th>
            <th class="text-left p-3 text-sm font-medium text-muted-foreground">
              {{ t('admin.email') }}
            </th>
            <th class="text-left p-3 text-sm font-medium text-muted-foreground">
              {{ t('admin.role') }}
            </th>
            <th class="text-left p-3 text-sm font-medium text-muted-foreground">
              {{ t('admin.created') }}
            </th>
            <th
              v-if="currentUser?.role === 'admin'"
              class="text-right p-3 text-sm font-medium text-muted-foreground"
            >
              {{ t('common.actions') }}
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="u in users"
            :key="u.id"
            class="border-b last:border-0 hover:bg-muted/30 transition-colors"
          >
            <td class="p-3 text-base font-medium">
              {{ u.firstName }} {{ u.lastName }}
            </td>
            <td class="p-3 text-base text-muted-foreground">
              {{ u.email }}
            </td>
            <td class="p-3">
              <UIBadge
                :variant="
                  u.role === 'admin' ? 'default' : u.role === 'manager' ? 'secondary' : 'outline'
                "
              >
                {{ t(`roles.${u.role}`) }}
              </UIBadge>
            </td>
            <td class="p-3 text-base text-muted-foreground">
              {{ formatDateTime(u.createdAt).date }}
            </td>
            <td v-if="currentUser?.role === 'admin'" class="p-3 text-right">
              <UIButton
                v-if="u.id !== currentUser?.id"
                type="button"
                variant="ghost"
                size="sm"
                class="text-destructive"
                @click="confirmDelete(u)"
              >
                {{ t('common.delete') }}
              </UIButton>
            </td>
          </tr>
          <tr v-if="!users || users.length === 0">
            <td colspan="5" class="p-8 text-center text-sm text-muted-foreground">
              {{ t('admin.noUsers') }}
            </td>
          </tr>
        </tbody>
      </table>
    </UICard>

    <!-- Create User Dialog -->
    <UIDialog v-model:open="showCreateDialog">
      <UIDialogContent class="sm:max-w-md">
        <UIDialogHeader>
          <UIDialogTitle>{{ t('admin.createUser') }}</UIDialogTitle>
          <UIDialogDescription class="text-sm text-muted-foreground">
            {{ t('admin.createUserDescription') }}
          </UIDialogDescription>
        </UIDialogHeader>

        <UIForm class="space-y-4" :validation-schema="formSchema" @submit="onCreateUser">
          <div
            v-if="errorMessage"
            class="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
          >
            {{ errorMessage }}
          </div>

          <div class="grid grid-cols-2 gap-4">
            <UIFormField v-slot="{ componentField }" name="firstName">
              <UIFormItem>
                <UIFormLabel>{{ t('admin.firstName') }}</UIFormLabel>
                <UIFormControl>
                  <UIInput v-bind="componentField" type="text" />
                </UIFormControl>
                <UIFormMessage />
              </UIFormItem>
            </UIFormField>

            <UIFormField v-slot="{ componentField }" name="lastName">
              <UIFormItem>
                <UIFormLabel>{{ t('admin.lastName') }}</UIFormLabel>
                <UIFormControl>
                  <UIInput v-bind="componentField" type="text" />
                </UIFormControl>
                <UIFormMessage />
              </UIFormItem>
            </UIFormField>
          </div>

          <UIFormField v-slot="{ componentField }" name="email">
            <UIFormItem>
              <UIFormLabel>{{ t('admin.email') }}</UIFormLabel>
              <UIFormControl>
                <UIInput v-bind="componentField" type="email" />
              </UIFormControl>
              <UIFormMessage />
            </UIFormItem>
          </UIFormField>

          <UIFormField v-slot="{ componentField }" name="password">
            <UIFormItem>
              <UIFormLabel>{{ t('auth.password') }}</UIFormLabel>
              <UIFormControl>
                <UIInput v-bind="componentField" type="password" />
              </UIFormControl>
              <UIFormMessage />
            </UIFormItem>
          </UIFormField>

          <UIFormField v-slot="{ componentField }" name="role">
            <UIFormItem>
              <UIFormLabel>{{ t('admin.role') }}</UIFormLabel>
              <UISelect v-bind="componentField" default-value="user">
                <UIFormControl>
                  <UISelectTrigger>
                    <UISelectValue :placeholder="t('admin.selectRole')" />
                  </UISelectTrigger>
                </UIFormControl>
                <UISelectContent>
                  <UISelectItem value="user">
                    {{ t('roles.user') }}
                  </UISelectItem>
                  <UISelectItem value="manager">
                    {{ t('roles.manager') }}
                  </UISelectItem>
                  <UISelectItem v-if="currentUser?.role === 'admin'" value="admin">
                    {{ t('roles.admin') }}
                  </UISelectItem>
                </UISelectContent>
              </UISelect>
              <UIFormMessage />
            </UIFormItem>
          </UIFormField>

          <UIDialogFooter>
            <UIButton type="submit" class="w-full" :loading="loading">
              {{ t('admin.createUser') }}
            </UIButton>
          </UIDialogFooter>
        </UIForm>
      </UIDialogContent>
    </UIDialog>

    <!-- Prompt Template Section -->
    <div class="mt-10">
      <div class="flex items-center justify-between mb-4">
        <div>
          <h2 class="text-lg font-semibold">
            {{ t('admin.promptTemplate') }}
          </h2>
          <p class="text-sm text-muted-foreground">
            {{ t('admin.promptTemplateDescription') }}
          </p>
        </div>
        <UIBadge v-if="promptData?.isDefault" variant="secondary">
          {{ t('admin.promptDefault') }}
        </UIBadge>
        <UIBadge v-else variant="outline">
          {{ t('admin.promptCustom') }}
        </UIBadge>
      </div>

      <UICard class="p-6">
        <textarea
          v-model="promptTemplate"
          class="w-full min-h-[300px] rounded-lg border border-border bg-background px-3 py-2 text-sm font-mono leading-relaxed placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring resize-y"
          :placeholder="t('admin.promptPlaceholder')"
        />
        <div class="flex justify-end gap-2 mt-4">
          <UIButton
            type="button"
            variant="outline"
            :disabled="promptData?.isDefault || savingPrompt"
            @click="showResetPromptDialog = true"
          >
            {{ t('admin.resetPrompt') }}
          </UIButton>
          <UIButton
            type="button"
            :disabled="savingPrompt"
            @click="savePromptTemplate"
          >
            {{ savingPrompt ? t('common.loading') : t('admin.savePrompt') }}
          </UIButton>
        </div>
      </UICard>
    </div>

    <!-- Language Section -->
    <div class="mt-10">
      <div class="mb-4">
        <h2 class="text-lg font-semibold">
          {{ t('settings.language') }}
        </h2>
        <p class="text-sm text-muted-foreground">
          {{ t('settings.languageDescription') }}
        </p>
      </div>

      <UICard class="p-6">
        <UISelect v-model="locale">
          <UISelectTrigger class="w-full sm:w-64">
            <UISelectValue />
          </UISelectTrigger>
          <UISelectContent>
            <UISelectItem
              v-for="loc in locales"
              :key="loc.code"
              :value="loc.code"
            >
              {{ loc.name }}
            </UISelectItem>
          </UISelectContent>
        </UISelect>
      </UICard>
    </div>

    <!-- Reset Prompt Confirmation Dialog -->
    <UIAlertDialog v-model:open="showResetPromptDialog">
      <UIAlertDialogContent>
        <UIAlertDialogHeader>
          <UIAlertDialogTitle>{{ t('admin.resetPrompt') }}</UIAlertDialogTitle>
          <UIAlertDialogDescription class="text-sm">
            {{ t('admin.resetPromptConfirm') }}
          </UIAlertDialogDescription>
        </UIAlertDialogHeader>
        <UIAlertDialogFooter>
          <UIAlertDialogCancel>{{ t('common.cancel') }}</UIAlertDialogCancel>
          <UIAlertDialogAction @click="resetPromptTemplate">
            {{ t('admin.resetPrompt') }}
          </UIAlertDialogAction>
        </UIAlertDialogFooter>
      </UIAlertDialogContent>
    </UIAlertDialog>

    <!-- Delete Confirmation Dialog -->
    <UIAlertDialog v-model:open="showDeleteDialog">
      <UIAlertDialogContent>
        <UIAlertDialogHeader>
          <UIAlertDialogTitle>{{ t('admin.deleteUser') }}</UIAlertDialogTitle>
          <UIAlertDialogDescription class="text-sm">
            {{ t('admin.deleteUserConfirm', { name: userToDelete?.name }) }}
          </UIAlertDialogDescription>
        </UIAlertDialogHeader>
        <UIAlertDialogFooter>
          <UIAlertDialogCancel>{{ t('common.cancel') }}</UIAlertDialogCancel>
          <UIAlertDialogAction
            class="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            @click="deleteUserConfirmed"
          >
            {{ t('common.delete') }}
          </UIAlertDialogAction>
        </UIAlertDialogFooter>
      </UIAlertDialogContent>
    </UIAlertDialog>
  </div>
</template>
