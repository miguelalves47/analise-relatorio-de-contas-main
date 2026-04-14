import { getOpenAIClient } from '~~/server/services/openai'
import { buildPdfImageParts, isPdfRendererAvailable, renderPdfToImages } from '~~/server/services/pdf-renderer'

export default defineEventHandler(async (event) => {
  await requireAuth(event)
  const id = getRouterParam(event, 'id') as string

  const document = await getDocumentById(id)

  await updateDocumentAnalysis(id, { analysisStatus: 'processing' })

  // Set up SSE
  setResponseHeaders(event, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    'Connection': 'keep-alive',
  })

  const send = (eventName: string, data: unknown) => {
    event.node.res.write(`event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`)
  }

  try {
    send('progress', { message: 'Reading document...' })

    const fileData = await blob.get(document.filePath)
    if (!fileData) {
      throw new Error('File not found in storage')
    }

    const arrayBuffer = await fileData.arrayBuffer()
    const buffer = Buffer.from(arrayBuffer)
    const mimeType = document.fileType || 'application/octet-stream'
    const isPdf = mimeType === 'application/pdf'

    const openai = getOpenAIClient()
    let userContent: any[]

    if (isPdf && isPdfRendererAvailable()) {
      // PDF: render pages as images via pdf-renderer service
      send('progress', { message: 'Rendering PDF pages...' })
      const rendered = await renderPdfToImages(buffer)

      send('progress', { message: 'Analyzing with AI...' })
      const { textPart, imageParts } = buildPdfImageParts(
        rendered.pages,
        rendered.pageCount,
        rendered.processedPages,
      )
      userContent = [...imageParts, textPart]
    }
    else {
      // Image or PDF without renderer: send as base64 directly
      send('progress', { message: 'Analyzing with AI...' })
      const base64 = buffer.toString('base64')
      userContent = [
        {
          type: 'image_url',
          image_url: {
            url: `data:${mimeType};base64,${base64}`,
          },
        },
        {
          type: 'text',
          text: 'Analyze this document. Extract all relevant information and return it as a structured JSON object.',
        },
      ]
    }

    const response = await openai.chat.completions.create({
      model: 'gpt-4o',
      messages: [
        {
          role: 'system',
          content: 'You are a document analysis assistant. Analyze the provided document and extract key information. Return your analysis as a JSON object with relevant fields.',
        },
        {
          role: 'user',
          content: userContent,
        },
      ],
      response_format: { type: 'json_object' },
    })

    const result = response.choices[0]?.message?.content || '{}'

    send('progress', { message: 'Saving results...' })

    await updateDocumentAnalysis(id, {
      analysisStatus: 'completed',
      analysisResult: result,
    })

    send('complete', { message: 'Analysis complete' })
  }
  catch (error) {
    console.error(`[analyze] Document ${id} analysis failed:`, error)

    await updateDocumentAnalysis(id, { analysisStatus: 'failed' })

    send('error', { message: 'Analysis failed. Please try again.' })
  }

  event.node.res.end()
})
