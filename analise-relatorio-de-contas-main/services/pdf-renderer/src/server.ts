/**
 * Node.js HTTP server that renders document pages as PNG images
 * and extracts structured text with layout preservation.
 * Supports PDF (via ImageMagick + Ghostscript) and office formats
 * (DOCX, XLSX, PPTX, CSV — via LibreOffice headless → PDF → ImageMagick).
 *
 * POST /render?maxPages=N&scale=N&pages=1,3,5 — render pages as PNG images
 * POST /parse?maxPages=N&pages=1,3,5 — extract text with table layout preservation (pdfjs-dist)
 *   Content-Type header determines format (default: application/pdf)
 * POST /page-count — get document page count (lightweight, no rendering)
 * GET  /health — health check
 *
 * Run locally: pnpm --filter pdf-renderer dev
 */

import { execFile } from 'node:child_process'
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)

const PORT = 8081
const DEFAULT_MAX_PAGES = 10
const DEFAULT_SCALE = 1.5

const EXTENSION_RE = /\.[^.]+$/
const PAGE_NUMBER_RE = /page-?(\d+)?\.png/

/** MIME types that need LibreOffice conversion to PDF first. */
const OFFICE_MIME_TYPES: Record<string, string> = {
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': '.xlsx',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': '.pptx',
  'application/vnd.ms-excel': '.xls',
  'application/msword': '.doc',
  'application/vnd.ms-powerpoint': '.ppt',
  'text/csv': '.csv',
  'application/vnd.oasis.opendocument.spreadsheet': '.ods',
  'application/vnd.oasis.opendocument.text': '.odt',
  'application/vnd.oasis.opendocument.presentation': '.odp',
}

interface RenderResult {
  pages: string[]
  pageCount: number
  processedPages: number
}

async function readBody(req: import('node:http').IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = []
  for await (const chunk of req) {
    chunks.push(Buffer.from(chunk))
  }
  return Buffer.concat(chunks)
}

/**
 * Convert an office document to PDF using LibreOffice headless.
 * Returns the path to the generated PDF.
 */
async function convertToPdf(inputPath: string, tempDir: string): Promise<string> {
  await execFileAsync('libreoffice', [
    '--headless',
    '--convert-to',
    'pdf',
    '--outdir',
    tempDir,
    inputPath,
  ], {
    timeout: 120_000, // 2 minutes
    env: {
      ...process.env,
      // Avoid LibreOffice lock conflicts when multiple instances run
      HOME: tempDir,
    },
  })

  // LibreOffice outputs <basename>.pdf in outdir
  const baseName = inputPath.replace(EXTENSION_RE, '')
  const pdfName = `${baseName.split('/').pop()}.pdf`
  const pdfPath = join(tempDir, pdfName)

  return pdfPath
}

/**
 * Get PDF page count. Tries pdfjs-dist first (fast, reliable), then
 * falls back to ImageMagick identify.
 */
async function getPdfPageCount(pdfPath: string): Promise<number> {
  // Primary: pdfjs-dist — reliable, no external binary needed
  try {
    const pdfjsLib: any = await import('pdfjs-dist/legacy/build/pdf.mjs')
    const data = await readFile(pdfPath)
    const doc = await pdfjsLib.getDocument({ data: new Uint8Array(data), useSystemFonts: true }).promise
    const n: number = doc.numPages
    doc.destroy()
    return n
  }
  catch {
    // no-op, try magick below
  }

  // Fallback: ImageMagick identify
  try {
    const { stdout } = await execFileAsync('magick', ['identify', '-format', '%n\n', pdfPath], {
      timeout: 30_000,
    })
    const lines = stdout.trim().split('\n')
    return Number.parseInt(lines[0], 10)
  }
  catch {
    return -1
  }
}

/**
 * Prepare PDF path from input buffer, converting office formats if needed.
 * Returns { pdfPath, tempDir already set, pageCount }.
 */
async function preparePdf(
  fileBuffer: Buffer,
  contentType: string,
  tempDir: string,
): Promise<{ pdfPath: string, pageCount: number }> {
  const extension = OFFICE_MIME_TYPES[contentType]
  let pdfPath: string

  if (extension) {
    const inputPath = join(tempDir, `input${extension}`)
    await writeFile(inputPath, fileBuffer)
    console.info(`[pdf-renderer] Converting ${extension} to PDF via LibreOffice...`)
    pdfPath = await convertToPdf(inputPath, tempDir)
  }
  else {
    pdfPath = join(tempDir, 'input.pdf')
    await writeFile(pdfPath, fileBuffer)
  }

  const pageCount = await getPdfPageCount(pdfPath)
  if (pageCount === 0) {
    throw new Error('PDF has no pages')
  }

  return { pdfPath, pageCount }
}

