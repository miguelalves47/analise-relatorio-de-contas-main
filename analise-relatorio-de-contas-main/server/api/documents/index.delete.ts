export default defineEventHandler(async (event) => {
  const user = await requireAuth(event)

  await deleteAllUserDocuments(user.id)

  return { success: true }
})
