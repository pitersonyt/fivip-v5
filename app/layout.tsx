import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import { Geist, Geist_Mono } from 'next/font/google'
import './globals.css'


const geistSans = Geist({ subsets: ['latin'], variable: '--font-geist-sans' })
const geistMono = Geist_Mono({ subsets: ['latin'], variable: '--font-geist-mono' })

const siteUrl = 'https://fivippro.vercel.app'
const socialTitle = 'FIVIP PRO | Remesas y servicios'
const socialDescription = 'Remesas, encomiendas y servicios de FIVIP PRO. Accede a tu cuenta desde nuestra plataforma.'

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  robots: { index: false, follow: false },
  title: {
    default: 'FIVIP PRO V6',
    template: '%s | FIVIP PRO V6',
  },
  description: 'Portal de clientes FIVIP PRO.',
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

        {children}
        {process.env.NODE_ENV === 'production' && <Analytics />}
      </body>
    </html>
  )
}
