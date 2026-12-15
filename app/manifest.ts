import type { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'FIVIP PRO',
    short_name: 'FIVIP PRO',
    description: 'FIVIP PRO: remesas y servicios para clientes, agentes y administración.',
    lang: 'es',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'any',
    background_color: '#101010',
    theme_color: '#101010',
    icons: [
      { src: '/fivip-app-v3-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/fivip-app-v3-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    ],
  }
}
