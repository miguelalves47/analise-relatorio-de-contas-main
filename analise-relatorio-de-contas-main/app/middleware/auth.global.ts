export default defineNuxtRouteMiddleware((to) => {
  const { loggedIn } = useUserSession()

  const publicRoutes = ['/login']

  const isPublic = publicRoutes.includes(to.path)

  if (isPublic) {
    if (loggedIn.value) {
      return navigateTo('/')
    }
    return
  }

  if (!loggedIn.value) {
    return navigateTo('/login')
  }
})
