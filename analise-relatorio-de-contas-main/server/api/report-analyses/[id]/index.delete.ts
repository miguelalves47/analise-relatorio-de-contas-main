export default defineEventHandler(async (event) => {
  await requireAuth(event)
  const id = getRouterParam(event, 'id') as string

  await getReportAnalysisById(id)
  await deleteReportAnalysis(id)

  return { success: true }
})
