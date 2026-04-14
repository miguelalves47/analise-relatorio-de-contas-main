export default defineEventHandler(async (event) => {
  await requireRole(event, ['admin', 'manager'])

  const settings = await queryAllSettings()

  return settings.reduce(
    (acc, s) => {
      acc[s.key] = s.value
      return acc
    },
    {} as Record<string, string>,
  )
})
