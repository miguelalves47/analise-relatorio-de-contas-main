<template>
  <svg viewBox="0 0 160 54" role="img" aria-label="VRC">
    <!-- Back layer -->
    <rect x="14" y="4" width="22" height="30" rx="3" fill="#4F5BD5" opacity="0.2" />
    <!-- Middle layer -->
    <rect x="8" y="12" width="22" height="30" rx="3" fill="#4F5BD5" opacity="0.45" />
    <!-- Front layer -->
    <rect x="2" y="20" width="22" height="30" rx="3" fill="#4F5BD5" />

    <!-- Lines on front layer -->
    <line x1="7" y1="32" x2="17" y2="32" stroke="white" stroke-width="1.5" stroke-linecap="round" opacity="0.6" />
    <line x1="7" y1="36" x2="19" y2="36" stroke="white" stroke-width="1.5" stroke-linecap="round" opacity="0.6" />
    <line x1="7" y1="40" x2="15" y2="40" stroke="white" stroke-width="1.5" stroke-linecap="round" opacity="0.4" />

    <!-- VRC text — Outfit, geometric with sharp terminals -->
    <text
      x="44"
      y="48"
      font-family="'Outfit', system-ui, sans-serif"
      font-size="52"
      font-weight="700"
      letter-spacing="-1.5"
      fill="currentColor"
    >VRC</text>
  </svg>
</template>
