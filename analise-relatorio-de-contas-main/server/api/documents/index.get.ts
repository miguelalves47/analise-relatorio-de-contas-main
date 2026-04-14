export default defineEventHandler(async (event) => {
  const user = await requireAuth(event)

  const documents = await queryUserDocuments(user.id)

  return documents
})
