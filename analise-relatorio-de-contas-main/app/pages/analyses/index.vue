<script setup lang="ts">
import { FileText, Plus, Trash2 } from 'lucide-vue-next'
import { toast } from 'vue-sonner'

const { t } = useI18n()
const { formatDateTime } = useDateFormat()

useSeoMeta({
  title: () => t('seo.analysesTitle'),
  ogTitle: () => t('seo.analysesTitle'),
  description: () => t('seo.analysesDescription'),
  ogDescription: () => t('seo.analysesDescription'),
})

const { data: analyses, refresh, status } = useFetch('/api/report-analyses')

const showDeleteDialog = ref(false)
const analysisToDelete = ref<{ id: string, title: string } | null>(null)

function confirmDelete(analysis: { id: string, title: string }) {
  analysisToDelete.value = analysis
  showDeleteDialog.value = true
}

async function deleteConfirmed() {
  if (!analysisToDelete.value)
    return
  try {
    await $fetch(`/api/report-analyses/${analysisToDelete.value.id}`, { method: 'DELETE' })
    showDeleteDialog.value = false
    analysisToDelete.value = null
    await refresh()
  }
  catch {
    toast.error(t('analyses.deleteFailed'))
    showDeleteDialog.value = false
  }
}

function statusVariant(status: string) {
  switch (status) {
    case 'completed': return 'default'
    case 'pending_review': return 'secondary'
    case 'processing': return 'secondary'
    case 'failed': return 'destructive'
    default: return 'outline'
  }
}

function statusLabel(status: string) {
  switch (status) {
    case 'completed': return t('documents.statusCompleted')
    case 'pending_review': return t('documents.statusPendingReview')
    case 'processing': return t('documents.statusProcessing')
    case 'failed': return t('documents.statusFailed')
    case 'pending': return t('documents.statusPending')
    default: return status
  }
}
</script>

<template>
  <div>
    <div class="flex items-center justify-between mb-8">
      <div>
        <h1 class="text-2xl font-semibold tracking-tight mb-1">
          {{ t('analyses.title') }}
        </h1>
        <p class="text-sm text-muted-foreground">
          {{ t('analyses.subtitle') }}
        </p>
      </div>
      <NuxtLink to="/">
        <UIButton type="button" size="sm">
          <Plus class="h-4 w-4 mr-1" />
          {{ t('reportAnalysis.newAnalysis') }}
        </UIButton>
      </NuxtLink>
    </div>

    <!-- Loading -->
    <div v-if="status === 'pending'" class="py-12 text-center">
      <p class="text-sm text-muted-foreground animate-pulse">
        {{ t('common.loading') }}
      </p>
    </div>

    <!-- Empty -->
    <div v-else-if="!analyses?.length" class="py-16 text-center">
      <FileText class="h-10 w-10 text-muted-foreground/50 mx-auto mb-3" />
      <p class="text-sm text-muted-foreground">
        {{ t('analyses.noAnalyses') }}
      </p>
      <p class="text-xs text-muted-foreground mt-1">
        {{ t('analyses.noAnalysesHelp') }}
      </p>
      <NuxtLink to="/" class="inline-block mt-4">
        <UIButton type="button" size="sm" variant="outline">
          <Plus class="h-4 w-4 mr-1" />
          {{ t('analyses.uploadAndAnalyze') }}
        </UIButton>
      </NuxtLink>
    </div>

    <!-- List -->
    <div v-else class="border border-border rounded-xl overflow-hidden">
      <table class="w-full">
        <thead>
          <tr class="bg-muted/50 text-sm text-muted-foreground">
            <th class="text-left py-3 px-4 font-medium">
              {{ t('analyses.name') }}
            </th>
            <th class="text-left py-3 px-4 font-medium hidden sm:table-cell">
              {{ t('analyses.document') }}
            </th>
            <th class="text-left py-3 px-4 font-medium">
              {{ t('analyses.status') }}
            </th>
            <th class="text-right py-3 px-4 font-medium hidden sm:table-cell">
              {{ t('analyses.date') }}
            </th>
            <th class="py-3 px-4 w-10" />
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="analysis in analyses"
            :key="analysis.id"
            class="border-t border-border hover:bg-muted/30 transition-colors cursor-pointer"
            @click="navigateTo(`/analyses/${analysis.slug}`)"
          >
            <td class="py-3 px-4">
              <span class="text-sm font-medium">{{ analysis.title }}</span>
            </td>
            <td class="py-3 px-4 hidden sm:table-cell">
              <span class="text-sm text-muted-foreground truncate max-w-48 block">
                {{ analysis.fileName }}
              </span>
            </td>
            <td class="py-3 px-4">
              <UIBadge :variant="statusVariant(analysis.status)">
                {{ statusLabel(analysis.status) }}
              </UIBadge>
            </td>
            <td class="py-3 px-4 text-right hidden sm:table-cell">
              <span class="text-sm text-muted-foreground">
                {{ formatDateTime(analysis.createdAt).date }}
                <span class="text-muted-foreground/60 ml-1">{{ formatDateTime(analysis.createdAt).time }}</span>
              </span>
            </td>
            <td class="py-3 px-4">
              <UIButton
                type="button"
                variant="ghost"
                size="sm"
                class="text-destructive h-8 w-8 p-0"
                @click.stop="confirmDelete(analysis)"
              >
                <Trash2 class="h-4 w-4" />
              </UIButton>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Delete Dialog -->
    <UIAlertDialog v-model:open="showDeleteDialog">
      <UIAlertDialogContent>
        <UIAlertDialogHeader>
          <UIAlertDialogTitle>{{ t('analyses.deleteAnalysis') }}</UIAlertDialogTitle>
          <UIAlertDialogDescription class="text-sm">
            {{ t('analyses.deleteConfirm', { name: analysisToDelete?.title }) }}
          </UIAlertDialogDescription>
        </UIAlertDialogHeader>
        <UIAlertDialogFooter>
          <UIAlertDialogCancel>{{ t('common.cancel') }}</UIAlertDialogCancel>
          <UIAlertDialogAction
            class="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            @click="deleteConfirmed"
          >
            {{ t('common.delete') }}
          </UIAlertDialogAction>
        </UIAlertDialogFooter>
      </UIAlertDialogContent>
    </UIAlertDialog>
  </div>
</template>
