import { getPageCount, isPdfRendererAvailable } from '~~/server/services/pdf-renderer'
import { getPageCountFromDocling, isDoclingAvailable } from '~~/server/services/docling-parser'

export default defineEventHandler(async (event) => {
  await requireAuth(event)
  const id = getRouterParam(event, 'id') as string

  const document = await getDocumentById(id)

  if (!isPdfRendererAvailable() && !isDoclingAvailable()) {
    throw createError({ statusCode: 503, statusMessage: 'No parsing service is available' })
  }

  const fileData = await blob.get(document.filePath)
  if (!fileData) {
    throw createError({ statusCode: 404, statusMessage: 'File not found in storage' })
  }

  const arrayBuffer = await fileData.arrayBuffer()
  const buffer = Buffer.from(arrayBuffer)

  // Try pdf-renderer first; fall back to docling-parser (uses pypdf, no ML)
  if (isPdfRendererAvailable()) {
    const result = await getPageCount(buffer, document.fileType)
    return result
  }

  const result = await getPageCountFromDocling(buffer, document.fileType)
  if (!result) {
    throw createError({ statusCode: 503, statusMessage: 'Failed to get page count from Docling service' })
  }
  return result
})
