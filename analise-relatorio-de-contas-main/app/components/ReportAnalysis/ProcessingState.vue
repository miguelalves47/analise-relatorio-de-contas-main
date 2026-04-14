<script setup lang="ts">
import type { SSELogEntry } from '~/composables/useSSE'
import { AlertTriangle, CheckCircle2, Info, Loader2, RefreshCw, SearchCheck, XCircle } from 'lucide-vue-next'

const props = defineProps<{
  progress: string
  isRunning: boolean
  error: string | null
  logs: SSELogEntry[]
  percent: number
}>()

const emit = defineEmits<{
  back: []
}>()

const { t } = useI18n()

const logContainer = ref<HTMLElement>()
const { top } = useElementBounding(logContainer)
const logMaxHeight = computed(() => `calc(100vh - ${top.value}px - 50px)`)

// Auto-scroll to bottom when new logs arrive
watch(() => props.logs.length, () => {
  nextTick(() => {
    if (logContainer.value) {
      logContainer.value.scrollTop = logContainer.value.scrollHeight
    }
  })
})

const iconMap = {
  info: Info,
  validation: SearchCheck,
  correction: RefreshCw,
  success: CheckCircle2,
  warning: AlertTriangle,
  error: XCircle,
} as const

const colorMap = {
  info: 'text-muted-foreground',
  validation: 'text-blue-500',
  correction: 'text-amber-500',
  success: 'text-emerald-500',
  warning: 'text-amber-500',
  error: 'text-destructive',
} as const

const bgMap = {
  info: '',
  validation: 'bg-blue-500/5',
  correction: 'bg-amber-500/5',
  success: 'bg-emerald-500/5',
  warning: 'bg-amber-500/5',
  error: 'bg-destructive/5',
} as const

function formatTime(ts: number) {
  const d = new Date(ts)
  return d.toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
}
</script>

<template>
  <UICard class="overflow-hidden">
    <!-- Header with progress bar -->
    <div class="px-5 pt-4 pb-3 border-b border-border">
      <div class="flex items-center gap-3">
        <template v-if="isRunning">
          <Loader2 class="h-5 w-5 animate-spin text-primary shrink-0" />
          <div class="flex-1 min-w-0">
            <p class="text-sm font-medium">
              {{ t('reportAnalysis.processing') }}
            </p>
            <p class="text-xs text-muted-foreground mt-0.5 truncate">
              {{ progress || t('reportAnalysis.starting') }}
            </p>
          </div>
          <span class="text-sm font-mono font-medium text-primary tabular-nums shrink-0">
            {{ percent }}%
          </span>
        </template>

        <template v-else-if="error">
          <div class="rounded-full bg-destructive/10 p-1.5">
            <XCircle class="h-4 w-4 text-destructive" />
          </div>
          <div class="flex-1">
            <p class="text-sm font-medium text-destructive">
              {{ t('reportAnalysis.errorTitle') }}
            </p>
            <p class="text-xs text-muted-foreground mt-0.5">
              {{ error }}
            </p>
          </div>
          <UIButton type="button" variant="outline" size="sm" @click="emit('back')">
            {{ t('common.back') }}
          </UIButton>
        </template>
      </div>

      <!-- Progress bar -->
      <div v-if="isRunning || percent > 0" class="mt-3">
        <div class="h-1.5 w-full rounded-full bg-muted overflow-hidden">
          <div
            class="h-full rounded-full transition-all duration-700 ease-out"
            :class="error ? 'bg-destructive' : percent >= 100 ? 'bg-emerald-500' : 'bg-primary'"
            :style="{ width: `${percent}%` }"
          />
        </div>
      </div>
    </div>

    <!-- Log feed -->
    <div
      ref="logContainer"
      class="overflow-y-auto font-mono text-sm"
      :style="{ maxHeight: logMaxHeight }"
    >
      <div
        v-for="(entry, i) in logs"
        :key="i"
        class="flex items-start gap-3 px-5 py-2.5 border-b border-border/50 last:border-b-0"
        :class="bgMap[entry.type]"
      >
        <component
          :is="iconMap[entry.type]"
          class="h-4 w-4 mt-0.5 shrink-0"
          :class="colorMap[entry.type]"
        />
        <p class="flex-1 text-foreground/80 leading-relaxed">
          {{ entry.message }}
        </p>
        <span class="text-[11px] text-muted-foreground/60 tabular-nums shrink-0 mt-0.5">
          {{ formatTime(entry.timestamp) }}
        </span>
      </div>

      <!-- Active spinner row when running -->
      <div
        v-if="isRunning && logs.length > 0 && !['success', 'error'].includes(logs[logs.length - 1]?.type)"
        class="flex items-center gap-3 px-5 py-2.5"
      >
        <Loader2 class="h-4 w-4 animate-spin text-primary shrink-0" />
        <span class="text-muted-foreground animate-pulse">...</span>
      </div>
    </div>

    <!-- Empty state -->
    <div v-if="logs.length === 0 && isRunning" class="flex items-center justify-center gap-3 px-5 py-8 text-muted-foreground">
      <Loader2 class="h-5 w-5 animate-spin" />
      <span class="text-sm">{{ t('reportAnalysis.starting') }}</span>
    </div>
  </UICard>
</template>
