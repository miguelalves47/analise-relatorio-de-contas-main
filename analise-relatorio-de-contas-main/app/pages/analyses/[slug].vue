<script setup lang="ts">
import type { FinancialReportData, YearFinancialData } from '~~/server/types/financial-report'
import { ArrowLeft, Check, Download, FileSearch, Pencil, Plus, RefreshCw, Trash2, X } from 'lucide-vue-next'
import { toast } from 'vue-sonner'

const { t } = useI18n()
const route = useRoute()

const slug = computed(() => route.params.slug as string)

const { data: analysis, refresh } = await useFetch(() => `/api/report-analyses/by-slug/${slug.value}`)
const analysisId = computed(() => analysis.value?.id)

if (!analysis.value) {
  throw createError({ statusCode: 404, statusMessage: 'Analysis not found' })
}

const analysisData = computed(() => analysis.value?.extractedData as FinancialReportData | null)
const isCompleted = computed(() => analysis.value?.status === 'completed' && analysisData.value)
const isPendingReview = computed(() => analysis.value?.status === 'pending_review' && analysisData.value)

useSeoMeta({
  title: () => analysis.value?.title ?? t('analyses.title'),
  ogTitle: () => analysis.value?.title ?? t('analyses.title'),
})

// Inline title editing
const isEditingTitle = ref(false)
const editTitle = ref('')

function startEditingTitle() {
  editTitle.value = analysis.value?.title ?? ''
  isEditingTitle.value = true
  nextTick(() => {
    const input = document.querySelector<HTMLInputElement>('[data-title-input]')
    input?.focus()
    input?.select()
  })
}

async function saveTitle() {
  const newTitle = editTitle.value.trim()
  if (!newTitle || newTitle === analysis.value?.title) {
    isEditingTitle.value = false
    return
  }
  try {
    const updated = await $fetch(`/api/report-analyses/${analysisId.value}`, {
      method: 'PATCH',
      body: { title: newTitle },
    })
    // Navigate to new slug if it changed
    if (updated.slug && updated.slug !== slug.value) {
      await navigateTo(`/analyses/${updated.slug}`, { replace: true })
    }
    else {
      await refresh()
    }
    isEditingTitle.value = false
  }
  catch {
    toast.error(t('analyses.titleUpdateFailed'))
  }
}

function cancelEditingTitle() {
  isEditingTitle.value = false
}

function onTitleKeydown(e: KeyboardEvent) {
  if (e.key === 'Enter')
    saveTitle()
  if (e.key === 'Escape')
    cancelEditingTitle()
}

// SSE for processing state
const sse = useSSE(() => `/api/report-analyses/${analysisId.value}/process`)
const isProcessing = computed(() => analysis.value?.status === 'processing' || analysis.value?.status === 'pending')
const isFailed = computed(() => analysis.value?.status === 'failed')

// If we land on a pending/processing analysis, start SSE
onMounted(() => {
  if (isProcessing.value) {
    sse.start(async () => {
      await refresh()
      if (analysis.value?.status === 'pending_review') {
        toast.success(t('reportAnalysis.readyForReview'))
      }
      else {
        toast.success(t('reportAnalysis.completed'))
      }
    })
  }
})

// Extraction logs dialog
const showLogsDialog = ref(false)

// Delete analysis
const showDeleteDialog = ref(false)

async function deleteAnalysis() {
  try {
    await $fetch(`/api/report-analyses/${analysisId.value}`, { method: 'DELETE' })
    toast.success(t('analyses.deleteSuccess'))
    await navigateTo('/analyses')
  }
  catch {
    toast.error(t('analyses.deleteFailed'))
  }
}

// Repeat analysis (re-analyze the same document)
const hasDocument = computed(() => analysis.value?.hasDocument)

async function repeatAnalysis() {
  if (!analysis.value?.documentId)
    return
  try {
    const newAnalysis = await $fetch('/api/report-analyses', {
      method: 'POST',
      body: { documentId: analysis.value.documentId, mode: analysis.value.mode ?? 'direct' },
    })
    await navigateTo(`/analyses/${newAnalysis.slug}`)
  }
  catch {
    toast.error(t('reportAnalysis.errorStart'))
  }
}

function downloadExcel() {
  const link = document.createElement('a')
  link.href = `/api/report-analyses/${analysisId.value}/download`
  link.download = `${analysis.value?.title || 'report'}.xlsx`
  link.click()
}

async function onReviewConfirmed() {
  await refresh()
  toast.success(t('reportAnalysis.completed'))
}

