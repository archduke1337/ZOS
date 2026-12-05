/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: { serverActions: { bodySizeLimit: "51mb" } },
  images: {
    unoptimized: true,
  },
}

export default nextConfig
