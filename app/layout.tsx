import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import { Geist, Geist_Mono } from 'next/font/google'
import './globals.css'
import { PwaReceiver } from '@/components/pwa-receiver'

const geistSans = Geist({ subsets: ['latin'], variable: '--font-geist-sans' })
const geistMono = Geist_Mono({ subsets: ['latin'], variable: '--font-geist-mono' })

const siteUrl = 'https://fivip-v5-development-git-fivip-v6-superapp-fivip-corp.vercel.app'
const socialTitle = 'FIVIP PRO | Remesas y servicios'
const socialDescription = 'Remesas, encomiendas y servicios de FIVIP PRO. Accede a tu cuenta desde nuestra plataforma.'

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  robots: { index: false, follow: false },
  openGraph: {
    type: 'website',
    locale: 'es_PE',
    siteName: 'FIVIP PRO',
    title: socialTitle,
    description: socialDescription,
    url: '/login',
    images: [{ url: '/social-card.png?v=3', width: 1200, height: 630, type: 'image/png', alt: 'FIVIP PRO — Remesas, encomiendas y servicios' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: socialTitle,
    description: socialDescription,
    images: ['/social-card.png?v=3'],
  },
  title: {
    default: 'FIVIP PRO V6',
    template: '%s | FIVIP PRO V6',
  },
  description: 'Sistema administrativo FIVIP PRO para operaciones de remesas y servicios financieros.',
  applicationName: 'FIVIP PRO V6',
  appleWebApp: {
    capable: true,
    title: 'FIVIP PRO V6',
    statusBarStyle: 'black-translucent',
  },
  formatDetection: { telephone: false },
  icons: {
    icon: [{ url: '/fivip-app-v3-favicon.png', sizes: '32x32', type: 'image/png' }],
    apple: [{ url: '/fivip-app-v3-apple.png', sizes: '180x180', type: 'image/png' }],
  },
}

export const viewport: Viewport = {
  colorScheme: 'light',
  themeColor: '#101010',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="es" className={`light ${geistSans.variable} ${geistMono.variable}`}>
      <body className="font-sans antialiased">
        <PwaReceiver />
        {children}
        {process.env.NODE_ENV === 'production' && <Analytics />}
      </body>
    </html>
  )
}