/**
 * Parse a comma-separated list of 1-indexed page numbers into
 * a sorted, deduplicated array. Returns null if input is empty.
 */
function parsePagesList(raw: string | null): number[] | null {
  if (!raw) return null
  const pages = raw
    .split(',')
    .map(s => Number.parseInt(s.trim(), 10))
    .filter(n => Number.isFinite(n) && n >= 1)
  if (pages.length === 0) return null
  return [...new Set(pages)].sort((a, b) => a - b)
}

/**
 * Render document pages as PNG images using ImageMagick.
 * Office formats (DOCX, XLSX, PPTX, etc.) are converted to PDF first via LibreOffice.
 * -density controls DPI (150 = good balance of quality/size).
 *
 * @param specificPages Optional 1-indexed page numbers. When provided, only those pages are rendered.
 */
async function renderDocument(
  fileBuffer: Buffer,
  contentType: string,
  maxPages: number,
  scale: number,
  specificPages?: number[] | null,
): Promise<RenderResult> {
  const tempDir = await mkdtemp(join(tmpdir(), 'pdf-render-'))

  try {
    const { pdfPath, pageCount } = await preparePdf(fileBuffer, contentType, tempDir)

    const density = Math.round(100 * scale)

    let pageRange: string
    let expectedPages: number

    if (specificPages && specificPages.length > 0) {
      // Specific pages requested (1-indexed → 0-indexed for ImageMagick)
      const validPages = specificPages.filter(p => p <= pageCount)
      if (validPages.length === 0) {
        throw new Error(`None of the requested pages exist in the document (pageCount=${pageCount})`)
      }
      const indices = validPages.map(p => p - 1)
      pageRange = indices.map(i => `${pdfPath}[${i}]`).join(' ')
      expectedPages = validPages.length
    }
    else {
      // Existing maxPages behavior
      const pagesToProcess = pageCount > 0 ? Math.min(pageCount, maxPages) : maxPages
      pageRange = pagesToProcess < pageCount
        ? `${pdfPath}[0-${pagesToProcess - 1}]`
        : pdfPath
      expectedPages = pagesToProcess
    }

    const outputPattern = join(tempDir, 'page.png')

    // For specific pages, ImageMagick needs separate input args
    const magickArgs = specificPages && specificPages.length > 0
      ? [
          '-density', String(density),
          ...pageRange.split(' '),
          '-quality', '85',
          '-background', 'white',
          '-alpha', 'remove',
          '-alpha', 'off',
          outputPattern,
        ]
      : [
          '-density', String(density),
          pageRange,
          '-quality', '85',
          '-background', 'white',
          '-alpha', 'remove',
          '-alpha', 'off',
          outputPattern,
        ]

    await execFileAsync('magick', magickArgs, {
      timeout: 300_000, // 5 minutes for large PDFs
      maxBuffer: 100 * 1024 * 1024, // 100MB
    })

    // Read output files (magick creates page-0.png, page-1.png, ... or page.png for single)
    const files = await readdir(tempDir)
    const pngFiles = files
      .filter(f => f.startsWith('page') && f.endsWith('.png'))
      .sort((a, b) => {
        const numA = extractPageNumber(a)
        const numB = extractPageNumber(b)
        return numA - numB
      })

    const pages: string[] = []
    for (const file of pngFiles) {
      const data = await readFile(join(tempDir, file))
      pages.push(data.toString('base64'))
    }

    return {
      pages,
      pageCount: pageCount > 0 ? pageCount : pages.length,
      processedPages: pages.length,
    }
  }
  finally {
    // Clean up temp dir
    await rm(tempDir, { recursive: true, force: true }).catch(() => {})
  }
}

function extractPageNumber(filename: string): number {
  // page.png → 0, page-0.png → 0, page-1.png → 1, etc.
  const match = filename.match(PAGE_NUMBER_RE)
  if (!match || match[1] === undefined)
    return 0
  return Number.parseInt(match[1], 10)
}

// ── PDF Text Parsing (pdfjs-dist) ──

interface TextItemPos {
  str: string
  x: number
  y: number
}

