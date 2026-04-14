/**
 * Helpers to normalize numeric strings coming from OCR or LLM outputs
 * Supports Portuguese formatting: spaces (including NBSP) or dots as thousand
 * separators and comma as decimal separator. Handles parentheses as negative.
 */

const NBSP = '\u00A0'

/** Parse a single numeric token (string or number) into a Number or null */
export function parsePortugueseNumber(value: unknown): number | null {
  if (value === null || value === undefined) return null
  if (typeof value === 'number' && !Number.isNaN(value)) return value
  if (typeof value !== 'string') return null

  // Trim and replace common non-digit thousand separators with empty
  let s = value.trim()
  if (s === '') return null

  // Parentheses => negative
  let negative = false
  if (s.startsWith('(') && s.endsWith(')')) {
    negative = true
    s = s.slice(1, -1).trim()
  }

  // Remove currency symbols and text
  s = s.replace(/€|eur|€\s*/i, '')

  // Replace NBSP and thin spaces with normal spaces
  s = s.replace(new RegExp(NBSP, 'g'), ' ')
  s = s.replace(/\u2009|\u2007|\u202F/g, ' ')

  // Common thousand separators: spaces or dots. Remove them.
  // But be careful: dots can be decimal in some locales; for Portuguese, comma = decimal.
  // Remove any spaces or dots that appear before a group of three digits.
  s = s.replace(/(?<=\d)[ .](?=\d{3}(?:[ .]\d{3})*(?:,|$))/g, '')

  // Now replace comma decimal separator with dot
  s = s.replace(/,/, '.')

  // Remove stray spaces
  s = s.replace(/\s+/g, '')

  // If the token now looks numeric, parse it
  if (/^-?\d+(?:\.\d+)?$/.test(s)) {
    const n = Number(s)
    return negative ? -n : n
  }

  return null
}

/**
 * Traverse an object and coerce numeric-like strings into numbers for known fields.
 * Modifies the object in-place and returns it.
 */
export function coerceNumericFields<T extends Record<string, any>>(obj: T, numericFieldNames: string[] = []): T {
  if (!obj || typeof obj !== 'object') return obj

  const fieldSet = new Set(numericFieldNames.map(f => f.toLowerCase()))

  function recurse(target: any) {
    if (Array.isArray(target)) {
      for (const item of target) recurse(item)
      return
    }
    if (!target || typeof target !== 'object') return

    for (const key of Object.keys(target)) {
      const val = target[key]
      if (val === null || val === undefined) continue

      const keyLower = String(key).toLowerCase()
      if (typeof val === 'string') {
        // Always try to parse if field name looks numeric or if value contains digits
        if (fieldSet.has(keyLower) || /[0-9]/.test(val)) {
          const parsed = parsePortugueseNumber(val)
          if (parsed !== null) {
            target[key] = parsed
            continue
          }
        }
      }

      // Recurse into nested objects
      if (typeof val === 'object') recurse(val)
    }
  }

  recurse(obj)
  return obj
}
