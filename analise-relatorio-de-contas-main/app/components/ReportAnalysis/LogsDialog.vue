<script setup lang="ts">
import { AlertTriangle, CheckCircle, ChevronDown, ChevronRight, Clock, Download, FileText, Pencil } from 'lucide-vue-next'

interface LogEntry {
  timestamp: string
  phase: 'parsing' | 'classification' | 'extraction' | 'validation' | 'correction' | 'pipeline' | 'user-correction'
  event: string
  data?: Record<string, unknown>
  durationMs?: number
}

interface ExtractionLogs {
  startedAt: string
  completedAt?: string
  totalDurationMs?: number
  pipelineSummary?: {
    totalPages: number
    parsedTextPages: number
    classificationMethod: 'text' | 'vision' | 'small-pdf-skip'
    classifiedPages: {
      incomeStatement: number[]
      balanceSheet: number[]
      cashFlow: number[]
    }
    correctionAttempts: number
    finalValidationErrors: number
    finalValidationWarnings: number
  }
  entries: LogEntry[]
}

const props = defineProps<{
  analysisId: string
}>()

const open = defineModel<boolean>('open', { default: false })

const { t } = useI18n()

const logs = ref<ExtractionLogs | null>(null)
const loading = ref(false)
const error = ref<string | null>(null)
const expandedEntries = ref<Set<number>>(new Set())

watch(open, async (isOpen) => {
  if (isOpen && !logs.value) {
    loading.value = true
    error.value = null
    try {
      logs.value = await $fetch<ExtractionLogs>(`/api/report-analyses/${props.analysisId}/logs`)
    }
    catch {
      error.value = t('reportAnalysis.logsUnavailable')
    }
    finally {
      loading.value = false
    }
  }
})

function toggleEntry(index: number) {
  if (expandedEntries.value.has(index)) {
    expandedEntries.value.delete(index)
  }
  else {
    expandedEntries.value.add(index)
  }
}

function formatDuration(ms: number): string {
  if (ms < 1000)
    return `${ms}ms`
  return `${(ms / 1000).toFixed(1)}s`
}

function formatTimestamp(iso: string): string {
  return new Date(iso).toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
}

const phaseColor: Record<string, string> = {
  'parsing': 'text-cyan-600 dark:text-cyan-400 bg-cyan-500/10',
  'classification': 'text-blue-600 dark:text-blue-400 bg-blue-500/10',
  'extraction': 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10',
  'validation': 'text-amber-600 dark:text-amber-400 bg-amber-500/10',
  'correction': 'text-orange-600 dark:text-orange-400 bg-orange-500/10',
  'pipeline': 'text-violet-600 dark:text-violet-400 bg-violet-500/10',
  'user-correction': 'text-rose-600 dark:text-rose-400 bg-rose-500/10',
}

const userCorrectionEntries = computed(() => {
  if (!logs.value)
    return []
  return logs.value.entries.filter(e => e.phase === 'user-correction')
})

