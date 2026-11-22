// Google Analytics 4 — tag global (instalação manual, snippet oficial do
// Google para GA4). O script é carregado UMA única vez no <head> do layout
// raiz (src/app/layout.tsx); aqui ficam o ID de medição e a tipagem do gtag
// global, compartilhados pelo restante do app.
//
// NÃO adicionar a tag em outro lugar: duplicar o script ou o gtag('config')
// infla as métricas com pageviews duplicados.

export const GA_MEASUREMENT_ID = 'G-Y793Q3HQMT';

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
