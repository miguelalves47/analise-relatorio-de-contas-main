let seeded = false

export default defineNitroPlugin((nitroApp) => {
  nitroApp.hooks.hook('request', async () => {
    if (seeded)
      return
    seeded = true

    try {
      const existingAdmin = await db
        .select()
        .from(schema.users)
        .where(eq(schema.users.role, 'admin'))
        .get()

      if (existingAdmin)
        return

      const passwordHash = await hashPassword('admin123!')

      await createUser({
        email: 'admin@app.local',
        passwordHash,
        firstName: 'Admin',
        lastName: 'User',
        role: 'admin',
      })

      console.info('[seed] Admin user created: admin@app.local / admin123!')
    }
    catch (error) {
      console.error('[seed] Failed to seed admin user:', error)
    }
  })
})
