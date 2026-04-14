<script setup lang="ts">
import type { FinancialReportData } from '~~/server/types/financial-report'

const props = defineProps<{
  data: FinancialReportData
}>()

const { t } = useI18n()
const { fmt, yoyFormatted, isPositiveChange } = useFinancialFormat()

const c = computed(() => props.data.currentYear)
const p = computed(() => props.data.previousYear)

function safeSum(...vals: (number | null)[]): number | null {
  const filtered = vals.filter((v): v is number => v !== null)
  return filtered.length > 0 ? filtered.reduce((a, b) => a + b, 0) : null
}

const rows = computed(() => {
  const grossProfit = safeSum(c.value.revenue, c.value.cogs)
  const prevGrossProfit = safeSum(p.value.revenue, p.value.cogs)

  const ebitda = safeSum(grossProfit, c.value.sga, c.value.otherOperating)
  const prevEbitda = safeSum(prevGrossProfit, p.value.sga, p.value.otherOperating)

  const ebit = safeSum(ebitda, c.value.depreciation)
  const prevEbit = safeSum(prevEbitda, p.value.depreciation)

  const ebt = safeSum(ebit, c.value.interestExpense, c.value.interestIncome)
  const prevEbt = safeSum(prevEbit, p.value.interestExpense, p.value.interestIncome)

  const netIncome = safeSum(ebt, c.value.taxes)
  const prevNetIncome = safeSum(prevEbt, p.value.taxes)

  return [
    { label: t('reportAnalysis.salesAndServices'), current: c.value.revenue, previous: p.value.revenue, bold: false },
    { label: t('reportAnalysis.cogs'), current: c.value.cogs, previous: p.value.cogs, bold: false },
    { label: t('reportAnalysis.grossProfit'), current: grossProfit, previous: prevGrossProfit, bold: true },
    { label: t('reportAnalysis.sgaExpenses'), current: c.value.sga, previous: p.value.sga, bold: false },
    { label: t('reportAnalysis.otherOperating'), current: c.value.otherOperating, previous: p.value.otherOperating, bold: false },
    { label: 'EBITDA', current: ebitda, previous: prevEbitda, bold: true },
    { label: t('reportAnalysis.depreciation'), current: c.value.depreciation, previous: p.value.depreciation, bold: false },
    { label: 'EBIT', current: ebit, previous: prevEbit, bold: true },
    { label: t('reportAnalysis.interestExpense'), current: c.value.interestExpense, previous: p.value.interestExpense, bold: false },
    { label: t('reportAnalysis.interestIncome'), current: c.value.interestIncome, previous: p.value.interestIncome, bold: false },
    { label: t('reportAnalysis.ebt'), current: ebt, previous: prevEbt, bold: true },
    { label: t('reportAnalysis.taxes'), current: c.value.taxes, previous: p.value.taxes, bold: false },
    { label: t('reportAnalysis.netIncome'), current: netIncome, previous: prevNetIncome, bold: true },
  ]
})
</script>

<template>
  <table class="w-full">
    <thead>
      <tr class="border-b border-border bg-muted/40">
        <th class="text-left text-sm font-medium text-muted-foreground py-3.5 px-6">
          {{ t('reportAnalysis.incomeStatement') }}
        </th>
        <th class="text-right text-sm font-medium text-muted-foreground py-3.5 px-6 w-44">
          {{ data.fiscalYear }} <span class="font-normal">({{ data.currency }})</span>
        </th>
        <th class="text-right text-sm font-medium text-muted-foreground py-3.5 px-6 w-44">
          {{ data.fiscalYear - 1 }} <span class="font-normal">({{ data.currency }})</span>
        </th>
        <th class="text-right text-sm font-medium text-muted-foreground py-3.5 px-6 w-28">
          {{ t('reportAnalysis.yoyChange') }}
        </th>
      </tr>
    </thead>
    <tbody>
      <tr
        v-for="(row, i) in rows"
        :key="row.label"
        class="border-b border-border/50 transition-colors hover:bg-muted/30"
        :class="[
          row.bold ? 'bg-muted/20' : '',
          i === rows.length - 1 ? 'border-b-0 bg-muted/40' : '',
        ]"
      >
        <td
          class="py-3.5 px-6 text-sm"
          :class="[
            row.bold ? 'font-semibold' : '',
            !row.bold ? 'pl-10' : '',
          ]"
        >
          {{ row.label }}
        </td>
        <td
          class="py-3.5 px-6 text-right tabular-nums font-mono text-sm"
          :class="row.bold ? 'font-semibold' : ''"
        >
          {{ fmt(row.current, data.currency) }}
        </td>
        <td class="py-3.5 px-6 text-right tabular-nums font-mono text-sm text-muted-foreground">
          {{ fmt(row.previous, data.currency) }}
        </td>
        <td class="py-3.5 px-6 text-right">
          <span
            v-if="yoyFormatted(row.current, row.previous)"
            class="inline-flex items-center justify-center rounded-md px-2 py-0.5 text-xs font-medium tabular-nums font-mono"
            :class="isPositiveChange(row.current, row.previous)
              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400'
              : 'bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-400'"
          >
            {{ yoyFormatted(row.current, row.previous) }}
          </span>
          <span v-else class="text-muted-foreground/50 text-sm">—</span>
        </td>
      </tr>
    </tbody>
  </table>
</template>
