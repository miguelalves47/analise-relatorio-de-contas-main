const DIACRITICS_RE = /[\u0300-\u036F]/g
const NON_ALPHANUMERIC_RE = /[^a-z0-9\s-]/g
const WHITESPACE_RE = /\s+/g
const MULTI_HYPHEN_RE = /-+/g

/**
 * Convert a string to a URL-friendly slug.
 * Handles accented characters (Portuguese, etc.) and special chars.
 */
export function slugify(text: string): string {
  return text
    .normalize('NFD')
    .replace(DIACRITICS_RE, '')
    .toLowerCase()
    .replace(NON_ALPHANUMERIC_RE, '')
    .trim()
    .replace(WHITESPACE_RE, '-')
    .replace(MULTI_HYPHEN_RE, '-')
}
