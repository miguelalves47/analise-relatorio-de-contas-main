import { nanoid } from 'nanoid'

export default defineEventHandler(async (event) => {
  const user = await requireAuth(event)

  const formData = await readMultipartFormData(event)
  if (!formData) {
    throw createError({ statusCode: 400, statusMessage: 'No form data provided' })
  }

  const files = formData.filter(f => f.name === 'files' && f.filename)
  if (files.length === 0) {
    throw createError({ statusCode: 400, statusMessage: 'At least one file is required' })
  }

  const createdDocuments = []

  for (const file of files) {
    const filename = file.filename!
    const contentType = file.type || 'application/octet-stream'
    const blobPath = `documents/${user.id}/${nanoid()}_${filename}`

    const blobResult = await blob.put(blobPath, file.data, { contentType })

    const document = await createDocument({
      userId: user.id,
      fileName: filename,
      filePath: blobResult.pathname,
      fileType: contentType,
    })

    createdDocuments.push(document)
  }

  return createdDocuments
})
