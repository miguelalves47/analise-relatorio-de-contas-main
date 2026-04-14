import { z } from 'zod'

const bodySchema = z.object({
  documentId: z.string().min(1),
  mode: z.enum(['direct', 'careful']).default('direct'),
  selectedPages: z.array(z.number().int().min(1)).optional(),
})

const EXTENSION_RE = /\.[^.]+$/

export default defineEventHandler(async (event) => {
  const user = await requireAuth(event)

  const { documentId, mode, selectedPages } = await readValidatedBody(event, bodySchema.parse)

  const document = await getDocumentById(documentId)

  // Generate unique title from filename (strip extension)
  const baseTitle = document.fileName.replace(EXTENSION_RE, '')
  const title = await generateUniqueAnalysisTitle(user.id, baseTitle)

  const analysis = await createReportAnalysis(documentId, title, mode, selectedPages)

  return analysis
})
