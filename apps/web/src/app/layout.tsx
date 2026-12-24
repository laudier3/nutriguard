import type { Metadata, Viewport } from 'next';
import { ThemeProvider } from 'next-themes';
import { AuthProvider } from '@/stores/auth-store';
import { QueryProvider } from '@/components/shared/providers';
import { ChatWidget } from '@/components/chat/chat-widget';
import { ReviewPrompt } from '@/components/feedback/review-prompt';
import { OfflineScreen } from '@/components/shared/offline-screen';
import { ServiceWorkerRegister } from '@/components/shared/service-worker-register';
import { PwaInstallRegister } from '@/components/shared/pwa-install-register';
import { AdvancedPwaSetup } from '@/components/shared/advanced-pwa-setup';
import { GoogleAnalytics } from '@/components/shared/google-analytics';
import { GA_MEASUREMENT_ID, ADS_ACCOUNT_ID } from '@/lib/ga';
import { Toaster } from 'sonner';
import './globals.css';

export const metadata: Metadata = {
  // Base para resolver og:image/urls absolutas no preview de links
  // (WhatsApp/redes ignoram URLs relativas). Em produção NEXT_PUBLIC_API_URL
  // aponta para https://nutriguards.com.br (mesma origem do web).
  metadataBase: new URL(process.env.NEXT_PUBLIC_API_URL || 'https://nutriguards.com.br'),
  title: {
    default: 'NutriGuards — Gestão de Segurança Alimentar',
    template: '%s | NutriGuards',
  },
  description: 'Plataforma completa para consultores de alimentos, nutricionistas e estabelecimentos. Gerencie inspeções, documentos, checklists e conformidade sanitária.',
  keywords: [
    'segurança alimentar',
    'consultoria alimentar',
    'inspeção sanitária',
    'checklist higiene',
    'nutrição',
    'ANVISA',
    'HACCP',
    'POP',
    'BPF',
    'rotulagem',
    'tabela nutricional',
    'SaaS',
    'food safety',
  ],
  authors: [{ name: 'NutriGuards' }],
  creator: 'NutriGuards',
  publisher: 'NutriGuards',
  robots: {
    index: true,
    follow: true,
  },
  openGraph: {
    type: 'website',
    locale: 'pt_BR',
    siteName: 'NutriGuards',
    title: 'NutriGuards — Gestão de Segurança Alimentar',
    description: 'Plataforma completa para consultores de alimentos. Inspeções, documentos, checklists e conformidade sanitária em um só lugar.',
    // Imagem escolhida pelo dono (nutris.jpeg, otimizada para o limite de
    // ~300KB do WhatsApp — o original de 724KB não renderiza no preview)
    images: [{ url: '/nutris-og.jpg', width: 1200, height: 670 }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'NutriGuards — Gestão de Segurança Alimentar',
    description: 'Plataforma completa para consultores de alimentos.',
    images: ['/nutris-og.jpg'],
  },
  icons: {
    icon: '/icon.svg',
    apple: '/apple-touch-icon.png',
  },
  // PWA — manifest + metas de instalação
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'NutriGuards',
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: '#059669',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <head>
        {/* Google Analytics 4 — instalação manual da tag global.
            Fica no layout raiz, então cobre todas as rotas; o gtag('config')
            abaixo envia o primeiro pageview (as navegações SPA seguintes são
            rastreadas pelo componente <GoogleAnalytics />). */}
        <script
          async
          src={`https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`}
        />
        <script
          dangerouslySetInnerHTML={{
            __html: `
              window.dataLayer = window.dataLayer || [];
              function gtag(){dataLayer.push(arguments);}
              gtag('js', new Date());
              gtag('config', '${GA_MEASUREMENT_ID}');
              gtag('config', '${ADS_ACCOUNT_ID}');
            `,
          }}
        />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen bg-background antialiased">
        <ThemeProvider
          attribute="class"
          defaultTheme="light"
          enableSystem
          disableTransitionOnChange
        >
          <QueryProvider>
            <AuthProvider>
              {children}
              <Toaster
                position="top-right"
                richColors
                closeButton
                toastOptions={{
                  style: {
                    borderRadius: '12px',
                    border: '1px solid var(--border)',
                  },
                }}
              />
              <ChatWidget />
              <ReviewPrompt />
              <OfflineScreen />
              <ServiceWorkerRegister />
              <PwaInstallRegister />
              <AdvancedPwaSetup />
              <GoogleAnalytics />
            </AuthProvider>
          </QueryProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
