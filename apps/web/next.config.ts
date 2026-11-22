import type { NextConfig } from 'next';

// Hosts externos realmente usados pelo app (verificado em 2026-10):
// - imagens/arquivos: sempre via /api/v1/upload/view (mesma origem)
// - fetch: viacep.com.br (CEP) e brasilapi.com.br (CNPJ)
// - scripts: js.stripe.com (checkout)
// - fontes: fonts.googleapis.com / fonts.gstatic.com
// - analytics: tag global do Google Analytics 4 (gtag.js) — script em
//   googletagmanager.com, coleta de eventos em google-analytics.com /
//   analytics.google.com (orientação oficial de CSP do Google)
const API_ORIGIN = process.env.NEXT_PUBLIC_API_URL
  ? new URL(process.env.NEXT_PUBLIC_API_URL).origin
  : null;
const APP_ORIGIN = process.env.APP_URL ? new URL(process.env.APP_URL).origin : null;

const extraImageHosts = [API_ORIGIN, APP_ORIGIN]
  .filter((o): o is string => !!o && o !== 'http://localhost:3000')
  .map((origin) => ({ protocol: 'https' as const, hostname: new URL(origin).hostname }));

// CSP de produção: scripts/fontes/connects restritos ao que o app usa.
// 'unsafe-inline' em script/style é exigido pelo próprio Next.js (inline
// bootstrap) — a mitigação real de XSS continua sendo a renderização
// escapada do React.
const CSP = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  // A propriedade GA4 G-Y793Q3HQMT está vinculada a uma conta Google Ads
  // (AW-16702751399): o gtag também dispara conversão/remarketing para
  // *.doubleclick.net e www.google.com(.br) (hosts observados em console
  // em 11/2026; orientação oficial de CSP do Google cobre esses hosts)
  "script-src 'self' 'unsafe-inline' https://js.stripe.com https://*.googletagmanager.com https://*.doubleclick.net",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  // Avatares do Google (OAuth), URLs assinadas do MinIO (bucket privado,
  // porta 9443 — origem diferente de 'self', que inclui a porta) e
  // eventuais fallbacks de pixel do GA4/Google Ads (inclui o domínio
  // regional brasileiro usado pelo pagead/1p-user-list)
  "img-src 'self' data: blob: https://lh3.googleusercontent.com https://*.googleusercontent.com https://nutriguards.com.br:9443 https://*.google-analytics.com https://*.googletagmanager.com https://*.doubleclick.net https://www.google.com https://www.google.com.br",
  // GA4 (gtag.js) envia eventos via fetch/beacon para estes domínios;
  // www.google.com cobre /rmkt e /ccm, *.doubleclick.net o /ccm/s do
  // Google Ads linkado à propriedade
  `connect-src 'self' https://viacep.com.br https://brasilapi.com.br https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com https://www.google.com https://*.doubleclick.net${API_ORIGIN && API_ORIGIN !== 'http://localhost:3001' ? ` ${API_ORIGIN}` : ''}`,
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "frame-src 'self' https://js.stripe.com",
  "media-src 'self' blob: data:",
].join('; ');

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
      { protocol: 'http', hostname: 'localhost' },
      { protocol: 'http', hostname: '127.0.0.1' },
      ...extraImageHosts,
    ],
    // Cache de imagens otimizadas
    minimumCacheTTL: 86400, // 24h
    deviceSizes: [640, 750, 828, 1080, 1200, 1920],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
    formats: ['image/webp', 'image/avif'],
  },

  // Compressão de resposta do servidor
  poweredByHeader: false,

  // Headers de segurança (CSP só em produção — em dev ela quebraria o HMR
  // e o proxy do Next; o nginx da VPS também adiciona HSTS e correlatos).
  async headers() {
    const security = [
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'X-Frame-Options', value: 'DENY' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
    ];
    if (process.env.NODE_ENV === 'production') {
      security.push({ key: 'Content-Security-Policy', value: CSP });
    }
    return [{ source: '/(.*)', headers: security }];
  },

  experimental: {
    // Número de CPUs para o build. A VPS de produção (4GB RAM) define
    // NEXT_BUILD_CPUS=2 no Dockerfile — sem o limite, os workers paralelos
    // do next build estouram RAM+swap (SIGKILL observado em 11/11/2026).
    // Local: não definido = usa todos os núcleos.
    cpus: process.env.NEXT_BUILD_CPUS
      ? Number(process.env.NEXT_BUILD_CPUS)
      : undefined,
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
