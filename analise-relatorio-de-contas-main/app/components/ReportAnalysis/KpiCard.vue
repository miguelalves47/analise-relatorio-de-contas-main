<script setup lang="ts">
import { Minus, TrendingDown, TrendingUp } from 'lucide-vue-next'

const props = defineProps<{
  label: string
  value: string | number | null
  previousValue?: string | number | null
  suffix?: string
  format?: 'currency' | 'percentage' | 'number'
}>()

const { fmt, fmtPercent, yoyChange } = useFinancialFormat()

const formattedValue = computed(() => {
  if (props.value === null || props.value === undefined)
    return '—'
  const num = Number(props.value)
  if (Number.isNaN(num))
    return String(props.value)
  if (props.format === 'percentage')
    return fmtPercent(num)
  return fmt(num)
})

const change = computed(() => {
  if (!props.previousValue || !props.value)
    return null
  return yoyChange(Number(props.value), Number(props.previousValue))
})

const trendIcon = computed(() => {
  if (change.value === null)
    return Minus
  return change.value >= 0 ? TrendingUp : TrendingDown
})

const isPositive = computed(() => change.value !== null && change.value >= 0)
</script>

<template>
  <div class="rounded-xl border border-border bg-card p-5 flex flex-col gap-3">
    <p class="text-sm font-medium text-muted-foreground tracking-wide">
      {{ label }}
    </p>
    <div class="flex-1 flex flex-col justify-center">
      <p class="text-2xl font-semibold tabular-nums tracking-tight font-mono leading-none">
        {{ formattedValue }}
      </p>
      <span v-if="suffix" class="text-xs font-medium text-muted-foreground mt-1.5 tracking-wider uppercase">{{ suffix }}</span>
    </div>
    <div
      v-if="change !== null"
      class="flex items-center gap-1.5 text-sm font-medium rounded-md w-fit px-2 py-1 -ml-1"
      :class="isPositive
        ? 'text-emerald-700 bg-emerald-50 dark:text-emerald-400 dark:bg-emerald-950/40'
        : 'text-red-700 bg-red-50 dark:text-red-400 dark:bg-red-950/40'"
    >
      <component :is="trendIcon" class="h-3.5 w-3.5" />
      <span class="tabular-nums font-mono">{{ change >= 0 ? '+' : '' }}{{ change.toFixed(1) }}%</span>
      <span class="text-xs opacity-70 ml-0.5">YoY</span>
    </div>
  </div>
</template>
