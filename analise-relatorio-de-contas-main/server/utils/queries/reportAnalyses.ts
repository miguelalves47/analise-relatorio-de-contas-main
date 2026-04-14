export async function generateUniqueSlug(baseSlug: string): Promise<string> {
  const existing = await db
    .select({ slug: schema.reportAnalyses.slug })
    .from(schema.reportAnalyses)
    .where(sql`${schema.reportAnalyses.slug} LIKE ${`${baseSlug}%`}`)
    .all()

  const slugs = new Set(existing.map(r => r.slug))

  if (!slugs.has(baseSlug))
    return baseSlug

  let i = 1
  while (slugs.has(`${baseSlug}-${i}`))
    i++

  return `${baseSlug}-${i}`
}

export async function generateUniqueAnalysisTitle(userId: string, baseTitle: string): Promise<string> {
  const existing = await db
    .select({ title: schema.reportAnalyses.title })
    .from(schema.reportAnalyses)
    .innerJoin(schema.documents, eq(schema.reportAnalyses.documentId, schema.documents.id))
    .where(
      and(
        eq(schema.documents.userId, userId),
        sql`${schema.reportAnalyses.title} LIKE ${`${baseTitle}%`}`,
      ),
    )
    .all()

  const titles = new Set(existing.map(r => r.title))

  if (!titles.has(baseTitle))
    return baseTitle

  let i = 1
  while (titles.has(`${baseTitle} (${i})`))
    i++

  return `${baseTitle} (${i})`
}

export async function createReportAnalysis(
  documentId: string,
  title: string,
  mode: 'direct' | 'careful' = 'direct',
  selectedPages?: number[],
) {
  const baseSlug = slugify(title)
  const slug = await generateUniqueSlug(baseSlug)

  const [analysis] = await db
    .insert(schema.reportAnalyses)
    .values({
      documentId,
      title,
      slug,
      status: 'pending',
      mode,
      selectedPages: selectedPages ? JSON.stringify(selectedPages) : null,
    })
    .returning()

  return analysis
}

export async function getReportAnalysisById(id: string) {
  const analysis = await db
    .select()
    .from(schema.reportAnalyses)
    .where(eq(schema.reportAnalyses.id, id))
    .get()

  if (!analysis) {
    throw createError({ statusCode: 404, statusMessage: 'Report analysis not found' })
  }

  return analysis
}

export async function getReportAnalysisBySlug(slug: string) {
  const analysis = await db
    .select()
    .from(schema.reportAnalyses)
    .where(eq(schema.reportAnalyses.slug, slug))
    .get()

  if (!analysis) {
    throw createError({ statusCode: 404, statusMessage: 'Report analysis not found' })
  }

  return analysis
}

export async function queryReportAnalysisByDocumentId(documentId: string) {
  return db
    .select()
    .from(schema.reportAnalyses)
    .where(eq(schema.reportAnalyses.documentId, documentId))
    .orderBy(desc(schema.reportAnalyses.createdAt))
    .get()
}

export async function listReportAnalyses(userId: string) {
  return db
    .select({
      id: schema.reportAnalyses.id,
      title: schema.reportAnalyses.title,
      slug: schema.reportAnalyses.slug,
      status: schema.reportAnalyses.status,
      mode: schema.reportAnalyses.mode,
      createdAt: schema.reportAnalyses.createdAt,
      updatedAt: schema.reportAnalyses.updatedAt,
      documentId: schema.reportAnalyses.documentId,
      fileName: schema.documents.fileName,
      fileType: schema.documents.fileType,
    })
    .from(schema.reportAnalyses)
    .innerJoin(schema.documents, eq(schema.reportAnalyses.documentId, schema.documents.id))
    .where(eq(schema.documents.userId, userId))
    .orderBy(desc(schema.reportAnalyses.createdAt))
    .all()
}

export async function updateReportAnalysis(
  id: string,
  data: {
    title?: string
    status?: string
    extractedData?: string
    pageImages?: string
    errorMessage?: string
    extractionLogs?: string
  },
) {
  const updateData: Record<string, unknown> = { ...data, updatedAt: new Date() }

  if (data.title) {
    const baseSlug = slugify(data.title)
    const slug = await generateUniqueSlug(baseSlug)
    updateData.slug = slug
  }

  const [updated] = await db
    .update(schema.reportAnalyses)
    .set(updateData)
    .where(eq(schema.reportAnalyses.id, id))
    .returning()

  return updated
}

export async function deleteReportAnalysis(id: string) {
  await db
    .delete(schema.reportAnalyses)
    .where(eq(schema.reportAnalyses.id, id))
}
