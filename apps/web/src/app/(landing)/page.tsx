'use client';

import Link from 'next/link';
import { motion, useScroll, useTransform } from 'framer-motion';
import {
  Shield, ClipboardCheck, SearchCheck, FileText,
  Users, ChefHat, Sparkles, Zap, Globe,
  CreditCard, BarChart3, Bell, Smartphone,
  ArrowRight, CheckCircle2, Star, Menu, X,
} from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

const features = [
  {
    icon: ClipboardCheck,
    title: 'Checklists Inteligentes',
    description: 'Construtor visual de checklists com categorias, pesos, fotos e assinatura digital. Templates prontos para cada segmento.',
    color: 'text-emerald-500',
    bgColor: 'bg-emerald-500/10',
  },
  {
    icon: SearchCheck,
    title: 'Inspeções Sanitárias',
    description: 'Realize inspeções completas com registro de fotos, GPS, não conformidades e planos de ação automáticos.',
    color: 'text-blue-500',
    bgColor: 'bg-blue-500/10',
  },
  {
    icon: FileText,
    title: 'Relatórios Profissionais',
    description: 'Gere relatórios em PDF com logo, fotos, assinatura digital e QR Code de validação em um clique.',
    color: 'text-violet-500',
    bgColor: 'bg-violet-500/10',
  },
  {
    icon: ChefHat,
    title: 'Receitas & Rotulagem',
    description: 'Gerencie receitas com cálculo automático de custo e tabela nutricional. Rotulagem conforme ANVISA RDC 429.',
    color: 'text-amber-500',
    bgColor: 'bg-amber-500/10',
  },
  {
    icon: Bell,
    title: 'Alertas Inteligentes',
    description: 'Notificações automáticas de prazos, vencimentos e pendências. Alertas por email, push e WhatsApp.',
    color: 'text-red-500',
    bgColor: 'bg-red-500/10',
  },
  {
    icon: Smartphone,
    title: '100% Mobile',
    description: 'Realize inspeções offline com o app. Sincronização automática quando conectado. Assinatura digital na tela.',
    color: 'text-cyan-500',
    bgColor: 'bg-cyan-500/10',
  },
];

const plans = [
  {
    name: 'Starter',
    price: '97',
    description: 'Ideal para consultores iniciantes',
    features: [
      'Até 5 usuários',
      '100 clientes',
      '30 checklists',
      '50 inspeções/mês',
      '5GB de storage',
      'Relatórios PDF',
      'Assinatura digital',
      'Upload de fotos',
      'Suporte por email',
      'App mobile',
    ],
    highlighted: false,
    cta: 'Começar Grátis',
    priceId: 'starter',
  },
  {
    name: 'Profissional',
    price: '247',
    description: 'Para consultores e empresas',
    features: [
      'Até 20 usuários',
      '1.000 clientes',
      'Checklists ilimitados',
      '500 inspeções/mês',
      '25GB de storage',
      'Receitas e Rotulagem',
      'Financeiro e CRM',
      'Contratos digitais',
      'Treinamentos',
      'API de integração',
      'Suporte prioritário',
    ],
    highlighted: true,
    cta: 'Testar 7 dias grátis',
    priceId: 'professional',
  },
  {
    name: 'Enterprise',
    price: '597',
    description: 'Para grandes operações',
    features: [
      'Usuários ilimitados',
      'Clientes ilimitados',
      'Tudo ilimitado',
      '100GB de storage',
      'White label',
      'SSO / SAML',
      'Onboarding dedicado',
      'Suporte 24/7',
      'SLA 99.9%',
      'API avançada',
      'Treinamento da equipe',
    ],
    highlighted: false,
    cta: 'Falar com Vendas',
    priceId: 'enterprise',
  },
];

const testimonials = [
  {
    name: 'Dra. Ana Beatriz',
    role: 'Nutricionista e Consultora',
    content: 'O NutriGuard revolucionou minha consultoria. Economizo horas em cada inspeção e meus relatórios estão muito mais profissionais.',
    rating: 5,
  },
  {
    name: 'Carlos Mendes',
    role: 'Proprietário - Rede de Restaurantes',
    content: 'Gerenciamos 12 restaurantes com checklists padronizados. Acompanho tudo pelo dashboard. Simplesmente fantástico.',
    rating: 5,
  },
  {
    name: 'Dra. Juliana Costa',
    role: 'Engenheira de Alimentos',
    content: 'O módulo de rotulagem é perfeito. Gera rótulos ANVISA em minutos. O cálculo nutricional automático é incrível.',
    rating: 5,
  },
];

