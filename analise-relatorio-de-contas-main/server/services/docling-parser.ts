/**
 * Docling Parser client — ML-based table extraction and OCR.
 *
 * Uses the docling-parser Python microservice for structured table
 * extraction from PDFs. Falls back gracefully if the service is unavailable.
 */

// ── Types ──

/** A single table extracted by Docling with proper row/column structure */
export interface DoclingTable {
  headers: string[]
  rows: string[][]
  /** Fallback: markdown representation if structured export failed */
  markdown?: string
}

/** Docling extraction result for a single page */
export interface DoclingPage {
  pageNumber: number
  tables: DoclingTable[]
  text: string
}

/** Full result from the Docling parser service */
export interface DoclingResult {
  pages: DoclingPage[]
  metadata: {
    pageCount: number
    processedPages: number
    processingTimeMs: number
  }
}

// ── Client ──

/**
 * Check if the Docling parser service is configured.
 */
export function isDoclingAvailable(): boolean {
  const config = useRuntimeConfig()
  return !!config.doclingParserUrl
}

/**
 * Get PDF page count via the Docling service (uses pypdf, no ML inference).
 * Useful as a fallback when pdf-renderer is unavailable.
 */
export async function getPageCountFromDocling(
  fileBuffer: Buffer,
  contentType = 'application/pdf',
): Promise<{ pageCount: number } | null> {
  const config = useRuntimeConfig()
  if (!config.doclingParserUrl) return null
  if (contentType !== 'application/pdf') return null

  try {
    const boundary = `----DoclingBoundary${Date.now()}`
    const header = Buffer.from(
      `--${boundary}\r\n`
      + `Content-Disposition: form-data; name="file"; filename="document.pdf"\r\n`
      + `Content-Type: ${contentType}\r\n\r\n`,
    )
    const footer = Buffer.from(`\r\n--${boundary}--\r\n`)
    const body = Buffer.concat([header, fileBuffer, footer])

    const response = await $fetch<{ pageCount: number }>(`${config.doclingParserUrl}/page-count`, {
      method: 'POST',
      body,
      headers: { 'Content-Type': `multipart/form-data; boundary=${boundary}` },
      timeout: 30_000,
    })
    return response
  }
  catch (err: any) {
    console.log('[docling-parser] page-count failed:', err?.message || err)
    return null
  }
}

/**
 * Extract structured tables and text from a PDF via the Docling service.
 *
 * Returns structured per-page data with proper table row/column mapping.
 * Falls back gracefully — returns null if Docling is unavailable or fails.
 */
export async function parseWithDocling(
  fileBuffer: Buffer,
  maxPages = 200,
  contentType = 'application/pdf',
  pages?: number[],
): Promise<DoclingResult | null> {
  const config = useRuntimeConfig()
  if (!config.doclingParserUrl) {
    console.log('[docling-parser] No URL configured — skipping')
    return null
  }

  // Only process PDFs — Docling doesn't handle office formats directly
  if (contentType !== 'application/pdf') {
    console.log('[docling-parser] Skipping non-PDF document:', contentType)
    return null
  }

  console.log(`[docling-parser] Sending ${fileBuffer.length} bytes to ${config.doclingParserUrl}/extract`)

  try {
    // Build multipart form data manually for reliability in Node.js server context
    const boundary = `----DoclingBoundary${Date.now()}`
    const fileName = 'document.pdf'

    const header = Buffer.from(
      `--${boundary}\r\n`
      + `Content-Disposition: form-data; name="file"; filename="${fileName}"\r\n`
      + `Content-Type: ${contentType}\r\n\r\n`,
    )
    const footer = Buffer.from(`\r\n--${boundary}--\r\n`)
    const body = Buffer.concat([header, fileBuffer, footer])

    let url = `${config.doclingParserUrl}/extract?max_pages=${pages && pages.length > 0 ? pages.length : maxPages}`
    if (pages && pages.length > 0) {
      url += `&pages=${pages.join(',')}`
    }

    const response = await $fetch<DoclingResult>(url, {
      method: 'POST',
      body,
      headers: {
        'Content-Type': `multipart/form-data; boundary=${boundary}`,
      },
      timeout: 300_000, // 5 minutes — ML inference can be slow
    })

    const tableCount = response.pages.reduce((sum, p) => sum + p.tables.length, 0)
    console.log(
      `[docling-parser] Extracted ${tableCount} tables from ${response.metadata.processedPages} pages`
      + ` in ${response.metadata.processingTimeMs}ms`,
    )

    return response
  }
  catch (err: any) {
    console.log('[docling-parser] Extraction failed, continuing without Docling:', err?.message || err)
    return null
  }
}

/**
 * Format Docling tables as structured text for GPT-4o prompts.
 *
 * Converts tables to a clear text representation that GPT-4o can map
 * directly to financial fields without needing to "read" images.
 */
export function formatDoclingTablesForPrompt(
  pages: DoclingPage[],
  pageIndices: number[],
): string {
  const sections: string[] = []

  for (const pageIdx of pageIndices) {
    const page = pages.find(p => p.pageNumber === pageIdx + 1)
    if (!page)
      continue

    const parts: string[] = [`--- Página ${page.pageNumber} (Docling) ---`]

    for (const table of page.tables) {
      if (table.headers.length > 0 && table.rows.length > 0) {
        // Format as aligned text table
        const allRows = [table.headers, ...table.rows]
        const colWidths = table.headers.map((_, ci) =>
          Math.max(...allRows.map(r => (r[ci] || '').length)),
        )

        const headerLine = table.headers.map((h, i) => h.padEnd(colWidths[i] ?? 0)).join(' | ')
        const separator = colWidths.map(w => '-'.repeat(w)).join('-+-')
        const dataLines = table.rows.map(row =>
          row.map((cell, i) => (cell || '').padEnd(colWidths[i] ?? 0)).join(' | '),
        )

        parts.push(headerLine)
        parts.push(separator)
        parts.push(...dataLines)
        parts.push('') // blank line between tables
      }
      else if (table.markdown) {
        parts.push(table.markdown)
        parts.push('')
      }
    }

    // Add page text if no tables were found (might have relevant text)
    if (page.tables.length === 0 && page.text) {
      parts.push(page.text)
    }

    if (parts.length > 1) { // more than just the header
      sections.push(parts.join('\n'))
    }
  }

  return sections.join('\n\n')
}
