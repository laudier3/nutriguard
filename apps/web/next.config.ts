import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Build standalone — obrigatório para o Dockerfile.web em produção
  // (a imagem copia .next/standalone e roda node server.js)
  output: 'standalone',

  // Compressão em produção
  compress: true,

  // Geração de source maps apenas em dev
  productionBrowserSourceMaps: false,

  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**',
      },
      {
        protocol: 'http',
        hostname: 'localhost',
      },
    ],
    // Cache de imagens otimizadas
    minimumCacheTTL: 86400, // 24h
    deviceSizes: [640, 750, 828, 1080, 1200, 1920],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
    formats: ['image/webp', 'image/avif'],
  },

  // Compressão de resposta do servidor
  poweredByHeader: false,

  experimental: {
    serverActions: {
      bodySizeLimit: '10mb',
    },
    // Otimizar CSS em produção
    optimizePackageImports: [
      'lucide-react',
      '@radix-ui/react-icons',
      'date-fns',
      'lodash-es',
    ],
    // Turbopack em dev é mais rápido (já ativo por padrão)
    turbo: undefined,
  },

  async rewrites() {
    return [
      {
        source: '/api/:path*',
        destination: `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001'}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;
