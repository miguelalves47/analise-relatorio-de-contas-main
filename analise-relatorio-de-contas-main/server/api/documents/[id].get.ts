export default defineEventHandler(async (event) => {
  await requireAuth(event)
  const id = getRouterParam(event, 'id') as string

  const document = await getDocumentById(id)

  return document
})
