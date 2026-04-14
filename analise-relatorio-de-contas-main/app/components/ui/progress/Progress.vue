<script setup lang="ts">
import type { ProgressRootProps } from 'reka-ui'
import type { HTMLAttributes } from 'vue'
import { reactiveOmit } from '@vueuse/core'
import { ProgressIndicator, ProgressRoot } from 'reka-ui'
import { cn } from '@/lib/utils'

const props = withDefaults(
  defineProps<ProgressRootProps & { class?: HTMLAttributes['class'], label?: string }>(),
  {
    modelValue: 0,
  },
)

const delegatedProps = reactiveOmit(props, 'class', 'label')

const progressOffset = computed(() => `${100 - (props.modelValue ?? 0)}%`)
</script>

<template>
  <ProgressRoot
    v-bind="delegatedProps"
    :class="cn('relative h-2 w-full overflow-hidden rounded-full bg-secondary', props.class)"
    :aria-label="props.label ?? 'Progress'"
    :aria-valuenow="props.modelValue ?? 0"
    aria-valuemin="0"
    aria-valuemax="100"
  >
    <ProgressIndicator
      class="h-full w-full flex-1 rounded-full bg-accent transition-all -translate-x-[var(--progress-offset)]"
    />
  </ProgressRoot>
</template>

<style scoped>
:deep(*) {
  --progress-offset: v-bind(progressOffset);
}
</style>
