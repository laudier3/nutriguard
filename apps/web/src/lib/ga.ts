// Google Analytics 4 — tag global (instalação manual, snippet oficial do
// Google para GA4). O script é carregado UMA única vez no <head> do layout
// raiz (src/app/layout.tsx); aqui ficam o ID de medição e a tipagem do gtag
// global, compartilhados pelo restante do app.
//
// NÃO adicionar a tag em outro lugar: duplicar o script ou o gtag('config')
// infla as métricas com pageviews duplicados.
//
// O ID de medição vem do ambiente (NEXT_PUBLIC_GA_MEASUREMENT_ID, definido
// no .env da VPS e no docker-compose.prod.yml). Desde 24/12/2026 o
// NutriGuards tem propriedade própria — NUNCA usar o G- da propriedade
// "appmassage-7baca" (VoltaraBR), que mede outros projetos.

export const GA_MEASUREMENT_ID =
  process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID || 'G-Y793Q3HQMT';

// Google Ads — conta vinculada à propriedade GA4 do NutriGuards (23/12/2026).
export const ADS_ACCOUNT_ID = 'AW-16702751399';

// Ação de conversão primária "Cadastro teste grátis NutriGuards".
// O send_to EXATO vem da campanha — não alterar o sufixo.
export const ADS_SIGNUP_CONVERSION = 'AW-16702751399/DZY6CNXdt9MdEKeF5v4w-';

// Trava por conta recém-criada (localStorage: sobrevive a troca de aba;
// guarda os últimos N ids de conta que já dispararam).
const SIGNUP_FIRED_KEY = 'ng_signup_events_fired';
const SIGNUP_FIRED_MAX = 50;

/**
 * Dispara UMA única vez por conta: o evento GA4 `sign_up` e a conversão do
 * Google Ads de cadastro.
 *
 * Regra (prompt 24/12/2026): só dispara quando o cadastro foi CONCLUÍDO
 * no servidor (o chamador invoca após o 201); nunca em login, reload,
 * voltar à tela de sucesso ou cadastro com erro. A trava usa o ID da conta
 * recém-criada: recarregar a tela de sucesso, entrar de novo com a mesma
 * conta ou abrir outra aba não dispara de novo (a lista já guarda esse ID).
 * Outra conta no mesmo navegador dispara normalmente.
 */
export function fireSignupEvents(accountKey: string | undefined | null): void {
  if (!accountKey) return;
  if (typeof window === 'undefined') return;
  try {
    let fired: string[] = [];
    try {
      const raw = window.localStorage.getItem(SIGNUP_FIRED_KEY);
      fired = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(fired)) fired = [];
    } catch {
      fired = [];
    }
    if (fired.includes(accountKey)) return; // mesma conta: já contou

    // Evento GA4 (sem dados pessoais nos parâmetros)
    window.gtag?.('event', 'sign_up', { method: 'email' });
    // Conversão do Google Ads (primária)
    window.gtag?.('event', 'conversion', {
      send_to: ADS_SIGNUP_CONVERSION,
      value: 1.0,
      currency: 'BRL',
    });

    fired.push(accountKey);
    if (fired.length > SIGNUP_FIRED_MAX) fired = fired.slice(-SIGNUP_FIRED_MAX);
    try {
      window.localStorage.setItem(SIGNUP_FIRED_KEY, JSON.stringify(fired));
    } catch {
      // storage bloqueado: dispara mesmo sem registrar a trava
    }
  } catch {
    // nunca derruba o cadastro
  }
}

/**
 * Clique no CTA principal (teste grátis) — evento de clique nomeado, sem
 * parâmetros pessoais.
 */
export function fireCtaClick(ctaName: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.gtag?.('event', 'cta_click', { cta: ctaName });
  } catch {
    // silencioso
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
