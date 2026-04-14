<script setup lang="ts">
const props = defineProps<{
  pageCount: number
  modelValue?: number[]
}>()

const emit = defineEmits<{
  'update:modelValue': [pages: number[] | undefined]
}>()

const { t } = useI18n()

const input = ref('')
const error = ref('')

/**
 * Parse a page range string like "1, 3-5, 10, 15-20" into a sorted, deduplicated array.
 */
function parsePageInput(raw: string): number[] {
  if (!raw.trim()) return []

  const pages = new Set<number>()
  const parts = raw.split(',')

  for (const part of parts) {
    const trimmed = part.trim()
    if (!trimmed) continue

    const rangeMatch = trimmed.match(/^(\d+)\s*-\s*(\d+)$/)
    if (rangeMatch) {
      const start = Number.parseInt(rangeMatch[1], 10)
      const end = Number.parseInt(rangeMatch[2], 10)
      if (start > end) continue
      // Limit range size to prevent accidental huge ranges
      if (end - start > 500) continue
      for (let i = start; i <= end; i++) {
        pages.add(i)
      }
    }
    else {
      const num = Number.parseInt(trimmed, 10)
      if (Number.isFinite(num) && num >= 1) {
        pages.add(num)
      }
    }
  }

  return [...pages].sort((a, b) => a - b)
}

function validate(pages: number[]): string {
  if (pages.length === 0) return ''

  const outOfRange = pages.filter(p => p > props.pageCount)
  if (outOfRange.length > 0) {
    return t('pageSelector.invalidPage', { max: props.pageCount })
  }

  return ''
}

watch(input, (val) => {
  if (!val.trim()) {
    error.value = ''
    emit('update:modelValue', undefined)
    return
  }

  const pages = parsePageInput(val)
  const err = validate(pages)
  error.value = err

  if (!err && pages.length > 0) {
    emit('update:modelValue', pages)
  }
  else if (!val.trim()) {
    emit('update:modelValue', undefined)
  }
})

const selectedCount = computed(() => {
  if (!input.value.trim()) return 0
  return parsePageInput(input.value).filter(p => p <= props.pageCount).length
})

const isValid = computed(() => !error.value)
</script>

<template>
  <div class="space-y-2">
    <div class="flex items-center justify-between">
      <label class="text-sm font-medium text-foreground">
        {{ t('pageSelector.selectPages') }}
      </label>
      <span class="text-xs text-muted-foreground">
        {{ t('pageSelector.totalPages', { count: pageCount }) }}
      </span>
    </div>

    <UIInput
      v-model="input"
      :placeholder="t('pageSelector.placeholder')"
      :class="{ 'border-destructive focus-visible:ring-destructive': !isValid }"
    />

    <div class="flex items-center justify-between">
      <p class="text-xs text-muted-foreground">
        {{ t('pageSelector.help') }}
      </p>
      <p v-if="selectedCount > 0 && isValid" class="text-xs text-primary font-medium">
        {{ t('pageSelector.selectedCount', { selected: selectedCount, total: pageCount }) }}
      </p>
      <p v-else-if="!input.trim()" class="text-xs text-muted-foreground">
        {{ t('pageSelector.allPages') }}
      </p>
    </div>

    <p v-if="error" class="text-xs text-destructive">
      {{ error }}
    </p>
  </div>
</template>