function downloadLogs() {
  if (!logs.value)
    return
  const blob = new Blob([JSON.stringify(logs.value, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `extraction-logs-${props.analysisId}.json`
  link.click()
  URL.revokeObjectURL(url)
}
</script>

<template>
  <UIDialog v-model:open="open">
    <UIDialogScrollContent class="max-w-3xl max-h-[85vh]">
      <UIDialogHeader>
        <div class="flex items-center justify-between">
          <UIDialogTitle class="flex items-center gap-2">
            <FileText class="h-4 w-4" />
            {{ t('reportAnalysis.extractionLogs') }}
          </UIDialogTitle>
          <UIButton
            v-if="logs"
            type="button"
            variant="outline"
            size="sm"
            @click="downloadLogs"
          >
            <Download class="h-3.5 w-3.5 mr-1.5" />
            {{ t('reportAnalysis.logsDownload') }}
          </UIButton>
        </div>
        <UIDialogDescription>
          {{ t('reportAnalysis.logsDescription') }}
        </UIDialogDescription>
      </UIDialogHeader>

      <!-- Loading -->
      <div v-if="loading" class="py-12 flex items-center justify-center">
        <div class="animate-pulse text-muted-foreground text-sm">
          {{ t('common.loading') }}
        </div>
      </div>

      <!-- Error -->
      <div v-else-if="error" class="py-8 text-center text-muted-foreground text-sm">
        {{ error }}
      </div>

      <!-- Logs content -->
      <div v-else-if="logs" class="space-y-5 mt-2">
        <!-- Pipeline Summary -->
        <div v-if="logs.pipelineSummary" class="rounded-lg border border-border bg-muted/30 p-4 space-y-3">
          <h3 class="text-sm font-semibold">
            {{ t('reportAnalysis.logsSummary') }}
          </h3>

          <div class="grid grid-cols-2 sm:grid-cols-3 gap-3 text-sm">
            <div>
              <span class="text-muted-foreground">{{ t('reportAnalysis.logsTotalPages') }}</span>
              <p class="font-mono font-medium">
                {{ logs.pipelineSummary.totalPages }}
              </p>
            </div>
            <div>
              <span class="text-muted-foreground">{{ t('reportAnalysis.logsTextPages') }}</span>
              <p class="font-mono font-medium">
                {{ logs.pipelineSummary.parsedTextPages }}
              </p>
            </div>
            <div>
              <span class="text-muted-foreground">{{ t('reportAnalysis.logsClassification') }}</span>
              <p class="font-mono font-medium">
                {{ logs.pipelineSummary.classificationMethod }}
              </p>
            </div>
            <div>
              <span class="text-muted-foreground">{{ t('reportAnalysis.logsCorrections') }}</span>
              <p class="font-mono font-medium">
                {{ logs.pipelineSummary.correctionAttempts }}
              </p>
            </div>
            <div>
              <span class="text-muted-foreground flex items-center gap-1">
                <AlertTriangle class="h-3 w-3" />
                {{ t('reportAnalysis.logsErrors') }}
              </span>
              <p class="font-mono font-medium" :class="logs.pipelineSummary.finalValidationErrors > 0 ? 'text-destructive' : 'text-emerald-600 dark:text-emerald-400'">
                {{ logs.pipelineSummary.finalValidationErrors }}
              </p>
            </div>
            <div>
              <span class="text-muted-foreground flex items-center gap-1">
                <CheckCircle class="h-3 w-3" />
                {{ t('reportAnalysis.logsDuration') }}
              </span>
              <p class="font-mono font-medium">
                {{ logs.totalDurationMs ? formatDuration(logs.totalDurationMs) : '—' }}
              </p>
            </div>
          </div>

          <!-- Classified pages -->
          <div class="text-sm space-y-1 pt-1 border-t border-border/50">
            <div class="flex items-center gap-2">
              <span class="text-muted-foreground w-36">{{ t('reportAnalysis.incomeStatement') }}:</span>
              <span class="font-mono text-xs">{{ logs.pipelineSummary.classifiedPages.incomeStatement.length ? `p. ${logs.pipelineSummary.classifiedPages.incomeStatement.join(', ')}` : '—' }}</span>
            </div>
            <div class="flex items-center gap-2">
              <span class="text-muted-foreground w-36">{{ t('reportAnalysis.balanceSheet') }}:</span>
              <span class="font-mono text-xs">{{ logs.pipelineSummary.classifiedPages.balanceSheet.length ? `p. ${logs.pipelineSummary.classifiedPages.balanceSheet.join(', ')}` : '—' }}</span>
            </div>
            <div class="flex items-center gap-2">
              <span class="text-muted-foreground w-36">{{ t('reportAnalysis.cashFlow') }}:</span>
              <span class="font-mono text-xs">{{ logs.pipelineSummary.classifiedPages.cashFlow.length ? `p. ${logs.pipelineSummary.classifiedPages.cashFlow.join(', ')}` : '—' }}</span>
            </div>
          </div>
        </div>

        <!-- User Corrections Notice -->
        <div v-if="userCorrectionEntries.length > 0" class="rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50/50 dark:bg-rose-950/20 p-4 space-y-2">
          <h3 class="text-sm font-semibold flex items-center gap-2 text-rose-700 dark:text-rose-300">
            <Pencil class="h-3.5 w-3.5" />
            {{ t('reportAnalysis.logsUserCorrections') }}
          </h3>
          <p class="text-xs text-rose-600 dark:text-rose-400">
            {{ t('reportAnalysis.logsUserCorrectionsDescription') }}
          </p>
          <div
            v-for="entry in userCorrectionEntries"
            :key="entry.timestamp"
            class="text-sm space-y-1"
          >
            <div
              v-for="(change, idx) in (entry.data?.changes as Array<{ field: string, year: string, aiValue: unknown, userValue: unknown }> || [])"
              :key="idx"
              class="flex items-center gap-2 font-mono text-xs"
            >
              <span class="text-muted-foreground w-28 truncate">{{ change.year }}.{{ change.field }}</span>
              <span class="text-rose-500 line-through">{{ change.aiValue ?? 'null' }}</span>
              <span class="text-muted-foreground">→</span>
              <span class="text-emerald-600 dark:text-emerald-400 font-semibold">{{ change.userValue ?? 'null' }}</span>
            </div>
          </div>
        </div>

        <!-- Timeline entries -->
        <div class="space-y-1">
          <h3 class="text-sm font-semibold mb-2">
            {{ t('reportAnalysis.logsTimeline') }}
          </h3>

          <div
            v-for="(entry, index) in logs.entries"
            :key="index"
            class="rounded-lg border border-border/60 overflow-hidden"
          >
            <button
              type="button"
              class="w-full flex items-center gap-2 px-3 py-2 text-left text-sm hover:bg-muted/50 transition-colors"
              @click="toggleEntry(index)"
            >
              <component
                :is="expandedEntries.has(index) ? ChevronDown : ChevronRight"
                class="h-3.5 w-3.5 text-muted-foreground shrink-0"
              />
              <span
                class="px-1.5 py-0.5 text-xs font-medium rounded shrink-0"
                :class="phaseColor[entry.phase] ?? 'text-muted-foreground bg-muted'"
              >
                {{ entry.phase }}
              </span>
              <span class="truncate flex-1">{{ entry.event }}</span>
              <span v-if="entry.durationMs" class="flex items-center gap-1 text-xs text-muted-foreground shrink-0">
                <Clock class="h-3 w-3" />
                {{ formatDuration(entry.durationMs) }}
              </span>
              <span class="text-xs text-muted-foreground/60 font-mono shrink-0">
                {{ formatTimestamp(entry.timestamp) }}
              </span>
            </button>

            <div v-if="expandedEntries.has(index) && entry.data" class="border-t border-border/40 bg-muted/20 p-3">
              <pre class="text-xs font-mono whitespace-pre-wrap break-all overflow-x-auto max-h-80 text-foreground/80">{{ JSON.stringify(entry.data, null, 2) }}</pre>
            </div>
          </div>
        </div>
      </div>
    </UIDialogScrollContent>
  </UIDialog>
</template>
