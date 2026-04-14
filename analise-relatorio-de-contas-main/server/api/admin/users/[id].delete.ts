export default defineEventHandler(async (event) => {
  const currentUser = await requireRole(event, ['admin'])

  const userId = getRouterParam(event, 'id')
  if (!userId) {
    throw createError({ statusCode: 400, statusMessage: 'User ID is required' })
  }

  if (userId === currentUser.id) {
    throw createError({
      statusCode: 400,
      statusMessage: 'You cannot delete your own account',
    })
  }

  const user = await getUserById(userId)
  if (!user) {
    throw createError({ statusCode: 404, statusMessage: 'User not found' })
  }

  await deleteUser(userId)

  return { success: true }
})
