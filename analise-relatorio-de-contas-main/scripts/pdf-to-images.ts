#!/usr/bin/env npx tsx
/**
 * CLI script: renders PDF pages as PNG images using unpdf + @napi-rs/canvas.
 *
 * Usage:
 *   cat file.pdf | npx tsx scripts/pdf-to-images.ts [--max-pages N] [--scale N]
 *
 * Reads raw PDF bytes from stdin.
 * Writes JSON to stdout: { pages: string[], pageCount: number, processedPages: number }
 *   - pages: array of base64-encoded PNG images
 * Errors are written to stderr; exits non-zero on failure.
 */

import { createIsomorphicCanvasFactory, getDocumentProxy, renderPageAsImage } from 'unpdf'

const canvasImport = () => import('@napi-rs/canvas')

function parseArgs(argv: string[]): { maxPages: number, scale: number } {
  let maxPages = 10
  let scale = 2

  for (let i = 2; i < argv.length; i++) {
    if (argv[i] === '--max-pages' && argv[i + 1]) {
      maxPages = Number.parseInt(argv[i + 1]!, 10)
      i++
    }
    else if (argv[i] === '--scale' && argv[i + 1]) {
      scale = Number.parseFloat(argv[i + 1]!)
      i++
    }
  }

  return { maxPages, scale }
}

async function readStdin(): Promise<Buffer> {
  const chunks: Buffer[] = []
  for await (const chunk of process.stdin) {
    chunks.push(Buffer.from(chunk))
  }
  return Buffer.concat(chunks)
}

async function main() {
  const { maxPages, scale } = parseArgs(process.argv)

  const pdfBuffer = await readStdin()
  if (pdfBuffer.length === 0) {
    throw new Error('No PDF data received on stdin')
  }

  const pdfData = new Uint8Array(pdfBuffer)
  const CanvasFactory = await createIsomorphicCanvasFactory(canvasImport)
  const pdf = await getDocumentProxy(pdfData, { CanvasFactory })

  const pageCount = pdf.numPages
  if (pageCount === 0) {
    throw new Error('PDF has no pages')
  }

  const pagesToProcess = Math.min(pageCount, maxPages)
  const pages: string[] = []

  for (let i = 1; i <= pagesToProcess; i++) {
    const pageImage = await renderPageAsImage(pdf, i, {
      scale,
      canvasImport,
    })
    pages.push(Buffer.from(pageImage).toString('base64'))
  }

  const result = {
    pages,
    pageCount,
    processedPages: pagesToProcess,
  }

  process.stdout.write(JSON.stringify(result))
}

main().catch((err) => {
  console.error('pdf-to-images error:', err.message || err)
  process.exit(1)
})
