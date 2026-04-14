export default defineEventHandler(async (event) => {
  await requireAuth(event)
  const id = getRouterParam(event, 'id') as string

  const analysis = await getReportAnalysisById(id)

  return {
    ...analysis,
    extractedData: analysis.extractedData ? JSON.parse(analysis.extractedData) : null,
  }
})
