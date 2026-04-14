<script setup lang="ts">
import type { PrimitiveProps } from 'reka-ui'
import type { HTMLAttributes } from 'vue'
import type { ButtonVariants } from '.'
import { LoaderCircle } from 'lucide-vue-next'
import { Primitive } from 'reka-ui'
import { cn } from '@/lib/utils'
import { buttonVariants } from '.'

interface Props extends PrimitiveProps {
  variant?: ButtonVariants['variant']
  size?: ButtonVariants['size']
  class?: HTMLAttributes['class']
  loading?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  as: 'button',
})
</script>

<template>
  <Primitive
    :as="as"
    :as-child="asChild"
    :disabled="loading || undefined"
    :class="cn(buttonVariants({ variant, size }), 'relative', props.class)"
  >
    <LoaderCircle v-if="loading" class="absolute inset-0 m-auto h-4 w-4 animate-spin" />
    <span class="flex" :class="loading ? 'opacity-0' : ''">
      <slot />
    </span>
  </Primitive>
</template>
