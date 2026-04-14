import { z } from 'zod'

const bodySchema = z.object({
  key: z.string().min(1),
  value: z.string(),
})

export default defineEventHandler(async (event) => {
  await requireRole(event, ['admin', 'manager'])

  const { key, value } = await readValidatedBody(event, bodySchema.parse)
  await setSetting(key, value)

  return { ok: true }
})