interface ParsedPageResult {
  pageNumber: number
  text: string
  hasText: boolean
}

interface ParseResult {
  pages: ParsedPageResult[]
  pageCount: number
  processedPages: number
  hasText: boolean
}

/**
 * Group text items into lines and preserve column layout.
 * Uses Y-coordinate proximity to group items into lines,
 * then X-coordinate positioning to preserve table column alignment.
 */
function assemblePageText(items: TextItemPos[], pageWidth: number): string {
  if (items.length === 0) return ''

  // Sort by Y (top-to-bottom), then X (left-to-right)
  const sorted = [...items].sort((a, b) => a.y - b.y || a.x - b.x)

  // Group into lines based on Y proximity
  const Y_TOLERANCE = 5
  const lines: TextItemPos[][] = []
  let currentLine: TextItemPos[] = [sorted[0]]
  let currentLineY = sorted[0].y

  for (let i = 1; i < sorted.length; i++) {
    const item = sorted[i]
    if (Math.abs(item.y - currentLineY) <= Y_TOLERANCE) {
      currentLine.push(item)
    }
    else {
      lines.push(currentLine)
      currentLine = [item]
      currentLineY = item.y
    }
  }
  if (currentLine.length > 0) {
    lines.push(currentLine)
  }

  // Convert each line to text preserving column positions
  const CHARS_PER_LINE = 120
  const charWidth = pageWidth / CHARS_PER_LINE

  return lines.map((line) => {
    const sortedLine = [...line].sort((a, b) => a.x - b.x)
    let text = ''
    let currentCharPos = 0

    for (const item of sortedLine) {
      const targetCharPos = Math.round(item.x / charWidth)
      const spaces = Math.max(1, targetCharPos - currentCharPos)
      text += ' '.repeat(spaces)
      text += item.str
      currentCharPos = targetCharPos + item.str.length
    }

    return text.trimEnd()
  }).join('\n')
}

/**
 * Extract structured text from a PDF using pdfjs-dist.
 * Returns per-page text with preserved table layout.
 * For office formats, converts to PDF first via LibreOffice.
 */