export default function LandingPage() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { scrollY } = useScroll();
  const heroOpacity = useTransform(scrollY, [0, 300], [1, 0]);
  const heroScale = useTransform(scrollY, [0, 300], [1, 0.95]);

  return (
    <div className="min-h-screen bg-background">
      {/* Navbar */}
      <nav className="fixed top-0 left-0 right-0 z-50 border-b border-border/50 bg-background/80 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <Link href="/" className="flex items-center gap-2">
              <div className="flex items-center justify-center w-9 h-9 rounded-lg gradient-brand shadow-md">
                <Shield className="w-5 h-5 text-white" />
              </div>
              <span className="text-xl font-bold text-foreground">NutriGuard</span>
            </Link>

            {/* Desktop nav */}
            <div className="hidden md:flex items-center gap-6">
              <Link href="#features" className="text-sm text-muted-foreground hover:text-foreground transition-colors">Funcionalidades</Link>
              <Link href="#plans" className="text-sm text-muted-foreground hover:text-foreground transition-colors">Planos</Link>
              <Link href="#testimonials" className="text-sm text-muted-foreground hover:text-foreground transition-colors">Depoimentos</Link>
              <Link href="/blog" className="text-sm text-muted-foreground hover:text-foreground transition-colors">Blog</Link>
              <Link href="/login">
                <Button variant="ghost" size="sm">Entrar</Button>
              </Link>
              <Link href="/register">
                <Button variant="gradient" size="sm">Teste Grátis</Button>
              </Link>
            </div>

            {/* Mobile menu */}
            <button
              className="md:hidden p-2"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            >
              {mobileMenuOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
            </button>
          </div>
        </div>
      </nav>

      {/* Hero */}
      <section className="relative pt-32 pb-20 overflow-hidden">
        <div className="absolute inset-0 gradient-hero opacity-5" />
        <div className="absolute top-1/4 right-1/4 w-96 h-96 bg-primary/10 rounded-full blur-3xl" />

        <motion.div
          style={{ opacity: heroOpacity, scale: heroScale }}
          className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center"
        >
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
          >
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-primary/20 bg-primary/5 text-primary text-sm font-medium mb-8">
              <Sparkles className="h-4 w-4" />
              Plataforma completa de segurança alimentar
            </div>
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.1 }}
            className="text-4xl sm:text-5xl lg:text-7xl font-extrabold text-foreground tracking-tight"
          >
            Segurança Alimentar{' '}
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-primary to-emerald-400">
              Simplificada
            </span>
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.2 }}
            className="mt-6 text-lg sm:text-xl text-muted-foreground max-w-2xl mx-auto"
          >
            Gerencie inspeções, checklists, documentos e conformidade sanitária em uma plataforma moderna. Feito para consultores de alimentos, nutricionistas e estabelecimentos.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.3 }}
            className="mt-10 flex items-center justify-center gap-4 flex-wrap"
          >
            <Link href="/register">
              <Button variant="gradient" size="xl">
                Começar Teste Grátis
                <ArrowRight className="ml-2 h-5 w-5" />
              </Button>
            </Link>
            <Link href="#features">
              <Button variant="outline" size="xl">
                Ver Funcionalidades
              </Button>
            </Link>
          </motion.div>

          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.6, delay: 0.5 }}
            className="mt-8 flex items-center justify-center gap-2 text-sm text-muted-foreground"
          >
            <CheckCircle2 className="h-4 w-4 text-success" />
            Teste grátis de 7 dias · Sem cartão de crédito · Cancele quando quiser
          </motion.div>
        </motion.div>
      </section>

      {/* Features */}
      <section id="features" className="py-24 bg-muted/30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl sm:text-4xl font-bold text-foreground">
              Tudo que você precisa em um só lugar
            </h2>
            <p className="mt-4 text-lg text-muted-foreground max-w-2xl mx-auto">
              Do cadastro de clientes à geração de relatórios profissionais. Uma plataforma completa para sua consultoria.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {features.map((feature, index) => (
              <motion.div
                key={feature.title}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: index * 0.1 }}
              >
                <div className="group relative p-6 rounded-2xl border border-border bg-card hover:shadow-lg hover:border-primary/20 transition-all duration-300">
                  <div className={cn('flex items-center justify-center w-12 h-12 rounded-xl mb-4', feature.bgColor)}>
                    <feature.icon className={cn('h-6 w-6', feature.color)} />
                  </div>
                  <h3 className="text-lg font-semibold text-foreground mb-2">{feature.title}</h3>
                  <p className="text-sm text-muted-foreground">{feature.description}</p>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Plans */}
      <section id="plans" className="py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl sm:text-4xl font-bold text-foreground">
              Planos para cada necessidade
            </h2>
            <p className="mt-4 text-lg text-muted-foreground">
              Do consultor individual à grande rede de restaurantes
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 max-w-5xl mx-auto">
            {plans.map((plan, index) => (
              <motion.div
                key={plan.name}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: index * 0.1 }}
                className={cn(
                  'relative rounded-2xl p-8',
                  plan.highlighted
                    ? 'border-2 border-primary bg-card shadow-xl shadow-primary/10 scale-105'
                    : 'border border-border bg-card',
                )}
              >
                {plan.highlighted && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-4 py-1 rounded-full bg-primary text-primary-foreground text-xs font-bold">
                    Mais Popular
                  </div>
                )}
                <h3 className="text-xl font-bold text-foreground">{plan.name}</h3>
                <p className="text-sm text-muted-foreground mt-1">{plan.description}</p>
                <div className="mt-6 mb-6">
                  <span className="text-4xl font-extrabold text-foreground">R$ {plan.price}</span>
                  <span className="text-muted-foreground">/mês</span>
                </div>
                <ul className="space-y-3 mb-8">
                  {plan.features.map((feature) => (
                    <li key={feature} className="flex items-start gap-2 text-sm">
                      <CheckCircle2 className="h-4 w-4 text-success flex-shrink-0 mt-0.5" />
                      <span className="text-muted-foreground">{feature}</span>
                    </li>
                  ))}
                </ul>
                <Link href="/register">
                  <Button
                    variant={plan.highlighted ? 'gradient' : 'outline'}
                    className="w-full"
                  >
                    {plan.cta}
                  </Button>
                </Link>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Testimonials */}
      <section id="testimonials" className="py-24 bg-muted/30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl sm:text-4xl font-bold text-foreground">
              Quem usa recomenda
            </h2>
            <p className="mt-4 text-lg text-muted-foreground">
              Profissionais que transformaram sua rotina com o NutriGuard
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 max-w-5xl mx-auto">
            {testimonials.map((testimonial, index) => (
              <motion.div
                key={testimonial.name}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: index * 0.1 }}
                className="rounded-2xl border border-border bg-card p-6"
              >
                <div className="flex items-center gap-1 mb-4">
                  {[...Array(testimonial.rating)].map((_, i) => (
                    <Star key={i} className="h-4 w-4 fill-amber-500 text-amber-500" />
                  ))}
                </div>
                <p className="text-foreground mb-4 italic">&ldquo;{testimonial.content}&rdquo;</p>
                <div>
                  <p className="text-sm font-semibold text-foreground">{testimonial.name}</p>
                  <p className="text-xs text-muted-foreground">{testimonial.role}</p>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-24">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="text-3xl sm:text-4xl font-bold text-foreground">
            Pronto para elevar sua consultoria?
          </h2>
          <p className="mt-4 text-lg text-muted-foreground">
            Junte-se a centenas de profissionais que já usam o NutriGuard diariamente.
          </p>
          <div className="mt-10">
            <Link href="/register">
              <Button variant="gradient" size="xl">
                Começar Teste Grátis
                <ArrowRight className="ml-2 h-5 w-5" />
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-border py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8">
            <div>
              <div className="flex items-center gap-2 mb-4">
                <div className="flex items-center justify-center w-8 h-8 rounded-lg gradient-brand">
                  <Shield className="w-4 h-4 text-white" />
                </div>
                <span className="text-lg font-bold text-foreground">NutriGuard</span>
              </div>
              <p className="text-sm text-muted-foreground">
                Segurança alimentar simplificada.
              </p>
            </div>
            <div>
              <h4 className="text-sm font-semibold text-foreground mb-3">Produto</h4>
              <div className="space-y-2">
                <Link href="#features" className="block text-sm text-muted-foreground hover:text-foreground">Funcionalidades</Link>
                <Link href="#plans" className="block text-sm text-muted-foreground hover:text-foreground">Planos</Link>
                <Link href="/blog" className="block text-sm text-muted-foreground hover:text-foreground">Blog</Link>
              </div>
            </div>
            <div>
              <h4 className="text-sm font-semibold text-foreground mb-3">Empresa</h4>
              <div className="space-y-2">
                <Link href="/contact" className="block text-sm text-muted-foreground hover:text-foreground">Contato</Link>
                <Link href="/terms" className="block text-sm text-muted-foreground hover:text-foreground">Termos de Uso</Link>
                <Link href="/privacy" className="block text-sm text-muted-foreground hover:text-foreground">Privacidade</Link>
              </div>
            </div>
            <div>
              <h4 className="text-sm font-semibold text-foreground mb-3">Contato</h4>
              <p className="text-sm text-muted-foreground">contato@nutriguard.com.br</p>
              <p className="text-sm text-muted-foreground mt-1">0800-123-4567</p>
            </div>
          </div>
          <div className="mt-8 pt-8 border-t border-border text-center">
            <p className="text-sm text-muted-foreground">
              &copy; {new Date().getFullYear()} NutriGuard. Todos os direitos reservados.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
