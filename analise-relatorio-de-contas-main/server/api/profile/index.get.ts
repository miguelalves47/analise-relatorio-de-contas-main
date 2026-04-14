export default defineEventHandler(async (event) => {
  const sessionUser = await requireAuth(event)
  const user = await getUserById(sessionUser.id)

  return {
    id: user.id,
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    avatarUrl: user.avatarUrl,
  }
})
