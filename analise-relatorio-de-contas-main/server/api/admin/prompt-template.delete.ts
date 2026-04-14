import { SETTINGS_KEY_EXTRACTION_PROMPT } from '~~/server/services/prompt-defaults'

export default defineEventHandler(async (event) => {
  await requireRole(event, ['admin', 'manager'])

  await deleteSetting(SETTINGS_KEY_EXTRACTION_PROMPT)

  return { ok: true }
})
