export default defineEventHandler(async (event) => {
  await requireAuth(event)
  const id = getRouterParam(event, 'id') as string

  const analysis = await getReportAnalysisById(id)

  if (!analysis.extractionLogs) {
    throw createError({ statusCode: 404, statusMessage: 'No extraction logs available for this analysis' })
  }

  return JSON.parse(analysis.extractionLogs)
})
