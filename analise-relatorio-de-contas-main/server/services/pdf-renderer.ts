/**
 * Document Renderer client — converts document pages to base64 PNG images
 * and extracts structured text with layout preservation.
 *
 * Uses the pdf-renderer microservice (local dev or Cloudflare Container).
 * Supports PDF directly and office formats (DOCX, XLSX, PPTX, CSV)
 * via LibreOffice headless conversion.
 */

interface PdfRenderResult {
  pages: string[]
  pageCount: number
  processedPages: number
}

/** Parsed text content for a single page */
export interface ParsedPage {
  pageNumber: number
  text: string
  hasText: boolean
}

/** Result from PDF text parsing */
export interface PdfParseResult {
  pages: ParsedPage[]
  pageCount: number
  processedPages: number
  hasText: boolean
}

const DEFAULT_MAX_PAGES = 10

/**
 * Render document pages as base64 PNG images via the renderer service.
 * Pass the document's MIME type so the renderer knows whether to
 * convert via LibreOffice first (for office formats) or render directly.
 *
 * @param pages Optional 1-indexed page numbers to render. Takes priority over maxPages.
 */
export async function renderPdfToImages(
  fileBuffer: Buffer,
  maxPages = DEFAULT_MAX_PAGES,
  scale = 1.5,
  contentType = 'application/pdf',
  pages?: number[],
): Promise<PdfRenderResult> {
  const config = useRuntimeConfig()
  let url = `${config.pdfRendererUrl}/render?maxPages=${maxPages}&scale=${scale}`
  if (pages && pages.length > 0) {
    url += `&pages=${pages.join(',')}`
  }

  const response = await $fetch<PdfRenderResult>(url, {
    method: 'POST',
    body: fileBuffer,
    headers: { 'Content-Type': contentType },
    timeout: 180_000, // 3 minutes — office conversion can be slow
  })

  return response
}

/**
 * Get document page count without rendering any pages.
 */
export async function getPageCount(
  fileBuffer: Buffer,
  contentType = 'application/pdf',
): Promise<{ pageCount: number }> {
  const config = useRuntimeConfig()
  const url = `${config.pdfRendererUrl}/page-count`

  const response = await $fetch<{ pageCount: number }>(url, {
    method: 'POST',
    body: fileBuffer,
    headers: { 'Content-Type': contentType },
    timeout: 60_000, // 1 minute (office conversion may be needed)
  })

  return response
}

/**
 * Check if the PDF renderer service is configured.
 */
export function isPdfRendererAvailable(): boolean {
  const config = useRuntimeConfig()
  return !!config.pdfRendererUrl
}

/**
 * Parse document text with layout preservation via the renderer service.
 * Returns structured text per page with column alignment preserved.
 * Falls back gracefully — returns empty result if parsing fails.
 *
 * @param pages Optional 1-indexed page numbers to parse. Takes priority over maxPages.
 */
export async function parsePdfText(
  fileBuffer: Buffer,
  maxPages = DEFAULT_MAX_PAGES,
  contentType = 'application/pdf',
  pages?: number[],
): Promise<PdfParseResult> {
  const config = useRuntimeConfig()
  let url = `${config.pdfRendererUrl}/parse?maxPages=${maxPages}`
  if (pages && pages.length > 0) {
    url += `&pages=${pages.join(',')}`
  }

  try {
    const response = await $fetch<PdfParseResult>(url, {
      method: 'POST',
      body: fileBuffer,
      headers: { 'Content-Type': contentType },
      timeout: 120_000, // 2 minutes
    })

    return response
  }
  catch (err) {
    // Text parsing is best-effort — don't block the pipeline
    console.warn('[pdf-renderer] Text parsing failed, continuing with images only:', err)
    return { pages: [], pageCount: 0, processedPages: 0, hasText: false }
  }
}

/**
 * Build OpenAI message content parts from rendered PDF page images.
 */
export function buildPdfImageParts(pages: string[], pageCount: number, processedPages: number) {
  const pageInfo = pageCount > processedPages
    ? ` (showing ${processedPages} of ${pageCount} pages)`
    : ''

  const imageParts = pages.map(base64 => ({
    type: 'image_url' as const,
    image_url: {
      url: `data:image/png;base64,${base64}`,
      detail: 'high' as const,
    },
  }))

  return {
    textPart: {
      type: 'text' as const,
      text: `Analyze this PDF document${pageInfo}. Extract all relevant information and return it as a structured JSON object.`,
    },
    imageParts,
  }
}
