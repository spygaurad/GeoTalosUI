/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Self-contained server bundle for the Docker image (deploy/ec2): no node_modules at runtime.
  output: 'standalone',
  poweredByHeader: false,
  devIndicators: false,
  images: {
    domains: ['your-s3-bucket.s3.amazonaws.com'],
  },
  // experimental: {
  //   devToolbar: {
  //     disabled: true,
  //   },
  // },
}

module.exports = nextConfig
