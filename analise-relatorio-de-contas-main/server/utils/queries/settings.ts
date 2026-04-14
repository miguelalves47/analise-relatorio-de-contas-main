export async function getSetting(key: string): Promise<string | null> {
  const row = await db.select().from(schema.settings).where(eq(schema.settings.key, key)).get()

  return row?.value ?? null
}

export async function setSetting(key: string, value: string) {
  const existing = await db.select().from(schema.settings).where(eq(schema.settings.key, key)).get()

  if (existing) {
    await db
      .update(schema.settings)
      .set({ value, updatedAt: new Date() })
      .where(eq(schema.settings.key, key))
  }
  else {
    await db.insert(schema.settings).values({ key, value })
  }
}

export async function deleteSetting(key: string) {
  await db.delete(schema.settings).where(eq(schema.settings.key, key))
}

export async function queryAllSettings() {
  return db.select().from(schema.settings).all()
}
