/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {serverActions: {bodySizeLimit: '4mb'}},
  typescript: {
    ignoreBuildErrors: true,
  },
  async headers() {
    return [{ source: '/fivip-sw.js', headers: [{ key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' }, { key: 'Service-Worker-Allowed', value: '/' }] }]
  },
  images: {
    unoptimized: true,
  },
}

export default nextConfig
