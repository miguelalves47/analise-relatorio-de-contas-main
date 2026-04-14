import { DEFAULT_EXTRACTION_PROMPT, SETTINGS_KEY_EXTRACTION_PROMPT } from '~~/server/services/prompt-defaults'

export default defineEventHandler(async (event) => {
  await requireRole(event, ['admin', 'manager'])

  const custom = await getSetting(SETTINGS_KEY_EXTRACTION_PROMPT)

  return {
    template: custom ?? DEFAULT_EXTRACTION_PROMPT,
    isDefault: custom === null,
  }
})
