export default defineEventHandler(async () => {
  const locale = await getSetting('defaultLocale')
  return { locale: locale ?? 'en' }
})
