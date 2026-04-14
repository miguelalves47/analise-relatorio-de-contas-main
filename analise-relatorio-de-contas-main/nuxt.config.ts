import tailwindcss from '@tailwindcss/vite'

// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: true },

  experimental: {
    viewTransition: true,
  },

  app: {
    head: {
      link: [
        {
          rel: 'icon',
          type: 'image/svg+xml',
          href: '/favicon.svg',
        },
        {
          rel: 'icon',
          type: 'image/x-icon',
          href: '/favicon.ico',
        },
        {
          rel: 'preconnect',
          href: 'https://fonts.googleapis.com',
        },
        {
          rel: 'preconnect',
          href: 'https://fonts.gstatic.com',
          crossorigin: '',
        },
        {
          rel: 'stylesheet',
          href: 'https://fonts.googleapis.com/css2?family=DM+Mono:wght@400;500&family=DM+Sans:ital,opsz,wght@0,9..40,300..700;1,9..40,300..700&family=Outfit:wght@500;600;700&display=swap',
        },
      ],
    },
  },

  modules: [
    '@nuxthub/core',
    'shadcn-nuxt',
    'nuxt-auth-utils',
    '@vueuse/nuxt',
    '@nuxtjs/color-mode',
    '@nuxtjs/i18n',
    'nuxt-charts',
  ],

  i18n: {
    strategy: 'no_prefix',
    defaultLocale: 'pt',
    detectBrowserLanguage: false,
    locales: [
      { code: 'en', name: 'English', language: 'en' },
      { code: 'pt', name: 'Português', language: 'pt' },
    ],
  },

  colorMode: {
    classSuffix: '',
    preference: 'system',
    fallback: 'light',
  },

  css: ['~/assets/css/main.css'],

  shadcn: {
    prefix: 'UI',
    componentDir: './app/components/ui',
  },

  hub: {
    db: 'sqlite',
    blob: true,
  },

  runtimeConfig: {
    openaiApiKey: '',
    pdfRendererUrl: '',
    doclingParserUrl: '',
    session: {
      maxAge: 60 * 60 * 24 * 7, // 7 days
    },
  },

  vite: {
    plugins: [tailwindcss()],
  },
})
