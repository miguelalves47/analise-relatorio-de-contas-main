export async function createDocument(data: {
  userId: string
  fileName: string
  filePath: string
  fileType: string
}) {
  const [doc] = await db
    .insert(schema.documents)
    .values({
      userId: data.userId,
      fileName: data.fileName,
      filePath: data.filePath,
      fileType: data.fileType,
      analysisStatus: 'pending',
    })
    .returning()

  return doc
}

export async function queryUserDocuments(userId: string) {
  return db
    .select()
    .from(schema.documents)
    .where(eq(schema.documents.userId, userId))
    .orderBy(desc(schema.documents.createdAt))
    .all()
}

export async function getDocumentById(id: string) {
  const doc = await db.select().from(schema.documents).where(eq(schema.documents.id, id)).get()

  if (!doc) {
    throw createError({ statusCode: 404, statusMessage: 'Document not found' })
  }

  return doc
}

export async function updateDocumentAnalysis(
  id: string,
  data: {
    analysisStatus: string
    analysisResult?: string
  },
) {
  const [updated] = await db
    .update(schema.documents)
    .set({
      ...data,
      updatedAt: new Date(),
    })
    .where(eq(schema.documents.id, id))
    .returning()

  return updated
}

export async function deleteDocument(id: string) {
  await db.delete(schema.documents).where(eq(schema.documents.id, id))
}

export async function deleteAllUserDocuments(userId: string) {
  const docs = await queryUserDocuments(userId)
  for (const doc of docs) {
    await blob.del(doc.filePath)
  }
  await db.delete(schema.documents).where(eq(schema.documents.userId, userId))
}
