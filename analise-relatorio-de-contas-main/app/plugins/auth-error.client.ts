export default defineNuxtPlugin(() => {
  const { clear } = useUserSession()

  useNuxtApp().hook('vue:error', async (error: any) => {
    if (error?.statusCode === 401) {
      await clear()
      await navigateTo('/login')
    }
  })
})
