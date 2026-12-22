"use client";

import Link from 'next/link';
import { Shield, ArrowRight, Menu, X } from 'lucide-react';
import { useState } from 'react';

/**
 * Cabeçalho padrão das páginas públicas secundárias (blog, legislação,
 * termos, privacidade, contato) — item 17: essas páginas não tinham
 * header/rodapé nem chamada para teste grátis.
 */
export function LandingHeader() {
  const [open, setOpen] = useState(false);

  const links = [
    { href: '/#features', label: 'Funcionalidades' },
    { href: '/#plans', label: 'Planos' },
    { href: '/blog', label: 'Blog' },
    { href: '/legislacao', label: 'Legislação' },
    { href: '/contact', label: 'Contato' },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/80 backdrop-blur-md">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        <Link href="/" className="flex items-center gap-2 flex-shrink-0">
          <div className="flex items-center justify-center w-9 h-9 rounded-lg gradient-brand shadow-md">
            <Shield className="w-5 h-5 text-white" />
          </div>
          <span className="font-bold text-lg text-foreground">NutriGuards</span>
        </Link>

        <nav className="hidden md:flex items-center gap-6">
          {links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className="text-sm text-muted-foreground hover:text-foreground transition-colors"
            >
              {l.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-3">
          <Link href="/register" className="hidden sm:block">
            <span className="inline-flex items-center gap-2 px-4 py-2 rounded-xl gradient-brand text-white text-sm font-medium shadow-md shadow-primary/25 hover:opacity-95 transition-opacity">
              Teste grátis de 14 dias <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </Link>
          <button
            className="md:hidden p-2 text-muted-foreground hover:text-foreground"
            onClick={() => setOpen(!open)}
            aria-label="Abrir menu"
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {open && (
        <nav className="md:hidden border-t border-border bg-background px-4 py-3 space-y-1">
          {links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              onClick={() => setOpen(false)}
              className="block text-sm text-muted-foreground hover:text-foreground py-2"
            >
              {l.label}
            </Link>
          ))}
          <Link
            href="/register"
            onClick={() => setOpen(false)}
            className="block text-sm font-medium text-primary py-2"
          >
            Teste grátis de 14 dias →
          </Link>
        </nav>
      )}
    </header>
  );
}

/**
 * Chamada para teste grátis no fim das páginas públicas secundárias.
 */
export function LandingCtaSection({ title, subtitle }: { title?: string; subtitle?: string }) {
  return (
    <section className="py-16 border-t border-border bg-gradient-to-b from-primary/5 to-background">
      <div className="max-w-3xl mx-auto px-4 text-center">
        <h2 className="text-2xl md:text-3xl font-bold text-foreground">
          {title || 'Pronto para começar?'}
        </h2>
        <p className="text-muted-foreground mt-2 mb-6">
          {subtitle ||
            'Cadastre-se grátis: checklists RDC 216/275/429 prontos, relatório em PDF assinado com QR Code e 14 dias com todas as abas liberadas — sem cartão de crédito.'}
        </p>
        <Link
          href="/register"
          className="inline-flex items-center gap-2 px-6 py-3 rounded-xl gradient-brand text-white font-medium shadow-lg shadow-primary/25 hover:opacity-95 transition-opacity"
        >
          Começar Teste Grátis <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </section>
  );
}
