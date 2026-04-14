export async function createUser(data: {
  email: string
  passwordHash: string
  firstName: string
  lastName: string
  role?: 'admin' | 'manager' | 'user'
}) {
  const [user] = await db
    .insert(schema.users)
    .values({
      email: data.email,
      passwordHash: data.passwordHash,
      firstName: data.firstName,
      lastName: data.lastName,
      role: data.role ?? 'user',
    })
    .returning()

  return user
}

export async function queryUserByEmail(email: string) {
  const user = await db.select().from(schema.users).where(eq(schema.users.email, email)).get()

  return user ?? null
}

export async function getUserById(id: string) {
  const user = await db.select().from(schema.users).where(eq(schema.users.id, id)).get()

  if (!user) {
    throw createError({ statusCode: 404, statusMessage: 'User not found' })
  }

  return user
}

export async function queryAllUsers() {
  return db
    .select({
      id: schema.users.id,
      email: schema.users.email,
      firstName: schema.users.firstName,
      lastName: schema.users.lastName,
      role: schema.users.role,
      avatarUrl: schema.users.avatarUrl,
      createdAt: schema.users.createdAt,
      updatedAt: schema.users.updatedAt,
    })
    .from(schema.users)
    .all()
}

export async function deleteUser(id: string) {
  const [deleted] = await db.delete(schema.users).where(eq(schema.users.id, id)).returning()

  return deleted
}

export async function updateUser(
  id: string,
  data: Partial<{
    firstName: string
    lastName: string
    email: string
    avatarUrl: string | null
    passwordHash: string
  }>,
) {
  const [updated] = await db
    .update(schema.users)
    .set({
      ...data,
      updatedAt: new Date(),
    })
    .where(eq(schema.users.id, id))
    .returning()

  return updated
}
