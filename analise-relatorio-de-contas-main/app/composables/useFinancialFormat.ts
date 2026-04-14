const formatter = new Intl.NumberFormat('pt-PT')
const percentFormatter = new Intl.NumberFormat('pt-PT', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
})

const currencyFormatters = new Map<string, Intl.NumberFormat>()

function getCurrencyFormatter(currency: string): Intl.NumberFormat {
  let f = currencyFormatters.get(currency)
  if (!f) {
    f = new Intl.NumberFormat('pt-PT', {
      style: 'currency',
      currency,
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    })
    currencyFormatters.set(currency, f)
  }
  return f
}

export function useFinancialFormat() {
  function fmt(val: number | null | undefined, currency?: string): string {
    if (val === null || val === undefined)
      return '—'
    if (currency)
      return getCurrencyFormatter(currency).format(val)
    return formatter.format(val)
  }

  function fmtPercent(val: number | null | undefined): string {
    if (val === null || val === undefined)
      return '—'
    return `${percentFormatter.format(val)}%`
  }

  function yoyChange(current: number | null, previous: number | null): number | null {
    if (current === null || previous === null || previous === 0)
      return null
    return ((current - previous) / Math.abs(previous)) * 100
  }

  function yoyFormatted(current: number | null, previous: number | null): string | null {
    const change = yoyChange(current, previous)
    if (change === null)
      return null
    const sign = change >= 0 ? '+' : ''
    return `${sign}${percentFormatter.format(change)}%`
  }

  function isPositiveChange(current: number | null, previous: number | null): boolean | null {
    const change = yoyChange(current, previous)
    if (change === null)
      return null
    return change >= 0
  }

  return { fmt, fmtPercent, yoyChange, yoyFormatted, isPositiveChange }
}
