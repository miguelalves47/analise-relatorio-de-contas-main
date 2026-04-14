export default defineEventHandler(async (event) => {
  // Only validate on API routes that require auth
  const path = getRequestURL(event).pathname
  if (!path.startsWith('/api/') || path.startsWith('/api/auth/'))
    return

  const session = await getUserSession(event)
  if (!session.user)
    return

  const user = await db
    .select({ id: schema.users.id })
    .from(schema.users)
    .where(eq(schema.users.id, session.user.id))
    .get()

  if (!user) {
    await clearUserSession(event)
    throw createError({ statusCode: 401, statusMessage: 'Session expired' })
  }
})
