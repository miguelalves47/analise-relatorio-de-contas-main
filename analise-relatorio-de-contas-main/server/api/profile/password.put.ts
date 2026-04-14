import { z } from 'zod'

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z.string().min(8, 'New password must be at least 8 characters'),
})

export default defineEventHandler(async (event) => {
  const sessionUser = await requireAuth(event)
  const body = await readValidatedBody(event, changePasswordSchema.parse)

  const user = await getUserById(sessionUser.id)

  const valid = await verifyPassword(user.passwordHash, body.currentPassword)
  if (!valid) {
    throw createError({
      statusCode: 401,
      statusMessage: 'Current password is incorrect',
    })
  }

  const newHash = await hashPassword(body.newPassword)
  await updateUser(sessionUser.id, { passwordHash: newHash })

  return { success: true }
})
