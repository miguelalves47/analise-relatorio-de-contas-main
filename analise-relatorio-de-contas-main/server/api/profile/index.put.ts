import { z } from 'zod'

const updateProfileSchema = z.object({
  firstName: z.string().min(1, 'First name is required').optional(),
  lastName: z.string().min(1, 'Last name is required').optional(),
  email: z.string().email('Invalid email').optional(),
  avatarUrl: z.string().nullable().optional(),
})

export default defineEventHandler(async (event) => {
  const sessionUser = await requireAuth(event)
  const body = await readValidatedBody(event, updateProfileSchema.parse)

  if (body.email && body.email !== sessionUser.email) {
    const existing = await queryUserByEmail(body.email)
    if (existing) {
      throw createError({
        statusCode: 409,
        statusMessage: 'Email already in use',
      })
    }
  }

  const updated = await updateUser(sessionUser.id, body)

  await setUserSession(event, {
    user: {
      id: updated.id,
      email: updated.email,
      name: `${updated.firstName} ${updated.lastName}`,
      firstName: updated.firstName,
      lastName: updated.lastName,
      avatarUrl: updated.avatarUrl,
      role: updated.role,
    },
  })

  return {
    id: updated.id,
    email: updated.email,
    firstName: updated.firstName,
    lastName: updated.lastName,
    avatarUrl: updated.avatarUrl,
  }
})
