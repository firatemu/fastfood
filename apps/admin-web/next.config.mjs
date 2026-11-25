import { fileURLToPath } from 'node:url';

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Next 16 dev server self-identifies as localhost; browsing via 127.0.0.1 blocks
  // the HMR / RSC debug channel and leaves the App Router tree unhydrated (documented
  // in PROJECT_STATUS.md § admin 127.0.0.1 vs localhost).
  allowedDevOrigins: ['127.0.0.1', '[::1]'],
  experimental: {
    reactDebugChannel: false,
  },
  output: 'standalone',
  outputFileTracingRoot: fileURLToPath(new URL('../../', import.meta.url)),
  transpilePackages: [
    '@fastfood/api-client',
    '@fastfood/config',
    '@fastfood/contracts',
    '@fastfood/domain-types',
    '@fastfood/maps',
  ],
  // Move `experimental.typedRoutes` to the top-level `typedRoutes` field per Next 16.
  typedRoutes: true,
};

export default nextConfig;
