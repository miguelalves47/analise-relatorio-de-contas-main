<script setup lang="ts">
import type { FinancialReportData } from '~~/server/types/financial-report'

const props = defineProps<{
  data: FinancialReportData
}>()

const { t } = useI18n()
const { fmt } = useFinancialFormat()

const c = computed(() => props.data.currentYear)
const p = computed(() => props.data.previousYear)

function safeSum(...vals: (number | null)[]): number | null {
  const filtered = vals.filter((v): v is number => v !== null)
  return filtered.length > 0 ? filtered.reduce((a, b) => a + b, 0) : null
}

function computedNetIncome(year: typeof c.value) {
  const grossProfit = safeSum(year.revenue, year.cogs)
  const ebitda = safeSum(grossProfit, year.sga, year.otherOperating)
  const ebit = safeSum(ebitda, year.depreciation)
  const ebt = safeSum(ebit, year.interestExpense, year.interestIncome)
  return safeSum(ebt, year.taxes)
}

const sections = computed(() => [
  {
    title: t('reportAnalysis.operatingFlows'),
    rows: [
      { label: t('reportAnalysis.netIncome'), current: computedNetIncome(c.value), previous: computedNetIncome(p.value) },
      { label: t('reportAnalysis.depreciation'), current: c.value.depreciation ? -c.value.depreciation : null, previous: p.value.depreciation ? -p.value.depreciation : null },
    ],
  },
  {
    title: t('reportAnalysis.investmentFlows'),
    rows: [
      { label: t('reportAnalysis.capex'), current: c.value.capex, previous: p.value.capex },
    ],
  },
  {
    title: t('reportAnalysis.financingFlows'),
    rows: [
      { label: t('reportAnalysis.dividends'), current: c.value.dividends, previous: p.value.dividends },
    ],
  },
])

const cashBalance = computed(() => ({
  beginning: { current: c.value.cashBeginning, previous: p.value.cashBeginning },
  ending: { current: c.value.cash, previous: p.value.cash },
  change: {
    current: safeSum(c.value.cash, c.value.cashBeginning ? -c.value.cashBeginning : null),
    previous: safeSum(p.value.cash, p.value.cashBeginning ? -p.value.cashBeginning : null),
  },
}))
</script>

<template>
  <table class="w-full">
    <thead>
      <tr class="border-b border-border bg-muted/40">
        <th class="text-left text-sm font-medium text-muted-foreground py-3.5 px-6">
          {{ t('reportAnalysis.cashFlow') }}
        </th>
        <th class="text-right text-sm font-medium text-muted-foreground py-3.5 px-6 w-44">
          {{ data.fiscalYear }} <span class="font-normal">({{ data.currency }})</span>
        </th>
        <th class="text-right text-sm font-medium text-muted-foreground py-3.5 px-6 w-44">
          {{ data.fiscalYear - 1 }} <span class="font-normal">({{ data.currency }})</span>
        </th>
      </tr>
    </thead>
    <tbody>
      <template v-for="(section, sIdx) in sections" :key="section.title">
        <!-- Section header -->
        <tr class="border-b border-border/50" :class="sIdx > 0 ? 'border-t border-border' : ''">
          <td colspan="3" class="py-3.5 px-6 text-sm font-semibold text-muted-foreground">
            {{ section.title }}
          </td>
        </tr>
        <!-- Data rows -->
        <tr
          v-for="row in section.rows"
          :key="row.label"
          class="border-b border-border/50 transition-colors hover:bg-muted/30"
        >
          <td class="py-3.5 pl-10 pr-6 text-sm">
            {{ row.label }}
          </td>
          <td class="py-3.5 px-6 text-right tabular-nums font-mono text-sm">
            {{ fmt(row.current, data.currency) }}
          </td>
          <td class="py-3.5 px-6 text-right tabular-nums font-mono text-sm text-muted-foreground">
            {{ fmt(row.previous, data.currency) }}
          </td>
        </tr>
      </template>

      <!-- Cash Balance section header -->
      <tr class="border-t border-border border-b border-border/50">
        <td colspan="3" class="py-3.5 px-6 text-sm font-semibold text-muted-foreground">
          {{ t('reportAnalysis.cashBalance') }}
        </td>
      </tr>
      <!-- Cash Balance rows -->
      <tr class="border-b border-border/50 transition-colors hover:bg-muted/30">
        <td class="py-3.5 pl-10 pr-6 text-sm">
          {{ t('reportAnalysis.beginningPeriod') }}
        </td>
        <td class="py-3.5 px-6 text-right tabular-nums font-mono text-sm">
          {{ fmt(cashBalance.beginning.current, data.currency) }}
        </td>
        <td class="py-3.5 px-6 text-right tabular-nums font-mono text-sm text-muted-foreground">
          {{ fmt(cashBalance.beginning.previous, data.currency) }}
        </td>
      </tr>
      <tr class="border-b border-border/50 transition-colors hover:bg-muted/30">
        <td class="py-3.5 pl-10 pr-6 text-sm">
          {{ t('reportAnalysis.change') }}
        </td>
        <td class="py-3.5 px-6 text-right tabular-nums font-mono text-sm">
          {{ fmt(cashBalance.change.current, data.currency) }}
        </td>
        <td class="py-3.5 px-6 text-right tabular-nums font-mono text-sm text-muted-foreground">
          {{ fmt(cashBalance.change.previous, data.currency) }}
        </td>
      </tr>
      <!-- Cash Balance total — last row -->
      <tr class="bg-muted/40">
        <td class="py-3.5 px-6 text-sm font-semibold">
          {{ t('reportAnalysis.endPeriod') }}
        </td>
        <td class="py-3.5 px-6 text-right tabular-nums font-mono text-sm font-semibold">
          {{ fmt(cashBalance.ending.current, data.currency) }}
        </td>
        <td class="py-3.5 px-6 text-right tabular-nums font-mono text-sm font-semibold text-muted-foreground">
          {{ fmt(cashBalance.ending.previous, data.currency) }}
        </td>
      </tr>
    </tbody>
  </table>
</template>
