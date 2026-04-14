<script setup lang="ts">
import type { ConfidenceLevel, FinancialReportData, SourcePages, YearConfidence, YearFinancialData } from '~~/server/types/financial-report'
import { AlertTriangle, Check, CircleAlert, Eye, ZoomIn, ZoomOut } from 'lucide-vue-next'
import { toast } from 'vue-sonner'

const props = defineProps<{
  analysisId: string
  data: FinancialReportData
  pageCount: number
}>()

// expose simple bindings for template usage
const analysisId = props.analysisId

const emit = defineEmits<{
  confirmed: []
}>()

const { t } = useI18n()

// Local mutable copy of extracted data
const editableData = ref<FinancialReportData>(JSON.parse(JSON.stringify(props.data)))
const isConfirming = ref(false)

// Page image viewer
const selectedPage = ref(1)
const zoomLevel = ref(1)

const sourcePages = computed(() => editableData.value.sourcePages as SourcePages | undefined)
const confidence = computed(() => editableData.value.confidence)

// Current section for page navigation
const activeSection = ref<'incomeStatement' | 'balanceSheet' | 'cashFlow'>('incomeStatement')

// Auto-select the first relevant page for the active section
watch(activeSection, (section) => {
  const pages = sourcePages.value?.[section]
  if (pages?.length) {
    selectedPage.value = pages[0]
  }
}, { immediate: true })

// Count warnings
const warningCount = computed(() => {
  let count = 0
  const conf = confidence.value
  if (!conf)
    return 0
  for (const year of [conf.currentYear, conf.previousYear] as YearConfidence[]) {
    if (!year)
      continue
    for (const field of Object.values(year)) {
      if (field.level === 'low' || field.level === 'medium')
        count++
    }
  }
  return count
})

function getConfidence(yearKey: 'currentYear' | 'previousYear', field: keyof YearFinancialData): ConfidenceLevel | undefined {
  return confidence.value?.[yearKey]?.[field]?.level
}

function confidenceColor(level: ConfidenceLevel | undefined) {
  switch (level) {
    case 'low': return 'text-red-500 bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-800'
    case 'medium': return 'text-amber-500 bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800'
    default: return ''
  }
}

function confidenceIcon(level: ConfidenceLevel | undefined) {
  switch (level) {
    case 'low': return CircleAlert
    case 'medium': return AlertTriangle
    default: return null
  }
}

function confidenceLabel(level: ConfidenceLevel | undefined) {
  switch (level) {
    case 'low': return t('reportAnalysis.confidenceLow')
    case 'medium': return t('reportAnalysis.confidenceMedium')
    case 'high': return t('reportAnalysis.confidenceHigh')
    default: return ''
  }
}

// Editable fields per section
const incomeStatementFields: { key: keyof YearFinancialData, label: string }[] = [
  { key: 'revenue', label: 'reportAnalysis.salesAndServices' },
  { key: 'cogs', label: 'reportAnalysis.cogs' },
  { key: 'sga', label: 'reportAnalysis.sgaExpenses' },
  { key: 'otherOperating', label: 'reportAnalysis.otherOperating' },
  { key: 'depreciation', label: 'reportAnalysis.depreciation' },
  { key: 'interestExpense', label: 'reportAnalysis.interestExpense' },
  { key: 'interestIncome', label: 'reportAnalysis.interestIncome' },
  { key: 'taxes', label: 'reportAnalysis.taxes' },
]

const balanceSheetFields: { key: keyof YearFinancialData, label: string }[] = [
  { key: 'cash', label: 'reportAnalysis.cashAndDeposits' },
  { key: 'accountsReceivable', label: 'reportAnalysis.accountsReceivable' },
  { key: 'inventories', label: 'reportAnalysis.inventories' },
  { key: 'ppe', label: 'reportAnalysis.ppe' },
  { key: 'accountsPayable', label: 'reportAnalysis.accountsPayable' },
  { key: 'revolvingCredit', label: 'reportAnalysis.currentBorrowings' },
  { key: 'longTermDebt', label: 'reportAnalysis.nonCurrentBorrowings' },
  { key: 'commonEquity', label: 'reportAnalysis.commonEquity' },
  { key: 'retainedEarnings', label: 'reportAnalysis.retainedEarnings' },
]

