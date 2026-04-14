export default defineEventHandler(async (event) => {
  await requireAuth(event)
  const slug = getRouterParam(event, 'slug') as string

  const analysis = await getReportAnalysisBySlug(slug)

  // Check if the source document still exists
  const document = await db
    .select({ id: schema.documents.id })
    .from(schema.documents)
    .where(eq(schema.documents.id, analysis.documentId))
    .get()

  const pageCount = analysis.pageImages
    ? (JSON.parse(analysis.pageImages) as string[]).length
    : 0

  return {
    ...analysis,
    extractedData: analysis.extractedData ? JSON.parse(analysis.extractedData) : null,
    hasDocument: !!document,
    pageCount,
  }
})
