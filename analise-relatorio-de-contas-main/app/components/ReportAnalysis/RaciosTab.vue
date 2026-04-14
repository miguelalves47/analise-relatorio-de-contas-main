<script setup lang="ts">
import type { FinancialReportData } from '~~/server/types/financial-report'

const props = defineProps<{
  data: FinancialReportData
}>()

const { t } = useI18n()

const c = computed(() => props.data.currentYear)
const p = computed(() => props.data.previousYear)

function safeSum(...vals: (number | null)[]): number | null {
  const filtered = vals.filter((v): v is number => v !== null)
  return filtered.length > 0 ? filtered.reduce((a, b) => a + b, 0) : null
}

function safeDiv(a: number | null, b: number | null): number | null {
  if (a === null || b === null || b === 0)
    return null
  return a / b
}

function computeRatios(year: typeof c.value) {
  const totalAssets = safeSum(year.cash, year.accountsReceivable, year.inventories, year.ppe)
  const currentAssets = safeSum(year.cash, year.accountsReceivable, year.inventories)
  const currentLiabilities = safeSum(year.accountsPayable, year.revolvingCredit)
  const totalLiabilities = safeSum(year.accountsPayable, year.revolvingCredit, year.longTermDebt)
  const equity = safeSum(year.commonEquity, year.retainedEarnings)
  const grossProfit = safeSum(year.revenue, year.cogs)
  const ebitda = safeSum(grossProfit, year.sga, year.otherOperating)
  const ebit = safeSum(ebitda, year.depreciation)
  const ebt = safeSum(ebit, year.interestExpense, year.interestIncome)
  const netIncome = safeSum(ebt, year.taxes)

  return {
    currentRatio: safeDiv(currentAssets, currentLiabilities),
    autonomiaFinanceira: safeDiv(equity, totalAssets) !== null ? safeDiv(equity, totalAssets)! * 100 : null,
    solvabilidade: safeDiv(equity, totalLiabilities) !== null ? safeDiv(equity, totalLiabilities)! * 100 : null,
    roe: safeDiv(netIncome, equity) !== null ? safeDiv(netIncome, equity)! * 100 : null,
    roa: safeDiv(netIncome, totalAssets) !== null ? safeDiv(netIncome, totalAssets)! * 100 : null,
    ebitdaMargin: year.revenue ? safeDiv(ebitda, year.revenue) !== null ? safeDiv(ebitda, year.revenue)! * 100 : null : null,
    netMargin: year.revenue ? safeDiv(netIncome, year.revenue) !== null ? safeDiv(netIncome, year.revenue)! * 100 : null : null,
  }
}

const currentRatios = computed(() => computeRatios(c.value))
const previousRatios = computed(() => computeRatios(p.value))

const ratioCards = computed(() => [
  {
    label: t('reportAnalysis.currentRatio'),
    current: currentRatios.value.currentRatio,
    previous: previousRatios.value.currentRatio,
    format: 'number' as const,
    suffix: 'x',
  },
  {
    label: t('reportAnalysis.financialAutonomy'),
    current: currentRatios.value.autonomiaFinanceira,
    previous: previousRatios.value.autonomiaFinanceira,
    format: 'percentage' as const,
  },
  {
    label: t('reportAnalysis.solvency'),
    current: currentRatios.value.solvabilidade,
    previous: previousRatios.value.solvabilidade,
    format: 'percentage' as const,
  },
  {
    label: t('reportAnalysis.roe'),
    current: currentRatios.value.roe,
    previous: previousRatios.value.roe,
    format: 'percentage' as const,
  },
  {
    label: t('reportAnalysis.roa'),
    current: currentRatios.value.roa,
    previous: previousRatios.value.roa,
    format: 'percentage' as const,
  },
  {
    label: t('reportAnalysis.ebitdaMargin'),
    current: currentRatios.value.ebitdaMargin,
    previous: previousRatios.value.ebitdaMargin,
    format: 'percentage' as const,
  },
  {
    label: t('reportAnalysis.netMargin'),
    current: currentRatios.value.netMargin,
    previous: previousRatios.value.netMargin,
    format: 'percentage' as const,
  },
])
</script>

<template>
  <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
    <ReportAnalysisKpiCard
      v-for="ratio in ratioCards"
      :key="ratio.label"
      :label="ratio.label"
      :value="ratio.current"
      :previous-value="ratio.previous"
      :format="ratio.format"
      :suffix="ratio.suffix"
    />
  </div>
</template>