const cashFlowFields: { key: keyof YearFinancialData, label: string }[] = [
  { key: 'capex', label: 'reportAnalysis.capex' },
  { key: 'dividends', label: 'reportAnalysis.dividends' },
  { key: 'cashBeginning', label: 'reportAnalysis.beginningPeriod' },
]

const sections = computed(() => [
  { key: 'incomeStatement' as const, label: t('reportAnalysis.incomeStatement'), fields: incomeStatementFields },
  { key: 'balanceSheet' as const, label: t('reportAnalysis.balanceSheet'), fields: balanceSheetFields },
  { key: 'cashFlow' as const, label: t('reportAnalysis.cashFlow'), fields: cashFlowFields },
])

function updateField(yearKey: 'currentYear' | 'previousYear', field: keyof YearFinancialData, value: string) {
  const num = value === '' || value === '-' ? null : Number.parseFloat(value)
  ;(editableData.value[yearKey] as any)[field] = Number.isNaN(num as number) ? null : num
}

async function confirmAnalysis() {
  isConfirming.value = true
  try {
    await $fetch(`/api/report-analyses/${props.analysisId}/confirm`, {
      method: 'POST',
      body: { extractedData: editableData.value },
    })
    toast.success(t('reportAnalysis.reviewConfirmed'))
    emit('confirmed')
  }
  catch {
    toast.error(t('reportAnalysis.reviewConfirmFailed'))
  }
  finally {
    isConfirming.value = false
  }
}

function formatValue(val: number | null): string {
  if (val === null || val === undefined)
    return ''
  return String(val)
}
</script>

