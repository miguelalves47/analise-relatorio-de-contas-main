import { z } from 'zod'
import { SETTINGS_KEY_EXTRACTION_PROMPT } from '~~/server/services/prompt-defaults'

const bodySchema = z.object({
  template: z.string().min(1),
})

export default defineEventHandler(async (event) => {
  await requireRole(event, ['admin', 'manager'])

  const { template } = await readValidatedBody(event, bodySchema.parse)
  await setSetting(SETTINGS_KEY_EXTRACTION_PROMPT, template)

  return { ok: true }
})
