import { isPdfRendererAvailable, parsePdfText, renderPdfToImages } from '~~/server/services/pdf-renderer'
import type { PdfParseResult } from '~~/server/services/pdf-renderer'
import { isDoclingAvailable, parseWithDocling } from '~~/server/services/docling-parser'
import { extractFinancialData } from '~~/server/services/reportExtractor'

export default defineEventHandler(async (event) => {
  await requireAuth(event)
  const id = getRouterParam(event, 'id') as string

  const analysis = await getReportAnalysisById(id)
  const document = await getDocumentById(analysis.documentId)

  const isCareful = analysis.mode === 'careful'
  const selectedPages: number[] | undefined = analysis.selectedPages
    ? JSON.parse(analysis.selectedPages)
    : undefined

  await updateReportAnalysis(id, { status: 'processing' })

  // Set up SSE
  setResponseHeaders(event, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    'Connection': 'keep-alive',
  })

  const send = (eventName: string, data: unknown) => {
    event.node.res.write(`event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`)
  }

  const log = (type: string, message: string, percent: number) => {
    send('progress', { type, message, percent })
  }

  try {
    log('info', 'A ler documento...', 0)

    // At least one parsing service must be available
    if (!isPdfRendererAvailable() && !isDoclingAvailable()) {
      throw new Error('Nenhum serviço de análise está disponível. Configure NUXT_PDF_RENDERER_URL ou NUXT_DOCLING_PARSER_URL.')
    }

    const fileData = await blob.get(document.filePath)
    if (!fileData) {
      throw new Error('Ficheiro não encontrado no armazenamento')
    }

    const arrayBuffer = await fileData.arrayBuffer()
    const buffer = Buffer.from(arrayBuffer)

    log('info', 'A converter documento em imagens e extrair texto...', 2)
    if (selectedPages) {
      log('info', `Páginas selecionadas: ${selectedPages.join(', ')}`, 3)
    }

    // When pdf-renderer is available: render images + parse text + docling in parallel.
    // When pdf-renderer is unavailable but docling is: skip rendering, use docling only.
    let rendered: { pages: string[], pageCount: number, processedPages: number } = {
      pages: [],
      pageCount: 0,
      processedPages: 0,
    }
    let parsed: PdfParseResult = { pages: [], pageCount: 0, processedPages: 0, hasText: false }
    let doclingResult: Awaited<ReturnType<typeof parseWithDocling>> = null

    if (isPdfRendererAvailable()) {
      const [r, p, d] = await Promise.all([
        renderPdfToImages(buffer, 200, 2.0, document.fileType, selectedPages),
        parsePdfText(buffer, 200, document.fileType, selectedPages),
        isDoclingAvailable()
          ? parseWithDocling(buffer, 200, document.fileType, selectedPages)
          : Promise.resolve(null),
      ])
      rendered = r
      parsed = p
      doclingResult = d
    }
    else {
      // Docling-only mode — no page images, extract structured tables and text
      log('info', 'pdf-renderer indisponível — a usar Docling para extração estruturada.', 3)
      doclingResult = await parseWithDocling(buffer, 200, document.fileType, selectedPages)
    }

    if (doclingResult) {
      const tableCount = doclingResult.pages.reduce((sum, p) => sum + p.tables.length, 0)
      log('info', `Docling: ${tableCount} tabelas extraídas de ${doclingResult.metadata.processedPages} páginas (${doclingResult.metadata.processingTimeMs}ms).`, 8)
    }

    if (parsed.hasText) {
      log('info', `Texto extraído de ${parsed.pages.filter(p => p.hasText).length}/${parsed.processedPages} páginas (modo híbrido).`, 10)
    }
    else if (!doclingResult) {
      log('info', 'PDF sem camada de texto e Docling indisponível — a usar apenas imagens.', 10)
    }

    // In careful mode, persist rendered page images to R2 for the review UI
    if (isCareful && rendered.pages.length > 0) {
      log('info', 'A guardar imagens das páginas para revisão...', 5)
      const pagePaths: string[] = []
      for (let i = 0; i < rendered.pages.length; i++) {
        const pageBuffer = Buffer.from(rendered.pages[i], 'base64')
        // Use actual page number if selectedPages, otherwise sequential
        const pageNum = selectedPages ? selectedPages[i] : i + 1
        const pagePath = `analyses/${id}/pages/page-${pageNum}.png`
        await blob.put(pagePath, pageBuffer, { contentType: 'image/png' })
        pagePaths.push(pagePath)
      }
      await updateReportAnalysis(id, { pageImages: JSON.stringify(pagePaths) })
    }

    log('info', `A analisar ${rendered.processedPages || (doclingResult?.metadata.processedPages ?? 0)} páginas com IA...`, 17)

    const { data: extractedData, logger: extractionLogger } = await extractFinancialData(
      rendered.pages,
      (type, message, percent) => log(type, message, percent),
      isCareful,
      parsed.hasText ? parsed.pages : undefined,
      doclingResult ?? undefined,
    )

    log('info', 'A guardar resultados...', 98)

    const finalStatus = isCareful ? 'pending_review' : 'completed'

    await updateReportAnalysis(id, {
      status: finalStatus,
      extractedData: JSON.stringify(extractedData),
      extractionLogs: extractionLogger.toJSON(),
    })

    send('complete', { message: 'Análise concluída', data: extractedData, percent: 100, status: finalStatus })
  }
  catch (error) {
    console.error(`[report-analysis] Analysis ${id} failed:`, error)

    const errorMessage = error instanceof Error ? error.message : 'Análise falhou'

    await updateReportAnalysis(id, {
      status: 'failed',
      errorMessage,
    })

    send('error', { message: errorMessage })
  }

  event.node.res.end()
})
