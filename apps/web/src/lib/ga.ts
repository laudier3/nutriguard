// Google Analytics 4 — tag global (instalação manual, snippet oficial do
// Google para GA4). O script é carregado UMA única vez no <head> do layout
// raiz (src/app/layout.tsx); aqui ficam o ID de medição e a tipagem do gtag
// global, compartilhados pelo restante do app.
//
// NÃO adicionar a tag em outro lugar: duplicar o script ou o gtag('config')
// infla as métricas com pageviews duplicados.

export const GA_MEASUREMENT_ID = 'G-Y793Q3HQMT';

// Google Ads — conta vinculada à propriedade GA4 (23/12/2026).
export const ADS_ACCOUNT_ID = 'AW-16702751399';

// Ação de conversão primária "Cadastro teste grátis NutriGuards".
// O send_to EXATO vem da campanha — não alterar o sufixo.
export const ADS_SIGNUP_CONVERSION = 'AW-16702751399/DZY6CNXdt9MdEKeF5v4w-';

const CONVERSION_FLAG_KEY = 'ng_ads_signup_conversion';

/**
 * Dispara UMA única vez por conta a conversão de cadastro do Google Ads.
 *
 * Regra (prompt 24/12/2026): só dispara quando o cadastro foi CONCLUÍDO
 * no servidor (o chamador invoca após o 201); nunca em login, reload,
 * voltar à tela de sucesso ou cadastro com erro. A trava usa o ID da conta
 * recém-criada: recarregar a tela de sucesso ou entrar de novo com a mesma
 * conta não dispara de novo (a flag já guarda esse ID). Outra conta no
 * mesmo navegador dispara normalmente.
 */
export function fireSignupConversion(accountKey: string | undefined | null): void {
  if (!accountKey) return;
  if (typeof window === 'undefined') return;
  try {
    const alreadyFired = window.sessionStorage.getItem(CONVERSION_FLAG_KEY);
    if (alreadyFired === accountKey) return; // mesma conta: já contou
    window.gtag?.('event', 'conversion', {
      send_to: ADS_SIGNUP_CONVERSION,
      value: 1.0,
      currency: 'BRL',
    });
    window.sessionStorage.setItem(CONVERSION_FLAG_KEY, accountKey);
  } catch {
    // storage bloqueado: não derruba o cadastro
  }
}

// Tipagem mínima do objeto global criado pelo snippet do Google
// (a função `gtag` é declarada no escopo global da página).
declare global {
  interface Window {
    gtag?: {
      (command: 'config', targetId: string, config?: Record<string, unknown>): void;
      (command: 'event', eventName: string, params?: Record<string, unknown>): void;
      (command: 'js', date: Date): void;
      (command: 'set', params: Record<string, unknown>): void;
    };
  }
}
