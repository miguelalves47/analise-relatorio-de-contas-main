<script setup lang="ts">
import { ChevronDown, FileText, FileUp, ScanSearch, Zap } from 'lucide-vue-next'
import { toast } from 'vue-sonner'

const { t } = useI18n()
const { formatDateTime } = useDateFormat()

useSeoMeta({
  title: () => t('seo.homeTitle'),
  ogTitle: () => t('seo.homeTitle'),
  description: () => t('seo.homeDescription'),
  ogDescription: () => t('seo.homeDescription'),
})

const { data: recentAnalyses } = useFetch('/api/report-analyses')

// Upload + analysis state
const uploaderRef = ref<{ uploadedDoc: { id: string, fileName: string, fileType: string } | null } | null>(null)
const analysisId = ref<string | null>(null)
const analysisStatus = ref<'idle' | 'pending' | 'processing'>('idle')
const modeMenuOpen = ref(false)
const pageCount = ref<number | null>(null)
const selectedPages = ref<number[] | undefined>(undefined)
const loadingPageCount = ref(false)

const uploadedDocId = computed(() => uploaderRef.value?.uploadedDoc?.id ?? null)

// Fetch page count when a document is uploaded
watch(uploadedDocId, async (docId) => {
  pageCount.value = null
  selectedPages.value = undefined
  if (!docId) return

  loadingPageCount.value = true
  try {
    const result = await $fetch(`/api/documents/${docId}/page-count`)
    pageCount.value = result.pageCount
  }
  catch {
    // Non-critical — page selector just won't show
    console.warn('Failed to fetch page count')
  }
  finally {
    loadingPageCount.value = false
  }
})

const sse = useSSE(() => `/api/report-analyses/${analysisId.value}/process`)

async function startAnalysis(documentId: string, mode: 'direct' | 'careful' = 'direct') {
  try {
    analysisStatus.value = 'pending'

    const analysis = await $fetch('/api/report-analyses', {
      method: 'POST',
      body: { documentId, mode, selectedPages: selectedPages.value },
    })

    analysisId.value = analysis.id
    analysisStatus.value = 'processing'

    sse.start(async () => {
      toast.success(t('reportAnalysis.completed'))
      await navigateTo(`/analyses/${analysis.slug}`)
    })
  }
  catch {
    analysisStatus.value = 'idle'
    toast.error(t('reportAnalysis.errorStart'))
  }
}

const showProcessing = computed(() => analysisStatus.value === 'processing')
const showUploader = computed(() => analysisStatus.value === 'idle')

