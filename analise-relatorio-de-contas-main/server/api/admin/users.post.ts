import { z } from 'zod'

const createUserSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  firstName: z.string().min(1, 'First name is required'),
  lastName: z.string().min(1, 'Last name is required'),
  role: z.enum(['admin', 'manager', 'user']).default('user'),
})

export default defineEventHandler(async (event) => {
  const currentUser = await requireRole(event, ['admin', 'manager'])

  const body = await readValidatedBody(event, createUserSchema.parse)

  if (body.role === 'admin' && currentUser.role !== 'admin') {
    throw createError({
      statusCode: 403,
      statusMessage: 'Only admins can create admin users',
    })
  }

  const existingUser = await queryUserByEmail(body.email)
  if (existingUser) {
    throw createError({
      statusCode: 409,
      statusMessage: 'A user with this email already exists',
    })
  }

  const passwordHash = await hashPassword(body.password)

  const user = await createUser({
    email: body.email,
    passwordHash,
    firstName: body.firstName,
    lastName: body.lastName,
    role: body.role,
  })

  return {
    id: user.id,
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    role: user.role,
    createdAt: user.createdAt,
  }
})