function safeSum(...vals: (number | null | undefined)[]): number | null {
  const filtered = vals.filter((v): v is number => v !== null && v !== undefined)
  return filtered.length > 0 ? filtered.reduce((a, b) => a + b, 0) : null
}

function computeNetIncome(year: YearFinancialData): number | null {
  const grossProfit = safeSum(year.revenue, year.cogs)
  const ebitda = safeSum(grossProfit, year.sga, year.otherOperating)
  const ebit = safeSum(ebitda, year.depreciation)
  const ebt = safeSum(ebit, year.interestExpense, year.interestIncome)
  return safeSum(ebt, year.taxes)
}

function computeTotalAssets(year: YearFinancialData): number | null {
  return safeSum(year.cash, year.accountsReceivable, year.inventories, year.ppe)
}
</script>

<template>
  <div>
    <!-- Header -->
    <div class="flex items-start justify-between mb-8">
      <div class="flex items-start gap-3 min-w-0 flex-1">
        <NuxtLink
          to="/analyses"
          class="mt-1.5 rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground shrink-0"
        >
          <ArrowLeft class="h-4 w-4" />
        </NuxtLink>

        <div class="min-w-0 flex-1">
          <!-- Editable title -->
          <div v-if="isEditingTitle" class="flex items-center gap-2">
            <input
              v-model="editTitle"
              data-title-input
              class="text-2xl font-semibold tracking-tight bg-transparent border-b-2 border-primary outline-none w-full max-w-lg"
              @keydown="onTitleKeydown"
              @blur="saveTitle"
            >
            <UIButton type="button" variant="ghost" size="sm" class="h-8 w-8 p-0 shrink-0" @click="saveTitle">
              <Check class="h-4 w-4" />
            </UIButton>
            <UIButton type="button" variant="ghost" size="sm" class="h-8 w-8 p-0 shrink-0" @click="cancelEditingTitle">
              <X class="h-4 w-4" />
            </UIButton>
          </div>
          <div v-else class="flex items-center gap-2 group">
            <h1 class="text-2xl font-semibold tracking-tight truncate">
              {{ analysis?.title }}
            </h1>
            <button
              type="button"
              class="rounded-lg p-1.5 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity hover:bg-muted hover:text-foreground shrink-0"
              @click="startEditingTitle"
            >
              <Pencil class="h-3.5 w-3.5" />
            </button>
          </div>

          <!-- Meta info -->
          <div v-if="(isCompleted || isPendingReview) && analysisData" class="flex items-center gap-2.5 mt-2">
            <span class="text-sm text-muted-foreground font-medium">
              {{ analysisData.companyName }}
            </span>
            <span class="text-muted-foreground/40">|</span>
            <UIBadge variant="outline" class="font-mono text-xs">
              {{ analysisData.fiscalYear }}
            </UIBadge>
            <UIBadge variant="outline" class="font-mono text-xs">
              {{ analysisData.unit }} {{ analysisData.currency }}
            </UIBadge>
            <UIBadge v-if="isPendingReview" variant="secondary" class="text-xs text-amber-600 dark:text-amber-400">
              {{ t('documents.statusPendingReview') }}
            </UIBadge>
          </div>
        </div>
      </div>

      <div class="flex gap-2 shrink-0 ml-4">
        <UIButton v-if="hasDocument" type="button" variant="outline" size="sm" @click="repeatAnalysis">
          <RefreshCw class="h-4 w-4 mr-1" />
          {{ t('reportAnalysis.repeatAnalysis') }}
        </UIButton>
        <NuxtLink to="/">
          <UIButton type="button" variant="outline" size="sm">
            <Plus class="h-4 w-4 mr-1" />
            {{ t('reportAnalysis.newAnalysis') }}
          </UIButton>
        </NuxtLink>
        <UIButton v-if="isCompleted" type="button" size="sm" @click="downloadExcel">
          <Download class="h-4 w-4 mr-1" />
          {{ t('reportAnalysis.downloadExcel') }}
        </UIButton>
        <UIButton
          v-if="isCompleted || isPendingReview || isFailed"
          type="button"
          variant="ghost"
          size="sm"
          :title="t('reportAnalysis.viewLogs')"
          @click="showLogsDialog = true"
        >
          <FileSearch class="h-4 w-4" />
        </UIButton>
        <UIButton type="button" variant="ghost" size="sm" class="text-destructive" @click="showDeleteDialog = true">
          <Trash2 class="h-4 w-4" />
        </UIButton>
      </div>
    </div>

    <!-- Processing State -->
    <ReportAnalysisProcessingState
      v-if="isProcessing || isFailed"
      :progress="sse.progress.value"
      :is-running="sse.isRunning.value"
      :error="sse.error.value || analysis?.errorMessage"
      :logs="sse.logs.value"
      :percent="sse.percent.value"
      @back="navigateTo('/analyses')"
    />

    <!-- Review State (careful mode — pending_review) -->
    <ReportAnalysisReviewState
      v-else-if="isPendingReview && analysisData && analysisId"
      :analysis-id="analysisId"
      :data="analysisData"
      :page-count="analysis?.pageCount ?? 0"
      @confirmed="onReviewConfirmed"
    />

    <!-- Results -->
    <template v-else-if="isCompleted && analysisData">
      <!-- KPI Summary -->
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 mb-10">
        <ReportAnalysisKpiCard
          :label="t('reportAnalysis.revenue')"
          :value="analysisData.currentYear.revenue"
          :previous-value="analysisData.previousYear.revenue"
          format="currency"
          :suffix="analysisData.currency"
        />
        <ReportAnalysisKpiCard
          :label="t('reportAnalysis.netIncome')"
          :value="computeNetIncome(analysisData.currentYear)"
          :previous-value="computeNetIncome(analysisData.previousYear)"
          format="currency"
          :suffix="analysisData.currency"
        />
        <ReportAnalysisKpiCard
          :label="t('reportAnalysis.totalAssets')"
          :value="computeTotalAssets(analysisData.currentYear)"
          :previous-value="computeTotalAssets(analysisData.previousYear)"
          format="currency"
          :suffix="analysisData.currency"
        />
        <ReportAnalysisKpiCard
          :label="t('reportAnalysis.cash')"
          :value="analysisData.currentYear.cash"
          :previous-value="analysisData.previousYear.cash"
          format="currency"
          :suffix="analysisData.currency"
        />
      </div>

      <!-- Tabs -->
      <UITabs default-value="overview" class="w-full">
        <UITabsList class="mb-4">
          <UITabsTrigger value="overview">
            {{ t('reportAnalysis.overview') }}
          </UITabsTrigger>
          <UITabsTrigger value="resultados">
            {{ t('reportAnalysis.incomeStatement') }}
          </UITabsTrigger>
          <UITabsTrigger value="balanco">
            {{ t('reportAnalysis.balanceSheet') }}
          </UITabsTrigger>
          <UITabsTrigger value="fluxos">
            {{ t('reportAnalysis.cashFlow') }}
          </UITabsTrigger>
          <UITabsTrigger value="racios">
            {{ t('reportAnalysis.ratios') }}
          </UITabsTrigger>
        </UITabsList>

        <div class="rounded-xl border border-border bg-card overflow-hidden">
          <UITabsContent value="overview" class="mt-0">
            <ReportAnalysisOverviewTab :data="analysisData" />
          </UITabsContent>
          <UITabsContent value="resultados" class="mt-0">
            <ReportAnalysisResultadosTab :data="analysisData" />
          </UITabsContent>
          <UITabsContent value="balanco" class="mt-0">
            <ReportAnalysisBalancoTab :data="analysisData" />
          </UITabsContent>
          <UITabsContent value="fluxos" class="mt-0">
            <ReportAnalysisFluxosCaixaTab :data="analysisData" />
          </UITabsContent>
          <UITabsContent value="racios" class="mt-0 p-6">
            <ReportAnalysisRaciosTab :data="analysisData" />
          </UITabsContent>
        </div>
      </UITabs>
    </template>

    <!-- Extraction Logs Dialog -->
    <ReportAnalysisLogsDialog v-if="analysisId" v-model:open="showLogsDialog" :analysis-id="analysisId" />

    <!-- Delete Confirmation Dialog -->
    <UIAlertDialog v-model:open="showDeleteDialog">
      <UIAlertDialogContent>
        <UIAlertDialogHeader>
          <UIAlertDialogTitle>{{ t('analyses.deleteAnalysis') }}</UIAlertDialogTitle>
          <UIAlertDialogDescription class="text-sm">
            {{ t('analyses.deleteConfirm', { name: analysis?.title }) }}
          </UIAlertDialogDescription>
        </UIAlertDialogHeader>
        <UIAlertDialogFooter>
          <UIAlertDialogCancel>{{ t('common.cancel') }}</UIAlertDialogCancel>
          <UIAlertDialogAction
            class="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            @click="deleteAnalysis"
          >
            {{ t('common.delete') }}
          </UIAlertDialogAction>
        </UIAlertDialogFooter>
      </UIAlertDialogContent>
    </UIAlertDialog>
  </div>
</template>
