export default defineEventHandler(async (event) => {
  await requireRole(event, ['admin', 'manager'])

  const users = await queryAllUsers()

  return users
})
