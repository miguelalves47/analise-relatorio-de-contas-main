import { z } from 'zod'

const bodySchema = z.object({
  title: z.string().min(1).max(200),
})

export default defineEventHandler(async (event) => {
  await requireAuth(event)
  const id = getRouterParam(event, 'id') as string

  const { title } = await readValidatedBody(event, bodySchema.parse)

  await getReportAnalysisById(id)

  const updated = await updateReportAnalysis(id, { title })

  return updated
})