function statusLabel(status: string) {
  switch (status) {
    case 'completed': return t('documents.statusCompleted')
    case 'pending_review': return t('documents.statusPendingReview')
    case 'processing': return t('documents.statusProcessing')
    case 'pending': return t('documents.statusPending')
    case 'failed': return t('documents.statusFailed')
    default: return status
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
</script>

<template>
  <div>
    <div class="flex items-center justify-between mb-8">
      <div>
        <h1 class="text-2xl font-semibold tracking-tight mb-1">
          {{ t('dashboard.title') }}
        </h1>
        <p class="text-sm text-muted-foreground">
          {{ t('dashboard.subtitle') }}
        </p>
      </div>
      <NuxtLink v-if="recentAnalyses?.length" to="/analyses">
        <UIButton type="button" variant="outline" size="sm">
          <FileText class="h-4 w-4 mr-1" />
          {{ t('analyses.viewAll') }}
        </UIButton>
      </NuxtLink>
    </div>

    <!-- Processing State -->
    <ReportAnalysisProcessingState
      v-if="showProcessing"
      :progress="sse.progress.value"
      :is-running="sse.isRunning.value"
      :error="sse.error.value"
      :logs="sse.logs.value"
      :percent="sse.percent.value"
      @back="analysisStatus = 'idle'"
    />

    <template v-if="showUploader">
      <!-- Upload Section -->
      <UICard class="p-6 mb-8">
        <div class="flex items-center gap-2 mb-4">
          <FileUp class="h-5 w-5 text-muted-foreground" />
          <h2 class="text-lg font-semibold">
            {{ t('documents.uploadDocuments') }}
          </h2>
        </div>
        <DocumentUploader ref="uploaderRef">
          <template #actions>
            <!-- Page selector (shown after upload, once page count is known) -->
            <div v-if="uploadedDocId && pageCount" class="mt-4">
              <DocumentPageSelector
                :page-count="pageCount"
                :model-value="selectedPages"
                @update:model-value="selectedPages = $event"
              />
            </div>
            <div v-else-if="uploadedDocId && loadingPageCount" class="mt-4 flex justify-center">
              <p class="text-sm text-muted-foreground animate-pulse">
                {{ t('pageSelector.loading') }}
              </p>
            </div>
            <!-- Split Button: Analyze (direct) | chevron (dropdown for careful) -->
            <div v-if="uploadedDocId" class="flex items-center mt-4 justify-center">
              <div class="inline-flex rounded-lg overflow-hidden shadow-sm">
                <button
                  type="button"
                  class="flex items-center gap-2 px-5 py-2.5 text-sm font-medium bg-primary text-primary-foreground hover:bg-primary/90 transition-colors"
                  @click="startAnalysis(uploadedDocId!, 'direct')"
                >
                  <Zap class="h-4 w-4" />
                  {{ t('reportAnalysis.analyzeDirect') }}
                </button>
                <UIDropdownMenu v-model:open="modeMenuOpen">
                  <UIDropdownMenuTrigger as-child>
                    <button
                      type="button"
                      class="flex items-center px-3 py-2.5 bg-primary text-primary-foreground hover:bg-primary/90 transition-colors border-l border-primary-foreground/20"
                    >
                      <ChevronDown class="h-4 w-4" />
                    </button>
                  </UIDropdownMenuTrigger>
                  <UIDropdownMenuContent align="end" :side-offset="8" class="w-72">
                    <UIDropdownMenuLabel>{{ t('reportAnalysis.analysisMode') }}</UIDropdownMenuLabel>
                    <UIDropdownMenuSeparator />
                    <UIDropdownMenuItem class="flex items-start gap-3 p-3 rounded-md cursor-pointer focus:bg-muted focus:text-foreground" @click="startAnalysis(uploadedDocId!, 'direct')">
                      <Zap class="h-4 w-4 mt-0.5 shrink-0 text-primary" />
                      <div>
                        <p class="font-medium text-sm">
                          {{ t('reportAnalysis.directMode') }}
                        </p>
                        <p class="text-xs text-muted-foreground mt-0.5">
                          {{ t('reportAnalysis.directModeDesc') }}
                        </p>
                      </div>
                    </UIDropdownMenuItem>
                    <UIDropdownMenuItem class="flex items-start gap-3 p-3 rounded-md cursor-pointer focus:bg-muted focus:text-foreground" @click="modeMenuOpen = false; startAnalysis(uploadedDocId!, 'careful')">
                      <ScanSearch class="h-4 w-4 mt-0.5 shrink-0 text-amber-500" />
                      <div>
                        <p class="font-medium text-sm">
                          {{ t('reportAnalysis.carefulMode') }}
                        </p>
                        <p class="text-xs text-muted-foreground mt-0.5">
                          {{ t('reportAnalysis.carefulModeDesc') }}
                        </p>
                      </div>
                    </UIDropdownMenuItem>
                  </UIDropdownMenuContent>
                </UIDropdownMenu>
              </div>
            </div>
          </template>
        </DocumentUploader>
      </UICard>

      <!-- Latest Analyses -->
      <div v-if="recentAnalyses?.length">
        <div class="flex items-center justify-between mb-4">
          <h2 class="text-lg font-semibold">
            {{ t('analyses.recentAnalyses') }}
          </h2>
          <NuxtLink to="/analyses" class="text-sm text-primary hover:underline">
            {{ t('analyses.viewAll') }}
          </NuxtLink>
        </div>

        <div class="space-y-3">
          <NuxtLink
            v-for="analysis in recentAnalyses.slice(0, 3)"
            :key="analysis.id"
            :to="`/analyses/${analysis.slug}`"
            class="flex items-center justify-between p-4 border border-border rounded-lg hover:bg-muted/50 transition-colors"
          >
            <div>
              <p class="text-sm font-medium">
                {{ analysis.title }}
              </p>
              <p class="text-xs text-muted-foreground">
                {{ analysis.fileName }} · {{ formatDateTime(analysis.createdAt).date }} <span class="text-muted-foreground/60">{{ formatDateTime(analysis.createdAt).time }}</span>
              </p>
            </div>
            <UIBadge :variant="statusVariant(analysis.status)">
              {{ statusLabel(analysis.status) }}
            </UIBadge>
          </NuxtLink>
        </div>
      </div>
    </template>
  </div>
</template>
