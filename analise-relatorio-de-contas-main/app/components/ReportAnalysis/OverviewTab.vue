<script setup lang="ts">
import type { FinancialReportData, YearFinancialData } from '~~/server/types/financial-report'

const props = defineProps<{
  data: FinancialReportData
}>()

const { t } = useI18n()
const { fmt, fmtPercent } = useFinancialFormat()

const c = computed(() => props.data.currentYear)
const p = computed(() => props.data.previousYear)
const year = computed(() => props.data.fiscalYear)
const prevYear = computed(() => props.data.fiscalYear - 1)

function safeSum(...vals: (number | null)[]): number | null {
  const filtered = vals.filter((v): v is number => v !== null)
  return filtered.length > 0 ? filtered.reduce((a, b) => a + b, 0) : null
}

function safeDiv(a: number | null, b: number | null): number | null {
  if (a === null || b === null || b === 0)
    return null
  return a / b
}

function computeMetrics(y: YearFinancialData) {
  const grossProfit = safeSum(y.revenue, y.cogs)
  const ebitda = safeSum(grossProfit, y.sga, y.otherOperating)
  const ebit = safeSum(ebitda, y.depreciation)
  const ebt = safeSum(ebit, y.interestExpense, y.interestIncome)
  const netIncome = safeSum(ebt, y.taxes)
  const totalAssets = safeSum(y.cash, y.accountsReceivable, y.inventories, y.ppe)
  const totalLiabilities = safeSum(y.accountsPayable, y.revolvingCredit, y.longTermDebt)
  const equity = safeSum(y.commonEquity, y.retainedEarnings)
  return { grossProfit, ebitda, ebit, netIncome, totalAssets, totalLiabilities, equity }
}

const cur = computed(() => computeMetrics(c.value))
const prev = computed(() => computeMetrics(p.value))

// --- P&L Cascade bar chart ---
const plData = computed(() => [
  { x: t('reportAnalysis.revenue'), current: Math.abs(c.value.revenue ?? 0), previous: Math.abs(p.value.revenue ?? 0) },
  { x: t('reportAnalysis.grossProfit'), current: Math.abs(cur.value.grossProfit ?? 0), previous: Math.abs(prev.value.grossProfit ?? 0) },
  { x: 'EBITDA', current: Math.abs(cur.value.ebitda ?? 0), previous: Math.abs(prev.value.ebitda ?? 0) },
  { x: 'EBIT', current: Math.abs(cur.value.ebit ?? 0), previous: Math.abs(prev.value.ebit ?? 0) },
  { x: t('reportAnalysis.netIncome'), current: Math.abs(cur.value.netIncome ?? 0), previous: Math.abs(prev.value.netIncome ?? 0) },
])

const plCategories = computed(() => ({
  current: { name: String(year.value), color: 'oklch(52% 0.15 245)' },
  previous: { name: String(prevYear.value), color: 'oklch(72% 0.12 200)' },
}))

const plXFormatter = computed(() => {
  const data = plData.value
  return (i: number) => data[i]?.x ?? ''
})

// --- Margins bar chart ---
const marginsData = computed(() => {
  const cGrossMargin = (safeDiv(cur.value.grossProfit, c.value.revenue) ?? 0) * 100
  const pGrossMargin = (safeDiv(prev.value.grossProfit, p.value.revenue) ?? 0) * 100
  const cEbitdaMargin = (safeDiv(cur.value.ebitda, c.value.revenue) ?? 0) * 100
  const pEbitdaMargin = (safeDiv(prev.value.ebitda, p.value.revenue) ?? 0) * 100
  const cNetMargin = (safeDiv(cur.value.netIncome, c.value.revenue) ?? 0) * 100
  const pNetMargin = (safeDiv(prev.value.netIncome, p.value.revenue) ?? 0) * 100

  return [
    { x: t('reportAnalysis.grossProfit'), current: cGrossMargin, previous: pGrossMargin },
    { x: t('reportAnalysis.ebitdaMargin'), current: cEbitdaMargin, previous: pEbitdaMargin },
    { x: t('reportAnalysis.netMargin'), current: cNetMargin, previous: pNetMargin },
  ]
})

const marginsXFormatter = computed(() => {
  const data = marginsData.value
  return (i: number) => data[i]?.x ?? ''
})

// --- Balance sheet structure bar chart ---
const balanceData = computed(() => [
  {
    x: String(year.value),
    assets: Math.abs(cur.value.totalAssets ?? 0),
    liabilities: Math.abs(cur.value.totalLiabilities ?? 0),
    equity: Math.abs(cur.value.equity ?? 0),
  },
  {
    x: String(prevYear.value),
    assets: Math.abs(prev.value.totalAssets ?? 0),
    liabilities: Math.abs(prev.value.totalLiabilities ?? 0),
    equity: Math.abs(prev.value.equity ?? 0),
  },
])

