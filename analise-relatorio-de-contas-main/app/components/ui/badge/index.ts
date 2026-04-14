import type { VariantProps } from 'class-variance-authority'
import { cva } from 'class-variance-authority'

export { default as Badge } from './Badge.vue'

export const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2',
  {
    variants: {
      variant: {
        default: 'border-transparent bg-primary text-primary-foreground',
        secondary: 'border-foreground/15 bg-secondary text-secondary-foreground',
        destructive: 'border-transparent bg-destructive text-destructive-foreground',
        outline: 'border-foreground/25 text-foreground',
        accent:
          'border-teal-600/25 bg-teal-100 text-teal-700 dark:border-teal-400/25 dark:bg-teal-900/40 dark:text-teal-300',
        success:
          'border-emerald-600/25 bg-emerald-100 text-emerald-700 dark:border-emerald-400/25 dark:bg-emerald-900/40 dark:text-emerald-300',
        warning:
          'border-amber-600/25 bg-amber-100 text-amber-700 dark:border-amber-400/25 dark:bg-amber-900/40 dark:text-amber-300',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
)

export type BadgeVariants = VariantProps<typeof badgeVariants>
