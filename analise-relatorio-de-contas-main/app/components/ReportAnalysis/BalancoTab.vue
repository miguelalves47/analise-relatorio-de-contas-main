<script setup lang="ts">
import type { FinancialReportData, IesDetailRow } from '~~/server/types/financial-report'

const props = defineProps<{
  data: FinancialReportData
}>()

const { t } = useI18n()
const { fmt } = useFinancialFormat()

// ── Detailed IES view (when deterministic parser was used) ──

const detailedRows = computed(() => props.data.detailedBalanceSheet ?? null)

// ── Simplified fallback view (when no IES data) ──

const currentYear = computed(() => props.data.currentYear)
const previousYear = computed(() => props.data.previousYear)

function sum(values: (number | null)[]): number | null {
  const filtered = values.filter((v): v is number => v !== null)
  return filtered.length > 0 ? filtered.reduce((a, b) => a + b, 0) : null
}

const sections = computed(() => [
  {
    title: t('reportAnalysis.assets'),
    rows: [
      { label: t('reportAnalysis.cashAndDeposits'), current: currentYear.value.cash, previous: previousYear.value.cash },
      { label: t('reportAnalysis.accountsReceivable'), current: currentYear.value.accountsReceivable, previous: previousYear.value.accountsReceivable },
      { label: t('reportAnalysis.inventories'), current: currentYear.value.inventories, previous: previousYear.value.inventories },
      { label: t('reportAnalysis.ppe'), current: currentYear.value.ppe, previous: previousYear.value.ppe },
    ],
    totalLabel: t('reportAnalysis.totalAssets'),
    currentTotal: sum([currentYear.value.cash, currentYear.value.accountsReceivable, currentYear.value.inventories, currentYear.value.ppe]),
    previousTotal: sum([previousYear.value.cash, previousYear.value.accountsReceivable, previousYear.value.inventories, previousYear.value.ppe]),
  },
  {
    title: t('reportAnalysis.liabilities'),
    rows: [
      { label: t('reportAnalysis.accountsPayable'), current: currentYear.value.accountsPayable, previous: previousYear.value.accountsPayable },
      { label: t('reportAnalysis.currentBorrowings'), current: currentYear.value.revolvingCredit, previous: previousYear.value.revolvingCredit },
      { label: t('reportAnalysis.nonCurrentBorrowings'), current: currentYear.value.longTermDebt, previous: previousYear.value.longTermDebt },
    ],
    totalLabel: t('reportAnalysis.totalLiabilities'),
    currentTotal: sum([currentYear.value.accountsPayable, currentYear.value.revolvingCredit, currentYear.value.longTermDebt]),
    previousTotal: sum([previousYear.value.accountsPayable, previousYear.value.revolvingCredit, previousYear.value.longTermDebt]),
  },
  {
    title: t('reportAnalysis.equity'),
    rows: [
      { label: t('reportAnalysis.commonEquity'), current: currentYear.value.commonEquity, previous: previousYear.value.commonEquity },
      { label: t('reportAnalysis.retainedEarnings'), current: currentYear.value.retainedEarnings, previous: previousYear.value.retainedEarnings },
    ],
    totalLabel: t('reportAnalysis.totalEquity'),
    currentTotal: sum([currentYear.value.commonEquity, currentYear.value.retainedEarnings]),
    previousTotal: sum([previousYear.value.commonEquity, previousYear.value.retainedEarnings]),
  },
])

function rowHasValue(row: IesDetailRow): boolean {
  return row.currentYear !== null || row.previousYear !== null
}
</script>

<template>
  <table class="w-full">
    <thead>
      <tr class="border-b border-border bg-muted/40">
        <th class="text-left text-sm font-medium text-muted-foreground py-3.5 px-6">
          {{ t('reportAnalysis.balanceSheet') }}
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
      <!-- ── Detailed IES view (all 63 lines, shown when docling IES parser succeeded) ── -->
      <template v-if="detailedRows">
        <template v-for="row in detailedRows" :key="(row.code ?? row.label)">
          <!-- Section header -->
          <tr
            v-if="row.type === 'section'"
            class="border-t border-border"
          >
            <td colspan="3" class="py-3 px-6 text-sm font-semibold text-muted-foreground bg-muted/30">
              {{ row.label }}
            </td>
          </tr>
          <!-- Grand total row (TOTAL DO ACTIVO, TOTAL DO PASSIVO, etc.) -->
          <tr
            v-else-if="row.type === 'total'"
            class="bg-muted/40 border-t border-border"
          >
            <td class="py-3.5 px-6 text-sm font-bold">
              <span class="text-xs text-muted-foreground/60 mr-2">{{ row.code }}</span>{{ row.label }}
            </td>
            <td class="py-3.5 px-6 text-right tabular-nums font-mono text-sm font-bold">
              {{ fmt(row.currentYear, data.currency) }}
            </td>
            <td class="py-3.5 px-6 text-right tabular-nums font-mono text-sm font-bold text-muted-foreground">
              {{ fmt(row.previousYear, data.currency) }}
            </td>
          </tr>
          <!-- Subtotal row (SOMA) -->
          <tr
            v-else-if="row.type === 'subtotal'"
            class="bg-muted/20 border-b border-border/50"
          >
            <td class="py-3 px-6 text-sm font-semibold pl-10">
              {{ row.label }}
            </td>
            <td class="py-3 px-6 text-right tabular-nums font-mono text-sm font-semibold">
              {{ fmt(row.currentYear, data.currency) }}
            </td>
            <td class="py-3 px-6 text-right tabular-nums font-mono text-sm font-semibold text-muted-foreground">
              {{ fmt(row.previousYear, data.currency) }}
            </td>
          </tr>
          <!-- Regular item row — only show rows that have at least one value -->
          <tr
            v-else-if="rowHasValue(row)"
            class="border-b border-border/50 transition-colors hover:bg-muted/30"
          >
            <td class="py-2.5 pl-12 pr-6 text-sm text-muted-foreground">
              <span class="text-xs text-muted-foreground/50 mr-2 tabular-nums">{{ row.code }}</span>{{ row.label }}
            </td>
            <td class="py-2.5 px-6 text-right tabular-nums font-mono text-sm">
              {{ fmt(row.currentYear, data.currency) }}
            </td>
            <td class="py-2.5 px-6 text-right tabular-nums font-mono text-sm text-muted-foreground">
              {{ fmt(row.previousYear, data.currency) }}
            </td>
          </tr>
        </template>
      </template>

      <!-- ── Simplified fallback view (4 aggregated rows per section) ── -->
      <template v-else>
        <template v-for="(section, sIdx) in sections" :key="section.title">
          <tr class="border-b border-border/50" :class="sIdx > 0 ? 'border-t border-border' : ''">
            <td colspan="3" class="py-3.5 px-6 text-sm font-semibold text-muted-foreground">
              {{ section.title }}
            </td>
          </tr>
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
          <tr
            class="bg-muted/20 border-b border-border/50"
            :class="sIdx === sections.length - 1 ? 'border-b-0 bg-muted/40' : ''"
          >
            <td class="py-3.5 px-6 text-sm font-semibold">
              {{ section.totalLabel }}
            </td>
            <td class="py-3.5 px-6 text-right tabular-nums font-mono text-sm font-semibold">
              {{ fmt(section.currentTotal, data.currency) }}
            </td>
            <td class="py-3.5 px-6 text-right tabular-nums font-mono text-sm font-semibold text-muted-foreground">
              {{ fmt(section.previousTotal, data.currency) }}
            </td>
          </tr>
        </template>
      </template>
    </tbody>
  </table>
</template>