async function parsePdfDocument(
  fileBuffer: Buffer,
  contentType: string,
  maxPages: number,
  specificPages?: number[] | null,
): Promise<ParseResult> {
  const tempDir = await mkdtemp(join(tmpdir(), 'pdf-parse-'))

  try {
    const extension = OFFICE_MIME_TYPES[contentType]
    let pdfBuffer: Buffer

    if (extension) {
      const inputPath = join(tempDir, `input${extension}`)
      await writeFile(inputPath, fileBuffer)
      console.info(`[pdf-renderer] Parse: Converting ${extension} to PDF via LibreOffice...`)
      const pdfPath = await convertToPdf(inputPath, tempDir)
      pdfBuffer = await readFile(pdfPath)
    }
    else {
      pdfBuffer = fileBuffer
    }

    // Dynamic import — avoids potential canvas dependency at module load
    const pdfjsLib: any = await import('pdfjs-dist/legacy/build/pdf.mjs')

    const uint8Array = new Uint8Array(pdfBuffer)
    const doc = await pdfjsLib.getDocument({ data: uint8Array, useSystemFonts: true }).promise

    const pageCount: number = doc.numPages
    const pages: ParsedPageResult[] = []
    let anyPageHasText = false

    // Build list of 1-indexed page numbers to process
    const pageNumbers: number[] = specificPages && specificPages.length > 0
      ? specificPages.filter(p => p >= 1 && p <= pageCount)
      : Array.from({ length: Math.min(pageCount, maxPages) }, (_, i) => i + 1)

    for (const i of pageNumbers) {
      try {
        const page = await doc.getPage(i)
        const textContent = await page.getTextContent()
        const viewport = page.getViewport({ scale: 1.0 })

        const items: TextItemPos[] = textContent.items
          .filter((item: any) => typeof item.str === 'string' && item.str.trim())
          .map((item: any) => ({
            str: item.str,
            x: item.transform[4],
            y: viewport.height - item.transform[5], // Flip Y to top-down
          }))

        // Need meaningful text (more than a header or watermark)
        const hasText = items.length > 5
        if (hasText) anyPageHasText = true

        pages.push({
          pageNumber: i,
          text: hasText ? assemblePageText(items, viewport.width) : '',
          hasText,
        })
      }
      catch (err) {
        console.warn(`[pdf-renderer] Parse: failed to extract text from page ${i}:`, err)
        pages.push({ pageNumber: i, text: '', hasText: false })
      }
    }

    return { pages, pageCount, processedPages: pageNumbers.length, hasText: anyPageHasText }
  }
  catch (err) {
    // If pdfjs-dist fails entirely (corrupted PDF, etc.), return empty result
    console.warn('[pdf-renderer] Parse: failed to parse PDF text:', err)
    return { pages: [], pageCount: 0, processedPages: 0, hasText: false }
  }
  finally {
    await rm(tempDir, { recursive: true, force: true }).catch(() => {})
  }
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? '/', `http://localhost:${PORT}`)

    // Health check
    if (req.method === 'GET' && url.pathname === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ status: 'ok' }))
      return
    }

    // Page count (lightweight — no rendering)
    if (req.method === 'POST' && url.pathname === '/page-count') {
      const contentType = (req.headers['content-type'] ?? 'application/pdf').split(';')[0].trim()

      const fileBuffer = await readBody(req)
      if (fileBuffer.length === 0) {
        res.writeHead(400, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ error: 'No file data received' }))
        return
      }

      const tempDir = await mkdtemp(join(tmpdir(), 'pdf-count-'))
      try {
        const { pageCount } = await preparePdf(fileBuffer, contentType, tempDir)
        console.info(`[pdf-renderer] Page count: ${pageCount}`)
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ pageCount }))
      }
      finally {
        await rm(tempDir, { recursive: true, force: true }).catch(() => {})
      }
      return
    }

    // Render document
    if (req.method === 'POST' && url.pathname === '/render') {
      const maxPages = Number.parseInt(
        url.searchParams.get('maxPages') ?? String(DEFAULT_MAX_PAGES),
        10,
      )
      const scale = Number.parseFloat(url.searchParams.get('scale') ?? String(DEFAULT_SCALE))
      const specificPages = parsePagesList(url.searchParams.get('pages'))
      const contentType = (req.headers['content-type'] ?? 'application/pdf').split(';')[0].trim()

      const fileBuffer = await readBody(req)
      if (fileBuffer.length === 0) {
        res.writeHead(400, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ error: 'No file data received' }))
        return
      }

      const isOffice = contentType in OFFICE_MIME_TYPES
      const label = isOffice ? OFFICE_MIME_TYPES[contentType] : 'PDF'
      const pagesLabel = specificPages ? `pages=[${specificPages.join(',')}]` : `maxPages=${maxPages}`
      console.info(`[pdf-renderer] Rendering ${label} (${(fileBuffer.length / 1024).toFixed(0)}KB, ${pagesLabel}, scale=${scale})`)
      const result = await renderDocument(fileBuffer, contentType, maxPages, scale, specificPages)
      console.info(`[pdf-renderer] Done: ${result.processedPages}/${result.pageCount} pages rendered`)

      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify(result))
      return
    }

    // Parse document text
    if (req.method === 'POST' && url.pathname === '/parse') {
      const maxPages = Number.parseInt(
        url.searchParams.get('maxPages') ?? String(DEFAULT_MAX_PAGES),
        10,
      )
      const specificPages = parsePagesList(url.searchParams.get('pages'))
      const contentType = (req.headers['content-type'] ?? 'application/pdf').split(';')[0].trim()

      const fileBuffer = await readBody(req)
      if (fileBuffer.length === 0) {
        res.writeHead(400, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ error: 'No file data received' }))
        return
      }

      const pagesLabel = specificPages ? `pages=[${specificPages.join(',')}]` : `maxPages=${maxPages}`
      console.info(`[pdf-renderer] Parsing text (${(fileBuffer.length / 1024).toFixed(0)}KB, ${pagesLabel})`)
      const result = await parsePdfDocument(fileBuffer, contentType, maxPages, specificPages)
      console.info(`[pdf-renderer] Parse done: ${result.processedPages}/${result.pageCount} pages, hasText=${result.hasText}`)

      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify(result))
      return
    }

    // 404
    res.writeHead(404, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ error: 'Not found' }))
  }
  catch (err) {
    const message = err instanceof Error ? err.message : 'Internal server error'
    console.error('Request error:', message)
    res.writeHead(500, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ error: message }))
  }
})

server.listen(PORT, () => {
  console.info(`pdf-renderer listening on port ${PORT} (ImageMagick + pdfjs-dist)`)
})
