import type { User } from '#auth-utils'
import type { H3Event } from 'h3'

type Role = User['role']

export async function requireAuth(event: H3Event) {
  const session = await getUserSession(event)

  if (!session.user) {
    throw createError({
      statusCode: 401,
      statusMessage: 'Unauthorized',
    })
  }

  return session.user
}

export async function requireRole(event: H3Event, roles: Role[]) {
  const user = await requireAuth(event)
  if (!roles.includes(user.role)) {
    throw createError({ statusCode: 403, statusMessage: 'Forbidden' })
  }
  return user
}