const balanceCategories = computed(() => ({
  assets: { name: t('reportAnalysis.assets'), color: 'oklch(52% 0.15 245)' },
  liabilities: { name: t('reportAnalysis.liabilities'), color: 'oklch(65% 0.16 310)' },
  equity: { name: t('reportAnalysis.equity'), color: 'oklch(68% 0.14 180)' },
}))

const balanceXFormatter = computed(() => {
  const data = balanceData.value
  return (i: number) => data[i]?.x ?? ''
})

// --- Assets composition donut ---
const donutValues = computed(() => {
  const items = [
    Math.abs(c.value.cash ?? 0),
    Math.abs(c.value.accountsReceivable ?? 0),
    Math.abs(c.value.inventories ?? 0),
    Math.abs(c.value.ppe ?? 0),
  ]
  return items
})

const donutCategories = computed(() => ({
  0: { name: t('reportAnalysis.cash'), color: 'oklch(52% 0.15 245)' },
  1: { name: t('reportAnalysis.accountsReceivable'), color: 'oklch(65% 0.16 310)' },
  2: { name: t('reportAnalysis.inventories'), color: 'oklch(68% 0.14 180)' },
  3: { name: t('reportAnalysis.ppe'), color: 'oklch(72% 0.12 200)' },
}))

const currencyYFormatter = computed(() => {
  const currency = props.data.currency
  return (v: number) => fmt(v, currency)
})

function percentYFormatter(v: number) {
  return fmtPercent(v)
}
</script>

<template>
  <div class="p-6 space-y-8">
    <!-- Row 1: P&L Cascade + Margins -->
    <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div class="lg:col-span-2 rounded-lg border border-border p-5">
        <h3 class="text-sm font-semibold text-foreground mb-1">
          {{ t('reportAnalysis.incomeStatement') }}
        </h3>
        <p class="text-xs text-muted-foreground mb-4">
          {{ year }} vs {{ prevYear }} ({{ data.currency }})
        </p>
        <BarChart
          :data="plData"
          :categories="plCategories"
          :y-axis="['current', 'previous']"
          x-axis="x"
          :height="280"
          :x-formatter="plXFormatter"
          :y-formatter="currencyYFormatter"
          legend-style="margin-top: 10px; padding-top: 10px; border-top: 1px solid var(--color-border); justify-content: flex-end"
        />
      </div>

      <div class="rounded-lg border border-border p-5">
        <h3 class="text-sm font-semibold text-foreground mb-1">
          {{ t('reportAnalysis.ratios') }}
        </h3>
        <p class="text-xs text-muted-foreground mb-4">
          {{ t('reportAnalysis.ebitdaMargin') }} &amp; {{ t('reportAnalysis.netMargin') }}
        </p>
        <BarChart
          :data="marginsData"
          :categories="plCategories"
          :y-axis="['current', 'previous']"
          x-axis="x"
          :height="280"
          :x-formatter="marginsXFormatter"
          :y-formatter="percentYFormatter"
          legend-style="margin-top: 10px; padding-top: 10px; border-top: 1px solid var(--color-border); justify-content: flex-end"
        />
      </div>
    </div>

    <!-- Row 2: Balance sheet structure + Asset composition -->
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <div class="rounded-lg border border-border p-5">
        <h3 class="text-sm font-semibold text-foreground mb-1">
          {{ t('reportAnalysis.balanceSheet') }}
        </h3>
        <p class="text-xs text-muted-foreground mb-4">
          {{ t('reportAnalysis.assets') }}, {{ t('reportAnalysis.liabilities') }} &amp; {{ t('reportAnalysis.equity') }}
        </p>
        <BarChart
          :data="balanceData"
          :categories="balanceCategories"
          :y-axis="['assets', 'liabilities', 'equity']"
          x-axis="x"
          :height="260"
          :x-formatter="balanceXFormatter"
          :y-formatter="currencyYFormatter"
          legend-style="margin-top: 10px; padding-top: 10px; border-top: 1px solid var(--color-border); justify-content: flex-end"
        />
      </div>

      <div class="rounded-lg border border-border p-5">
        <h3 class="text-sm font-semibold text-foreground mb-1">
          {{ t('reportAnalysis.assets') }}
        </h3>
        <p class="text-xs text-muted-foreground mb-4">
          {{ year }} ({{ data.currency }})
        </p>
        <DonutChart
          :data="donutValues"
          :categories="donutCategories"
          :radius="100"
          :height="260"
          legend-style="margin-top: 10px; padding-top: 10px; border-top: 1px solid var(--color-border); justify-content: flex-end"
        />
      </div>
    </div>
  </div>
</template>