<template>
  <div>
    <!-- Review header -->
    <div class="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/50 dark:bg-amber-950/20 p-4 mb-6">
      <div class="flex items-center justify-between">
        <div class="flex items-center gap-2">
          <Eye class="h-5 w-5 text-amber-600 dark:text-amber-400" />
          <div>
            <p class="text-sm font-semibold text-amber-800 dark:text-amber-200">
              {{ t('reportAnalysis.reviewTitle') }}
            </p>
            <p class="text-xs text-amber-600 dark:text-amber-400">
              {{ warningCount > 0
                ? t('reportAnalysis.reviewWarnings', { count: warningCount })
                : t('reportAnalysis.reviewNoWarnings') }}
            </p>
          </div>
        </div>
        <UIButton
          type="button"
          size="sm"
          :disabled="isConfirming"
          @click="confirmAnalysis"
        >
          <Check class="h-4 w-4 mr-1" />
          {{ isConfirming ? t('common.loading') : t('reportAnalysis.confirmAnalysis') }}
        </UIButton>
      </div>
    </div>

    <!-- Main layout: Page image (left) + Data table (right) -->
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <!-- Left: PDF page viewer -->
      <div class="rounded-xl border border-border bg-card overflow-hidden sticky top-4 self-start">
        <div class="flex items-center justify-between px-4 py-3 border-b border-border bg-muted/50">
          <div class="flex items-center gap-2">
            <span class="text-sm font-medium">{{ t('reportAnalysis.sourcePage') }}</span>
            <select
              v-model.number="selectedPage"
              class="text-sm border border-border rounded-md px-2 py-1 bg-background"
            >
              <option v-for="p in pageCount" :key="p" :value="p">
                {{ t('reportAnalysis.pageN', { n: p }) }}
              </option>
            </select>
          </div>
          <div class="flex items-center gap-1">
            <button
              type="button"
              class="p-1.5 rounded-md hover:bg-muted text-muted-foreground"
              :disabled="zoomLevel <= 0.5"
              @click="zoomLevel = Math.max(0.5, zoomLevel - 0.25)"
            >
              <ZoomOut class="h-4 w-4" />
            </button>
            <span class="text-xs text-muted-foreground w-10 text-center font-mono">{{ Math.round(zoomLevel * 100) }}%</span>
            <button
              type="button"
              class="p-1.5 rounded-md hover:bg-muted text-muted-foreground"
              :disabled="zoomLevel >= 3"
              @click="zoomLevel = Math.min(3, zoomLevel + 0.25)"
            >
              <ZoomIn class="h-4 w-4" />
            </button>
          </div>
        </div>
        <div class="overflow-auto max-h-[70vh] bg-muted/30 p-2">
          <img
            :src="`/api/report-analyses/${analysisId}/pages/${selectedPage}`"
            :style="{ transform: `scale(${zoomLevel})`, transformOrigin: 'top left' }"
            class="w-full transition-transform"
            :alt="`Page ${selectedPage}`"
          >
        </div>
        <!-- Quick page buttons for source pages -->
        <div v-if="sourcePages" class="flex items-center gap-2 px-4 py-2 border-t border-border bg-muted/30">
          <span class="text-xs text-muted-foreground shrink-0">{{ t('reportAnalysis.jumpTo') }}:</span>
          <div class="flex flex-wrap gap-1">
            <button
              v-for="section in sections"
              :key="section.key"
              type="button"
              class="text-xs px-2 py-0.5 rounded-md transition-colors"
              :class="activeSection === section.key ? 'bg-primary text-primary-foreground' : 'bg-muted hover:bg-muted/80 text-muted-foreground'"
              @click="activeSection = section.key"
            >
              {{ section.label }}
            </button>
          </div>
        </div>
      </div>

      <!-- Right: Editable data tables -->
      <div class="space-y-6">
        <div v-for="section in sections" :key="section.key" class="rounded-xl border border-border overflow-hidden">
          <div class="px-4 py-3 bg-muted/50 border-b border-border">
            <h3 class="text-sm font-semibold">
              {{ section.label }}
            </h3>
          </div>

          <table class="w-full text-sm">
            <thead>
              <tr class="border-b border-border bg-muted/30">
                <th class="text-left px-4 py-2 font-medium text-muted-foreground w-1/3">
                  {{ t('reportAnalysis.field') }}
                </th>
                <th class="text-right px-4 py-2 font-medium text-muted-foreground">
                  {{ editableData.fiscalYear - 1 }}
                </th>
                <th class="text-right px-4 py-2 font-medium text-muted-foreground">
                  {{ editableData.fiscalYear }}
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="field in section.fields"
                :key="field.key"
                class="border-b border-border/50 last:border-0"
              >
                <td class="px-4 py-2 text-muted-foreground">
                  {{ t(field.label) }}
                </td>
                <td class="px-2 py-1.5">
                  <div class="relative">
                    <input
                      type="text"
                      inputmode="decimal"
                      :value="formatValue(editableData.previousYear[field.key])"
                      class="w-full text-right px-2 py-1 rounded-md border text-sm font-mono transition-colors focus:outline-none focus:ring-1 focus:ring-primary"
                      :class="confidenceColor(getConfidence('previousYear', field.key)) || 'border-border bg-background'"
                      @input="updateField('previousYear', field.key, ($event.target as HTMLInputElement).value)"
                    >
                    <component
                      :is="confidenceIcon(getConfidence('previousYear', field.key))"
                      v-if="confidenceIcon(getConfidence('previousYear', field.key))"
                      class="absolute left-1.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5"
                      :class="getConfidence('previousYear', field.key) === 'low' ? 'text-red-500' : 'text-amber-500'"
                      :title="confidenceLabel(getConfidence('previousYear', field.key))"
                    />
                  </div>
                </td>
                <td class="px-2 py-1.5">
                  <div class="relative">
                    <input
                      type="text"
                      inputmode="decimal"
                      :value="formatValue(editableData.currentYear[field.key])"
                      class="w-full text-right px-2 py-1 rounded-md border text-sm font-mono transition-colors focus:outline-none focus:ring-1 focus:ring-primary"
                      :class="confidenceColor(getConfidence('currentYear', field.key)) || 'border-border bg-background'"
                      @input="updateField('currentYear', field.key, ($event.target as HTMLInputElement).value)"
                    >
                    <component
                      :is="confidenceIcon(getConfidence('currentYear', field.key))"
                      v-if="confidenceIcon(getConfidence('currentYear', field.key))"
                      class="absolute left-1.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5"
                      :class="getConfidence('currentYear', field.key) === 'low' ? 'text-red-500' : 'text-amber-500'"
                      :title="confidenceLabel(getConfidence('currentYear', field.key))"
                    />
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- Confirm button at bottom -->
        <div class="flex justify-end pb-4">
          <UIButton
            type="button"
            :disabled="isConfirming"
            @click="confirmAnalysis"
          >
            <Check class="h-4 w-4 mr-1" />
            {{ isConfirming ? t('common.loading') : t('reportAnalysis.confirmAnalysis') }}
          </UIButton>
        </div>
      </div>
    </div>
  </div>
</template>
