import type { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'FIVIP PRO V6',
    short_name: 'FIVIP',
    description: 'Sistema administrativo FIVIP PRO para remesas y servicios financieros.',
    lang: 'es',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'any',
    background_color: '#101010',
    theme_color: '#101010',
    icons: [
      { src: '/fivip-icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/fivip-icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    ],
  }
}
