/** @type {import('next').NextConfig} */
// The Content-Security-Policy is set per-request in proxy.ts so it can carry
// a script nonce; the static headers below apply to every response.
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "no-referrer" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
]

const nextConfig = {
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }]
  },
  experimental: { serverActions: { bodySizeLimit: "51mb" } },
  images: {
    unoptimized: true,
  },
}

export default nextConfig
