export default defineEventHandler(async (event) => {
  await requireAuth(event)

  const id = getRouterParam(event, 'id') as string
  const page = getRouterParam(event, 'page') as string

  const analysis = await getReportAnalysisById(id)

  if (!analysis.pageImages) {
    throw createError({ statusCode: 404, statusMessage: 'No page images available' })
  }

  const pagePaths: string[] = JSON.parse(analysis.pageImages)
  const pageIndex = Number.parseInt(page, 10) - 1

  if (pageIndex < 0 || pageIndex >= pagePaths.length) {
    throw createError({ statusCode: 404, statusMessage: 'Page not found' })
  }

  const imageData = await blob.get(pagePaths[pageIndex])
  if (!imageData) {
    throw createError({ statusCode: 404, statusMessage: 'Page image not found in storage' })
  }

  setResponseHeaders(event, {
    'Content-Type': 'image/png',
    'Cache-Control': 'public, max-age=86400',
  })

  return imageData
})
