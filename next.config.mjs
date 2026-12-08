/** @type {import('next').NextConfig} */
// Content-Security-Policy. `script-src`/`style-src` keep 'unsafe-inline'
// because Next's bootstrap scripts and HeroUI/React Aria inline styles have
// no nonce plumbing yet (see docs/2026-05-hardening.md); every other
// directive is restrictive, and connect-src is pinned to this deployment's
// Appwrite endpoint (https + wss) instead of a wildcard.
const appwriteConnectSrc = (() => {
  const endpoint = process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT || ""
  try {
    const origin = new URL(endpoint).origin
    return `${origin} ${origin.replace(/^http/, "ws")}`
  } catch {
    return ""
  }
})()

const contentSecurityPolicy = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  `connect-src 'self'${appwriteConnectSrc ? ` ${appwriteConnectSrc}` : ""}`,
  "worker-src 'self' blob:",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "base-uri 'self'",
  "object-src 'none'",
].join("; ")

const securityHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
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
