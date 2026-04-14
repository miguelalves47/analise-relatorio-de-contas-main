export default defineEventHandler(async (event) => {
  const { id: userId } = await requireAuth(event)

  return listReportAnalyses(userId)
})
