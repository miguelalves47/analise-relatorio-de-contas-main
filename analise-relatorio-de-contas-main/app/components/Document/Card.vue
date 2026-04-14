<script setup lang="ts">
interface DocumentData {
  id: string
  fileName: string
  fileType: string
  analysisStatus: 'pending' | 'processing' | 'completed' | 'failed'
  analysisResult: string | null
}

const props = defineProps<{
  document: DocumentData
}>()

const emit = defineEmits<{
  deleted: []
  analyzed: []
}>()

const { t } = useI18n()
const isDeleting = ref(false)
const showConfirmDelete = ref(false)

const { progress, isRunning, error, start } = useSSE(
  () => `/api/documents/${props.document.id}/analyze`,
)

const statusConfig = computed(() => {
  if (isRunning.value) {
    return { label: progress.value || t('documents.statusProcessing'), variant: 'secondary' as const }
  }
  switch (props.document.analysisStatus) {
    case 'pending':
      return { label: t('documents.statusPending'), variant: 'secondary' as const }
    case 'processing':
      return { label: t('documents.statusProcessing'), variant: 'secondary' as const }
    case 'completed':
      return { label: t('documents.statusCompleted'), variant: 'default' as const }
    case 'failed':
      return { label: t('documents.statusFailed'), variant: 'destructive' as const }
    default:
      return { label: t('documents.statusUnknown'), variant: 'secondary' as const }
  }
})

const parsedResult = computed(() => {
  if (!props.document.analysisResult)
    return null
  try {
    return JSON.parse(props.document.analysisResult)
  }
  catch {
    return null
  }
})

function onAnalyze() {
  start(() => emit('analyzed'))
}

async function onDelete() {
  isDeleting.value = true
  try {
    await $fetch(`/api/documents/${props.document.id}`, {
      method: 'DELETE',
    })
    emit('deleted')
  }
  catch (err) {
    console.error('Delete failed:', err)
  }
  finally {
    isDeleting.value = false
    showConfirmDelete.value = false
  }
}
</script>

<template>
  <div class="rounded-lg border p-4">
    <div class="flex items-start justify-between gap-4">
      <div class="flex-1 min-w-0">
        <p class="text-base font-medium truncate">
          {{ document.fileName }}
        </p>
        <p class="text-xs text-muted-foreground mt-0.5">
          {{ document.fileType }}
        </p>
        <div class="flex items-center gap-2 mt-2">
          <UIBadge
            :variant="statusConfig.variant"
            :class="{ 'animate-pulse': isRunning || document.analysisStatus === 'processing' }"
          >
            {{ statusConfig.label }}
          </UIBadge>
        </div>
        <p v-if="error" class="text-xs text-destructive mt-1">
          {{ error }}
        </p>
      </div>

      <div class="flex gap-1.5 shrink-0">
        <UIButton
          v-if="document.analysisStatus === 'pending' || document.analysisStatus === 'failed'"
          type="button"
          variant="secondary"
          size="sm"
          :disabled="isRunning"
          @click="onAnalyze"
        >
          {{ t('documents.analyze') }}
        </UIButton>

        <UIButton
          v-if="!showConfirmDelete"
          type="button"
          variant="ghost"
          size="sm"
          class="text-destructive"
          @click="showConfirmDelete = true"
        >
          {{ t('common.delete') }}
        </UIButton>

        <template v-if="showConfirmDelete">
          <UIButton type="button" variant="destructive" size="sm" :loading="isDeleting" @click="onDelete">
            {{ t('common.confirm') }}
          </UIButton>
          <UIButton type="button" variant="ghost" size="sm" @click="showConfirmDelete = false">
            {{ t('common.cancel') }}
          </UIButton>
        </template>
      </div>
    </div>

    <!-- Analysis result preview -->
    <div
      v-if="document.analysisStatus === 'completed' && parsedResult"
      class="mt-3 pt-3 border-t"
    >
      <p class="text-sm font-medium text-muted-foreground mb-2">
        {{ t('documents.analysisResult') }}
      </p>
      <pre class="text-xs bg-muted rounded-lg p-3 overflow-x-auto whitespace-pre-wrap">{{ JSON.stringify(parsedResult, null, 2) }}</pre>
    </div>
  </div>
</template>
