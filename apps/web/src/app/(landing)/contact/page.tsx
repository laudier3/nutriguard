import Link from 'next/link';
import { Metadata } from 'next';
import { Mail, Phone, Clock, Headphones, MessageCircle, ArrowRight, Shield } from 'lucide-react';
import Footer from '@/components/features/footer';

export const metadata: Metadata = {
  title: 'Contato — NutriGuards',
  description: 'Fale com a equipe NutriGuards: suporte, vendas e dúvidas sobre a plataforma de segurança alimentar.',
};

const channels = [
  {
    icon: Mail,
    title: 'Email',
    value: 'contato@nutriguards.com.br',
    href: 'mailto:contato@nutriguards.com.br',
    detail: 'Resposta em até 24h úteis',
  },
  {
    icon: Phone,
    title: 'Telefone',
    value: '0800-123-4567',
    href: 'tel:08001234567',
    detail: 'Ligação gratuita em todo o Brasil',
  },
  {
    icon: Clock,
    title: 'Horário de Atendimento',
    value: 'Segunda a Sexta — 9h às 18h',
    detail: 'Exceto feriados nacionais',
  },
];

const supportPlans = [
  {
    plan: 'START',
    icon: Mail,
    text: 'Suporte padrão por email e chat, com resposta em até 24h úteis.',
  },
  {
    plan: 'PRO e BUSINESS',
    icon: MessageCircle,
    text: 'Suporte prioritário em horário comercial, dentro do painel.',
  },
  {
    plan: 'ENTERPRISE',
    icon: Headphones,
    text: 'Suporte dedicado por chat e telefone, com gerente de conta exclusivo.',
  },
];

export default function ContactPage() {
  return (
    <div className="min-h-screen bg-background">
      {/* Hero */}
      <section className="py-16 md:py-24 border-b border-border bg-gradient-to-b from-primary/5 to-background">
        <div className="max-w-6xl mx-auto px-4 text-center">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-primary/10 mb-6">
            <Mail className="h-7 w-7 text-primary" />
          </div>
          <h1 className="text-4xl md:text-5xl font-extrabold text-foreground">
            Fale com a gente
          </h1>
          <p className="text-lg text-muted-foreground mt-4 max-w-2xl mx-auto">
            Dúvidas sobre planos, suporte técnico ou parcerias? Estamos prontos para ajudar.
            Escolha o canal que preferir.
          </p>
        </div>
      </section>

      {/* Canais de contato */}
      <section className="py-16">
        <div className="max-w-6xl mx-auto px-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {channels.map((c) => (
              <div key={c.title} className="rounded-2xl border border-border bg-card p-6 text-center hover:shadow-lg transition-all">
                <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-primary/10 text-primary mb-4">
                  <c.icon className="h-6 w-6" />
                </div>
                <h2 className="font-semibold text-foreground">{c.title}</h2>
                <a
                  href={c.href}
                  className="block text-sm text-primary hover:underline mt-2"
                >
                  {c.value}
                </a>
                <p className="text-xs text-muted-foreground mt-2">{c.detail}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Suporte por plano */}
      <section className="py-16 bg-muted/30 border-y border-border">
        <div className="max-w-4xl mx-auto px-4">
          <div className="text-center mb-10">
            <h2 className="text-2xl md:text-3xl font-bold text-foreground">Como funciona o suporte</h2>
            <p className="text-muted-foreground mt-3">
              Cada plano tem um nível de atendimento. Veja o que está incluído:
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {supportPlans.map((s) => (
              <div key={s.plan} className="rounded-2xl border border-border bg-card p-6 hover:shadow-md transition-all">
                <div className="flex items-center gap-3 mb-3">
                  <div className="flex items-center justify-center w-9 h-9 rounded-lg bg-primary/10 text-primary">
                    <s.icon className="h-4.5 w-4.5" />
                  </div>
                  <span className="font-semibold text-foreground text-sm">Plano {s.plan}</span>
                </div>
                <p className="text-sm text-muted-foreground leading-relaxed">{s.text}</p>
              </div>
            ))}
          </div>

          <p className="text-center text-sm text-muted-foreground mt-8">
            Cliente ativo? Acesse o painel e use o chat de suporte no menu lateral — resposta mais rápida.
          </p>
        </div>
      </section>

      {/* CTA */}
      <section className="py-16">
        <div className="max-w-3xl mx-auto px-4 text-center">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl gradient-brand mb-6">
            <Shield className="h-7 w-7 text-white" />
          </div>
          <h2 className="text-2xl font-bold text-foreground">Ainda não é cliente?</h2>
          <p className="text-muted-foreground mt-2 mb-6">
            Teste o NutriGuards grátis por 7 dias — sem cartão de crédito. Cancele quando quiser.
          </p>
          <Link href="/register" className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-primary text-primary-foreground font-medium hover:opacity-90 transition-opacity">
            Começar Teste Grátis <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>

      <Footer />
    </div>
  );
}
