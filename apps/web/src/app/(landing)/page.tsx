'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion, useScroll, useTransform } from 'framer-motion';
import {
  Shield, ClipboardCheck, SearchCheck, FileText,
  Users, ChefHat, Sparkles, Zap, Globe,
  CreditCard, BarChart3, Bell, Smartphone,
  ArrowRight, CheckCircle2, Menu, X,
  User, FileCheck,
  PieChart, MessageCircle, Headphones, Lock,
  Building2, Store, UtensilsCrossed, Hammer,
  Truck, BadgeCheck,
  CalendarCheck, Download, QrCode, Wifi,
  HelpCircle, ChevronDown, ChevronUp, AlertTriangle,
} from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import Footer from '@/components/features/footer';
import { fireCtaClick } from '@/lib/ga';
import { cn, getInitials } from '@/lib/utils';
import { useFileViewUrl } from '@/hooks/use-file-view-url';
import { useAuth } from '@/stores/auth-store';

// ── Data ────────────────────────────────────────────────────────────────────

// Item 11: prova social sem números fabricados — benefícios concretos reais.
const stats = [
  { value: 'RDC 216', label: 'Checklist completo pronto na sua conta', icon: ClipboardCheck },
  { value: 'PDF', label: 'Relatório assinado com QR Code', icon: FileText },
  { value: '28', label: 'Modelos de planilhas prontos', icon: FileCheck },
  { value: '26', label: 'Leis e normas na biblioteca LEIS', icon: Shield },
];

const features = [
  {
    icon: ClipboardCheck,
    title: 'Checklists Inteligentes',
    description: 'Checklists completos da RDC 216, RDC 275 e RDC 429 já prontos na sua conta, com base legal em cada item. Crie os seus no construtor visual, com categorias e pesos.',
    benefits: ['Templates ANVISA prontos', 'Pontuação automática', 'Fotos e comentários por item'],
    color: 'text-emerald-500',
    bgColor: 'bg-emerald-500/10',
  },
  {
    icon: SearchCheck,
    title: 'Inspeções Sanitárias',
    description: 'Realize inspeções completas com registro de fotos geolocalizadas, não conformidades automáticas e planos de ação vinculados a cada item.',
    benefits: ['GPS e timestamp', 'NÃO conformidades automáticas', 'Plano de ação integrado'],
    color: 'text-blue-500',
    bgColor: 'bg-blue-500/10',
  },
  {
    icon: FileText,
    title: 'Relatórios Profissionais',
    description: 'PDFs com sua logo, capa personalizada, gráficos de evolução, assinatura digital com QR Code de validação. Pronto em 1 clique.',
    benefits: ['PDF com sua marca', 'QR Code de validação', 'Gráficos de desempenho'],
    color: 'text-violet-500',
    bgColor: 'bg-violet-500/10',
  },
  {
    icon: ChefHat,
    title: 'Receitas & Rotulagem',
    description: 'Cadastre receitas com rendimento e porções. Cálculo automático de custo por ingrediente. Tabela nutricional e rótulos conforme RDC 429/2020.',
    benefits: ['Cálculo nutricional automático', 'Rótulos RDC 429', 'Custo por receita'],
    color: 'text-amber-500',
    bgColor: 'bg-amber-500/10',
  },
  {
    icon: Building2,
    title: 'CRM e Clientes',
    description: 'Cadastro completo de clientes com segmento, CNPJ, contatos e histórico. Pipeline visual, lembretes de follow-up e aniversário.',
    benefits: ['Histórico do cliente', 'Contatos múltiplos', 'Lembretes automáticos'],
    color: 'text-rose-500',
    bgColor: 'bg-rose-500/10',
  },
  {
    icon: BarChart3,
    title: 'Dashboard & Analytics',
    description: 'Visão 360° da sua consultoria: inspeções do mês, score médio, faturamento, clientes ativos. Filtros por período e exportação CSV.',
    benefits: ['KPIs em tempo real', 'Exportação CSV/PDF', 'Filtros avançados'],
    color: 'text-indigo-500',
    bgColor: 'bg-indigo-500/10',
  },
  {
    icon: Bell,
    title: 'Alertas Inteligentes',
    description: 'Notificações de prazos de correção, vencimentos de documentos, retorno de inspeções e aniversários, por email e no painel.',
    benefits: ['Lembretes automáticos', 'Multicanal', 'Configurável por cliente'],
    color: 'text-red-500',
    bgColor: 'bg-red-500/10',
  },
  {
    icon: FileCheck,
    title: 'Documentos & Contratos',
    description: 'Contratos digitais com assinatura eletrônica. Modelos personalizáveis. Vencimentos e renovações automáticas. Armazenamento seguro.',
    benefits: ['Assinatura eletrônica', 'Modelos editáveis', 'Controle de vencimentos'],
    color: 'text-teal-500',
    bgColor: 'bg-teal-500/10',
  },
  {
    icon: Smartphone,
    title: 'App Mobile 100% Offline',
    description: 'Realize inspeções sem internet. Fotos, assinatura e checklists offline. Sincronização automática ao conectar. App PWA — funciona em qualquer dispositivo.',
    benefits: ['Funciona offline', 'Sincronização automática', 'Instalável (PWA)'],
    color: 'text-cyan-500',
    bgColor: 'bg-cyan-500/10',
  },
];

const segments = [
  { icon: UtensilsCrossed, name: 'Restaurantes', desc: 'RDC 216 e boas práticas para food service' },
  { icon: Store, name: 'Supermercados', desc: 'BPF para retail, setores de perecíveis e padaria' },
  { icon: Hammer, name: 'Indústrias', desc: 'Checklists RDC 216/275/429 prontos, POPs e registros' },
  { icon: Truck, name: 'Distribuidores', desc: 'Controle de temperatura, rastreabilidade e recall' },
  { icon: Users, name: 'Consultorias', desc: 'Múltiplos clientes, relatórios profissionais e dashboards' },
  { icon: Building2, name: 'Redes e Franquias', desc: 'Padronização de checklists entre unidades' },
];

interface LandingPlan {
  name: string;
  price: string;
  yearlyPrice: string | null;
  fromPrefix?: string;
  description: string;
  features: Array<{ text: string; included: boolean }>;
  highlighted: boolean;
  cta: string;
  slug: string;
}

const plans: LandingPlan[] = [
  {
    name: 'START',
    price: '59',
    yearlyPrice: '49,17',
    description: 'Ideal para consultores iniciantes darem os primeiros passos',
    features: [
      { text: '1 usuário da equipe', included: true },
      { text: '20 clientes cadastrados', included: true },
      { text: '20 checklists personalizados', included: true },
      { text: '20 inspeções mensais', included: true },
      { text: '5GB de armazenamento', included: true },
      { text: 'Fotos e geolocalização', included: true },
      { text: 'Relatórios em PDF com QR Code', included: true },
      { text: 'Planos de ação', included: true },
      { text: 'App mobile offline', included: true },
      { text: 'Suporte padrão (email e chat)', included: true },
      { text: 'CRM e Financeiro', included: false },
      { text: 'Rotulagem nutricional', included: false },
      { text: 'Assinatura digital', included: false },
    ],
    highlighted: false,
    cta: 'Começar Grátis',
    slug: 'start',
  },
  {
    name: 'PRO',
    price: '129',
    yearlyPrice: '107,50',
    description: 'Para consultores em crescimento que querem mais produtividade',
    features: [
      { text: '5 usuários da equipe', included: true },
      { text: '200 clientes cadastrados', included: true },
      { text: '100 checklists personalizados', included: true },
      { text: '100 inspeções mensais', included: true },
      { text: '10GB de armazenamento', included: true },
      { text: 'Tudo do START', included: true },
      { text: 'CRM e funil de vendas', included: true },
      { text: 'Financeiro', included: true },
      { text: 'Rotulagem nutricional', included: true },
      { text: 'Relatórios profissionais', included: true },
      { text: 'Assinatura digital', included: true },
      { text: 'Receitas e fichas técnicas', included: true },
      { text: 'Suporte prioritário', included: true },
      { text: 'Contratos digitais', included: false },
    ],
    highlighted: true,
    cta: 'Testar 14 Dias Grátis',
    slug: 'pro',
  },
  {
    name: 'BUSINESS',
    price: '249',
    yearlyPrice: '207,50',
    description: 'Para consultorias e empresas que gerenciam equipes',
    features: [
      { text: '20 usuários da equipe', included: true },
      { text: 'Clientes ilimitados', included: true },
      { text: 'Checklists ilimitados', included: true },
      { text: '500 inspeções mensais', included: true },
      { text: '25GB de armazenamento', included: true },
      { text: 'Tudo do PRO', included: true },
      { text: 'Contratos digitais', included: true },
      { text: 'Permissões avançadas', included: true },
      { text: 'Gestão de equipe', included: true },
      { text: 'Treinamentos e cursos', included: true },
    ],
    highlighted: false,
    cta: 'Testar 14 Dias Grátis',
    slug: 'business',
  },
  {
    name: 'ENTERPRISE',
    price: '499',
    yearlyPrice: null,
    fromPrefix: 'A partir de',
    description: 'Para grandes operações e redes que precisam de tudo sob medida',
    features: [
      { text: 'Tudo do BUSINESS', included: true },
      { text: 'Usuários ilimitados', included: true },
      { text: 'Inspeções ilimitadas', included: true },
      { text: 'Armazenamento e infra sob medida', included: true },
      { text: 'Gerente de conta dedicado', included: true },
      { text: 'Suporte dedicado', included: true },
      { text: 'Onboarding e treinamento', included: true },
    ],
    highlighted: false,
    cta: 'Falar com Vendas',
    slug: 'enterprise',
  },
];

// Item 12: depoimentos fictícios removidos — a seção só voltará com
// depoimentos reais (nome, cargo e autorização por escrito).

const faqs = [
  {
    q: 'Preciso de cartão de crédito para testar?',
    a: 'Não! O teste grátis de 14 dias não requer cartão de crédito. Você se cadastra, explora todos os recursos do plano PRO e só decide depois se quer continuar.',
  },
  {
    q: 'Como funciona o plano anual?',
    a: 'No plano anual você paga 10 meses e usa por 12: START R$ 590/ano, PRO R$ 1.290/ano e BUSINESS R$ 2.490/ano. A cobrança é feita uma única vez por ano. O plano ENTERPRISE tem valor sob medida.',
  },
  {
    q: 'Dá para usar no celular e tablet?',
    a: 'Sim! O NutriGuards é um PWA (Progressive Web App) — funciona em qualquer navegador moderno e pode ser instalado na tela inicial do seu celular ou tablet. Inspeções offline completas com fotos e assinatura.',
  },
  {
    q: 'Quais legislações os checklists cobrem?',
    a: 'Os checklists completos da RDC 216/2004, RDC 275/2002 e RDC 429/2020 já vêm prontos na sua conta, item por item com a base legal. Você também pode criar seus próprios checklists do zero ou adaptar os existentes.',
  },
  {
    q: 'Posso personalizar os relatórios com minha marca?',
    a: 'Os relatórios saem com o nome e os dados da sua empresa. White label completo (relatórios sem menção ao NutriGuards) está no nosso roadmap — fale com a equipe para priorizar para a sua operação.',
  },
  {
    q: 'Como funciona o suporte?',
    a: 'START: suporte padrão por email e chat. PRO e BUSINESS: suporte prioritário. ENTERPRISE: suporte dedicado com gerente de conta. Todos os planos têm central de ajuda e base de conhecimento.',
  },
  {
    q: 'Dá para cancelar a qualquer momento?',
    a: 'Sim, sem multa e sem letras miúdas. Cancele quando quiser, diretamente pelo painel. Seus dados ficam disponíveis para exportação por 30 dias após o cancelamento.',
  },
  {
    q: 'Meus dados ficam seguros?',
    a: 'Sim. Toda a comunicação usa conexão criptografada (HTTPS/TLS), os dados são armazenados em servidores gerenciados com backup diário, o tratamento segue a LGPD e oferecemos autenticação de dois fatores (2FA).',
  },
];

// ── Component ───────────────────────────────────────────────────────────────

export default function LandingPage() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(null);
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'yearly'>('monthly');
  const { scrollY } = useScroll();
  const heroOpacity = useTransform(scrollY, [0, 300], [1, 0]);
  const heroScale = useTransform(scrollY, [0, 300], [1, 0.95]);
  const { user, isAuthenticated } = useAuth();
  const avatarUrl = useFileViewUrl(user?.avatar);
  const router = useRouter();

  return (
    <div className="min-h-screen bg-background">
      {/* ════════════════════════════════════════════════════════════════════
          NAVBAR
          ════════════════════════════════════════════════════════════════════ */}
      <nav className="fixed top-0 left-0 right-0 z-50 border-b border-border/50 bg-background/80 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <Link href="/" className="flex items-center gap-2">
              <div className="flex items-center justify-center w-9 h-9 rounded-lg gradient-brand shadow-md">
                <Shield className="w-5 h-5 text-white" />
              </div>
              <span className="text-xl font-bold text-foreground">NutriGuards</span>
            </Link>

            {/* Desktop nav */}
            <div className="hidden md:flex items-center gap-6">
              <a href="#features" className="text-sm text-muted-foreground hover:text-foreground transition-colors">Funcionalidades</a>
              <a href="#segments" className="text-sm text-muted-foreground hover:text-foreground transition-colors">Segmentos</a>
              <a href="#diferenciais" className="text-sm text-muted-foreground hover:text-foreground transition-colors">Diferenciais</a>
              <a href="#plans" className="text-sm text-muted-foreground hover:text-foreground transition-colors">Planos</a>
              <a href="#faq" className="text-sm text-muted-foreground hover:text-foreground transition-colors">Dúvidas</a>
              {isAuthenticated && user ? (
                <button
                  onClick={() => router.push('/dashboard')}
                  className="flex items-center justify-center w-9 h-9 rounded-lg gradient-brand text-white text-xs font-bold shadow-md hover:shadow-lg transition-all duration-200 overflow-hidden"
                  title="Ir para Dashboard"
                >
                  {avatarUrl ? (
                    <img src={avatarUrl} alt={user.name} className="w-full h-full object-cover" />
                  ) : (
                    getInitials(user.name)
                  )}
                </button>
              ) : (
                <Link href="/login">
                  <Button variant="ghost" size="sm">Entrar</Button>
                </Link>
              )}
              <Link href="/register">
                <Button variant="gradient" size="sm">Teste Grátis</Button>
              </Link>
            </div>

            {/* Mobile menu toggle */}
            <button
              className="md:hidden p-2"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              aria-label="Menu"
            >
              {mobileMenuOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
            </button>
          </div>

          {/* Mobile menu */}
          {mobileMenuOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              className="md:hidden border-t border-border py-4 space-y-3"
            >
              <a href="#features" onClick={() => setMobileMenuOpen(false)} className="block text-sm text-muted-foreground hover:text-foreground py-2">Funcionalidades</a>
              <a href="#segments" onClick={() => setMobileMenuOpen(false)} className="block text-sm text-muted-foreground hover:text-foreground py-2">Segmentos</a>
              <a href="#diferenciais" onClick={() => setMobileMenuOpen(false)} className="block text-sm text-muted-foreground hover:text-foreground py-2">Diferenciais</a>
              <a href="#plans" onClick={() => setMobileMenuOpen(false)} className="block text-sm text-muted-foreground hover:text-foreground py-2">Planos</a>
              <a href="#faq" onClick={() => setMobileMenuOpen(false)} className="block text-sm text-muted-foreground hover:text-foreground py-2">Dúvidas</a>
              <div className="flex items-center gap-3 pt-2">
                {isAuthenticated ? (
                  <Button variant="gradient" size="sm" onClick={() => router.push('/dashboard')} className="w-full">
                    Dashboard
                  </Button>
                ) : (
                  <>
                    <Link href="/login" className="flex-1">
                      <Button variant="outline" size="sm" className="w-full">Entrar</Button>
                    </Link>
                    <Link href="/register" className="flex-1">
                      <Button variant="gradient" size="sm" className="w-full">Teste Grátis</Button>
                    </Link>
                  </>
                )}
              </div>
            </motion.div>
          )}
        </div>
      </nav>

      {/* ════════════════════════════════════════════════════════════════════
          HERO
          ════════════════════════════════════════════════════════════════════ */}
      <section className="relative pt-32 pb-24 overflow-hidden">
        <div className="absolute inset-0 gradient-hero opacity-5" />
        <div className="absolute top-1/3 right-1/4 w-[500px] h-[500px] bg-primary/10 rounded-full blur-3xl" />
        <div className="absolute bottom-1/4 left-1/4 w-[400px] h-[400px] bg-emerald-500/5 rounded-full blur-3xl" />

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
              Checklists RDC prontos · Relatório em PDF assinado
            </div>
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.1 }}
            className="text-4xl sm:text-5xl lg:text-7xl font-extrabold text-foreground tracking-tight leading-[1.1]"
          >
            Segurança Alimentar{' '}
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-primary to-emerald-400">
              sem Complicação
            </span>
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.2 }}
            className="mt-6 text-lg sm:text-xl text-muted-foreground max-w-3xl mx-auto leading-relaxed"
          >
            A plataforma completa para consultores e empresas de alimentos gerenciarem inspeções, checklists,
            relatórios e conformidade sanitária. <strong>Tudo em um só lugar, 100% na nuvem.</strong>
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.3 }}
            className="mt-10 flex items-center justify-center gap-4 flex-wrap"
          >
            <Link href="/register" onClick={() => fireCtaClick('teste_gratis_hero')}>
              <Button variant="gradient" size="xl" className="text-base px-8 py-6 rounded-xl shadow-xl shadow-primary/25">
                Começar Teste Grátis — 14 Dias
                <ArrowRight className="ml-2 h-5 w-5" />
              </Button>
            </Link>
          </motion.div>

          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.6, delay: 0.4 }}
            className="mt-6 flex items-center justify-center gap-2 text-sm text-muted-foreground"
          >
            <CheckCircle2 className="h-4 w-4 text-success" />
            Sem cartão de crédito · Acesso imediato · Cancele quando quiser
          </motion.div>

          {/* Stats bar */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.5 }}
            className="mt-16 grid grid-cols-2 md:grid-cols-4 gap-6 max-w-3xl mx-auto"
          >
            {stats.map((stat) => (
              <div key={stat.label} className="text-center">
                <stat.icon className="h-5 w-5 text-primary mx-auto mb-2 opacity-70" />
                <div className="text-2xl sm:text-3xl font-extrabold text-foreground">{stat.value}</div>
                <div className="text-xs text-muted-foreground mt-1">{stat.label}</div>
              </div>
            ))}
          </motion.div>
        </motion.div>
      </section>

      {/* ════════════════════════════════════════════════════════════════════
          TRUST / COMPLIANCE BAR
          ════════════════════════════════════════════════════════════════════ */}
      <section className="py-8 border-y border-border/50 bg-muted/20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center justify-center gap-x-10 gap-y-4 text-sm text-muted-foreground">
            <div className="flex items-center gap-2">
              <BadgeCheck className="h-5 w-5 text-success" />
              <span>Checklists ANVISA — RDC 216, 275, 429</span>
            </div>
            <div className="flex items-center gap-2">
              <Lock className="h-5 w-5 text-primary" />
              <span>Conexão criptografada (TLS) · Conforme a LGPD</span>
            </div>
            <div className="flex items-center gap-2">
              <Shield className="h-5 w-5 text-primary" />
              <span>Backup diário dos seus dados</span>
            </div>
            <div className="flex items-center gap-2">
              <Download className="h-5 w-5 text-primary" />
              <span>Exportação PDF, CSV, Excel</span>
            </div>
          </div>
        </div>
      </section>

      {/* ════════════════════════════════════════════════════════════════════
          FEATURES
          ════════════════════════════════════════════════════════════════════ */}
      <section id="features" className="py-24 bg-muted/30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
            >
              <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-border bg-card text-sm text-muted-foreground mb-4">
                <Zap className="h-4 w-4 text-amber-500" />
                Funcionalidades
              </div>
              <h2 className="text-3xl sm:text-4xl font-bold text-foreground">
                Tudo que você precisa. Nada que você não precisa.
              </h2>
              <p className="mt-4 text-lg text-muted-foreground max-w-2xl mx-auto">
                Do checklist à assinatura digital. Do CRM ao relatório em PDF. Uma plataforma,
                uma assinatura, todas as ferramentas.
              </p>
            </motion.div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {features.map((feature, index) => (
              <motion.div
                key={feature.title}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: index * 0.05 }}
              >
                <div className="group h-full p-6 rounded-2xl border border-border bg-card hover:shadow-lg hover:border-primary/20 hover:-translate-y-1 transition-all duration-300">
                  <div className={cn('flex items-center justify-center w-12 h-12 rounded-xl mb-4', feature.bgColor)}>
                    <feature.icon className={cn('h-6 w-6', feature.color)} />
                  </div>
                  <h3 className="text-lg font-semibold text-foreground mb-2 group-hover:text-primary transition-colors">
                    {feature.title}
                  </h3>
                  <p className="text-sm text-muted-foreground mb-4 leading-relaxed">
                    {feature.description}
                  </p>
                  <ul className="space-y-1.5">
                    {feature.benefits.map((b) => (
                      <li key={b} className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <CheckCircle2 className="h-3 w-3 text-success flex-shrink-0" />
                        {b}
                      </li>
                    ))}
                  </ul>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* ════════════════════════════════════════════════════════════════════
          HOW IT WORKS
          ════════════════════════════════════════════════════════════════════ */}
      <section className="py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl sm:text-4xl font-bold text-foreground">
              Comece em <span className="text-primary">3 passos</span>
            </h2>
            <p className="mt-4 text-lg text-muted-foreground">
              Simples, rápido e sem instalação. Do cadastro ao primeiro relatório em minutos.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 max-w-4xl mx-auto">
            {[
              { step: '01', icon: User, title: 'Crie sua conta', desc: 'Cadastro em 30 segundos. Escolha seu plano (comece grátis). Sem cartão de crédito.' },
              { step: '02', icon: ClipboardCheck, title: 'Configure seus checklists', desc: 'Use templates prontos ou crie os seus. Adicione clientes e comece as inspeções.' },
              { step: '03', icon: FileText, title: 'Gere relatórios profissionais', desc: 'Ao finalizar a inspeção, o relatório em PDF sai automaticamente com sua marca.' },
            ].map((item, i) => (
              <motion.div
                key={item.step}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.15 }}
                className="relative text-center"
              >
                <div className="text-6xl font-extrabold text-primary/10 mb-4">{item.step}</div>
                <div className="flex items-center justify-center w-16 h-16 rounded-2xl gradient-brand text-white mx-auto mb-4 shadow-lg">
                  <item.icon className="h-7 w-7" />
                </div>
                <h3 className="text-lg font-semibold text-foreground mb-2">{item.title}</h3>
                <p className="text-sm text-muted-foreground">{item.desc}</p>
                {/* Connector line */}
                {i < 2 && (
                  <div className="hidden md:block absolute top-10 left-[calc(50%+60px)] w-[calc(100%-120px)] h-0.5 bg-gradient-to-r from-primary/50 to-primary/10" />
                )}
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* ════════════════════════════════════════════════════════════════════
          SEGMENTS
          ════════════════════════════════════════════════════════════════════ */}
      <section id="segments" className="py-24 bg-muted/30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl sm:text-4xl font-bold text-foreground">
              Para todos os segmentos da cadeia de alimentos
            </h2>
            <p className="mt-4 text-lg text-muted-foreground max-w-2xl mx-auto">
              Seja qual for o seu nicho, o NutriGuards tem templates e checklists específicos para sua área de atuação.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 max-w-5xl mx-auto">
            {segments.map((seg, i) => (
              <motion.div
                key={seg.name}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.08 }}
                className="flex items-start gap-4 p-5 rounded-xl border border-border bg-card hover:border-primary/20 hover:shadow-md transition-all duration-300"
              >
                <div className="flex items-center justify-center w-10 h-10 rounded-lg bg-primary/10 text-primary flex-shrink-0">
                  <seg.icon className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-semibold text-foreground text-sm">{seg.name}</h3>
                  <p className="text-xs text-muted-foreground mt-0.5">{seg.desc}</p>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* ════════════════════════════════════════════════════════════════════
          DIFERENCIAIS (item 7: os 4 diferenciais com demonstração visual)
          ════════════════════════════════════════════════════════════════════ */}
      <section id="diferenciais" className="py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-border bg-card text-sm text-muted-foreground mb-4">
              <Sparkles className="h-4 w-4 text-primary" />
              Por que o NutriGuards é diferente
            </div>
            <h2 className="text-3xl sm:text-4xl font-bold text-foreground">
              4 diferenciais que nenhuma planilha entrega
            </h2>
            <p className="mt-4 text-lg text-muted-foreground max-w-2xl mx-auto">
              A partir de R$ 59/mês, com 14 dias grátis — sem cartão de crédito.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-5xl mx-auto">
            {/* 1. Relatório assinado com QR */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              className="rounded-2xl border border-border bg-card p-6 hover:shadow-lg transition-shadow"
            >
              <div className="flex items-center gap-3 mb-4">
                <div className="flex items-center justify-center w-11 h-11 rounded-xl gradient-brand text-white">
                  <QrCode className="h-5 w-5" />
                </div>
                <h3 className="text-lg font-bold text-foreground">Relatório assinado com QR de validação pública</h3>
              </div>
              <p className="text-sm text-muted-foreground mb-5">
                Assine desenhando na tela (nome + CPF/CRN + carimbo de data e hora). O PDF sai com um QR Code:
                qualquer pessoa escaneia com o celular e confirma a autenticidade na página pública, sem instalar nada.
              </p>
              <div className="rounded-xl border border-border bg-muted/40 p-4 flex items-center gap-4">
                <div className="w-24 h-24 rounded-lg bg-white border border-border p-2 flex-shrink-0">
                  {/* Demonstração visual do QR — não é escaneável, é ilustrativo */}
                  <div className="w-full h-full grid grid-cols-6 grid-rows-6 gap-[2px]">
                    {Array.from({ length: 36 }).map((_, i) => {
                      const dark = [0, 1, 2, 3, 4, 5, 6, 12, 18, 24, 30, 31, 32, 33, 34, 35, 11, 23, 14, 21].includes(i);
                      return <div key={i} className={dark ? 'bg-slate-800 rounded-[1px]' : 'bg-transparent'} />;
                    })}
                  </div>
                </div>
                <div className="text-xs text-muted-foreground space-y-1">
                  <p className="text-emerald-700 font-semibold flex items-center gap-1">
                    <BadgeCheck className="h-4 w-4" /> Documento válido
                  </p>
                  <p>Estabelecimento, data, inspetor</p>
                  <p>e código de verificação — em segundos.</p>
                </div>
              </div>
            </motion.div>

            {/* 2. Alerta de mudança de legislação */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: 0.1 }}
              className="rounded-2xl border border-border bg-card p-6 hover:shadow-lg transition-shadow"
            >
              <div className="flex items-center gap-3 mb-4">
                <div className="flex items-center justify-center w-11 h-11 rounded-xl bg-amber-500/10 text-amber-600">
                  <Bell className="h-5 w-5" />
                </div>
                <h3 className="text-lg font-bold text-foreground">Alerta de mudança de legislação com clientes afetados</h3>
              </div>
              <p className="text-sm text-muted-foreground mb-5">
                Quando uma norma muda ou é revogada, o NutriGuards avisa e mostra <strong>quais dos seus clientes
                são afetados</strong> — pelo segmento, pelo estado e pelos checklists que você usa. Em 2 cliques,
                vira uma tarefa de adequação com prazo na data de vigência.
              </p>
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs space-y-2">
                <p className="font-semibold text-amber-800 flex items-center gap-1.5">
                  <AlertTriangle className="h-3.5 w-3.5" /> Exemplo real: Portaria CVS 3/2026 (SP)
                </p>
                <p className="text-amber-800">Substitui a CVS 5/2013 a partir de <strong>01/02/2027</strong>.</p>
                <p className="text-amber-700">Clientes afetados: 3 · <span className="underline">Ver clientes</span> · <span className="underline">Criar tarefa de adequação</span></p>
              </div>
            </motion.div>

            {/* 3. Inspeção offline */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: 0.2 }}
              className="rounded-2xl border border-border bg-card p-6 hover:shadow-lg transition-shadow"
            >
              <div className="flex items-center gap-3 mb-4">
                <div className="flex items-center justify-center w-11 h-11 rounded-xl bg-blue-500/10 text-blue-600">
                  <Smartphone className="h-5 w-5" />
                </div>
                <h3 className="text-lg font-bold text-foreground">Inspeção offline no celular</h3>
              </div>
              <p className="text-sm text-muted-foreground mb-5">
                Instale o NutriGuards como app (PWA) e trabalhe dentro da cozinha ou da câmara fria, sem internet.
                Responda os itens, escreva observações e tire fotos — ao voltar o sinal, tudo sincroniza sozinho,
                sem perder nenhuma resposta.
              </p>
              <div className="rounded-xl border border-blue-200 bg-blue-50 p-4 text-xs space-y-2">
                <p className="font-semibold text-blue-800 flex items-center gap-1.5">
                  <Wifi className="h-3.5 w-3.5" /> Modo avião ativado
                </p>
                <p className="text-blue-800">&ldquo;Você está offline — as respostas estão salvas neste aparelho&rdquo;</p>
                <p className="text-blue-700">Ao reconectar: <strong>Tudo sincronizado ✓</strong></p>
              </div>
            </motion.div>

            {/* 4. Preço + teste */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: 0.3 }}
              className="rounded-2xl border border-border bg-card p-6 hover:shadow-lg transition-shadow"
            >
              <div className="flex items-center gap-3 mb-4">
                <div className="flex items-center justify-center w-11 h-11 rounded-xl bg-emerald-500/10 text-emerald-600">
                  <CreditCard className="h-5 w-5" />
                </div>
                <h3 className="text-lg font-bold text-foreground">Tudo isso a partir de R$ 59/mês</h3>
              </div>
              <p className="text-sm text-muted-foreground mb-5">
                Checklists RDC 216/275/429 prontos, 28 modelos de planilhas, biblioteca de legislação, rotulagem,
                CRM e muito mais — com <strong>14 dias grátis, sem cartão</strong>, e todas as abas liberadas
                desde o primeiro dia.
              </p>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs space-y-2">
                <p className="font-semibold text-emerald-800">14 dias grátis · sem cartão de crédito</p>
                <p className="text-emerald-700">START R$ 59 · PRO R$ 129 · BUSINESS R$ 249 · ENTERPRISE a partir de R$ 499</p>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* ════════════════════════════════════════════════════════════════════
          COMPARE (item 7: comparativo honesto, sem citar concorrentes)
          ════════════════════════════════════════════════════════════════════ */}
      <section id="compare" className="py-24 bg-muted/30">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 className="text-3xl sm:text-4xl font-bold text-foreground">Compare com o que você usa hoje</h2>
            <p className="mt-4 text-lg text-muted-foreground max-w-2xl mx-auto">
              Comparação honesta entre as ferramentas comuns do dia a dia e o NutriGuards.
            </p>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-border bg-card">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border">
                  <th className="text-left p-4 font-semibold text-foreground w-1/4">Recurso</th>
                  <th className="text-left p-4 font-medium text-muted-foreground">Planilha / papel</th>
                  <th className="text-left p-4 font-medium text-muted-foreground">Sistema genérico de checklist</th>
                  <th className="text-left p-4 font-semibold text-primary bg-primary/5">NutriGuards</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border text-muted-foreground">
                {[
                  ['Checklists RDC 216/275/429 prontos', 'Você monta à mão', 'Modelos genéricos', 'Prontos na sua conta, com base legal por item'],
                  ['Relatório assinado com QR', '—', 'PDF simples', 'Assinatura digital + QR de validação pública'],
                  ['Alerta de mudança de legislação', '—', '—', 'Avisa você e mostra os clientes afetados'],
                  ['Inspeção offline', '—', 'Às vezes', 'App (PWA) com sincronização automática'],
                  ['Plano de ação automático', 'Você escreve tudo', 'Preenchimento manual', 'Sugerido por não conformidade, aceite em 1 clique'],
                  ['Portal do cliente', '—', '—', 'Seu cliente acompanha relatórios, score e tarefas'],
                  ['Preço de entrada', 'Grátis (mas é você quem faz tudo)', 'R$ 29,90–149/mês', 'R$ 59/mês · 14 dias grátis sem cartão'],
                ].map(([label, papel, generico, nutri]) => (
                  <tr key={label}>
                    <td className="p-4 font-medium text-foreground">{label}</td>
                    <td className="p-4">{papel}</td>
                    <td className="p-4">{generico}</td>
                    <td className="p-4 text-primary font-medium bg-primary/5">
                      <span className="flex items-start gap-1.5">
                        <CheckCircle2 className="h-4 w-4 mt-0.5 flex-shrink-0" /> {nutri}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-muted-foreground text-center mt-4">
            Comparação conceitual entre categorias de ferramentas — sem citar concorrentes pelo nome e sem dados de terceiros.
          </p>
        </div>
      </section>

      {/* ════════════════════════════════════════════════════════════════════
          PLANS
          ════════════════════════════════════════════════════════════════════ */}
      <section id="plans" className="py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-8">
            <h2 className="text-3xl sm:text-4xl font-bold text-foreground">
              Planos que crescem com você
            </h2>
            <p className="mt-4 text-lg text-muted-foreground">
              Do consultor individual à rede com dezenas de unidades
            </p>
          </div>

          {/* Billing toggle */}
          <div className="flex items-center justify-center gap-3 mb-12">
            <span className={cn('text-sm', billingCycle === 'monthly' ? 'text-foreground font-medium' : 'text-muted-foreground')}>
              Mensal
            </span>
            <button
              onClick={() => setBillingCycle(b => b === 'monthly' ? 'yearly' : 'monthly')}
              className={cn(
                'relative w-12 h-6 rounded-full transition-colors duration-300',
                billingCycle === 'yearly' ? 'bg-primary' : 'bg-border',
              )}
            >
              <div className={cn(
                'absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform duration-300',
                billingCycle === 'yearly' ? 'translate-x-6' : 'translate-x-0.5',
              )} />
            </button>
            <span className={cn('text-sm', billingCycle === 'yearly' ? 'text-foreground font-medium' : 'text-muted-foreground')}>
              Anual <span className="text-xs text-success font-semibold ml-1">Pague 10 meses e use por 12</span>
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-8 max-w-7xl mx-auto">
            {plans.map((plan, index) => (
              <motion.div
                key={plan.name}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: index * 0.1 }}
                className={cn(
                  'relative rounded-2xl p-8 flex flex-col',
                  plan.highlighted
                    ? 'border-2 border-primary bg-card shadow-xl shadow-primary/10 scale-[1.03]'
                    : 'border border-border bg-card',
                )}
              >
                {plan.highlighted && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-4 py-1 rounded-full bg-primary text-primary-foreground text-xs font-bold shadow-lg whitespace-nowrap">
                    MAIS POPULAR
                  </div>
                )}
                <h3 className="text-xl font-bold text-foreground">{plan.name}</h3>
                <p className="text-sm text-muted-foreground mt-1">{plan.description}</p>
                <div className="mt-6 mb-2">
                  {plan.fromPrefix && (
                    <p className="text-xs text-muted-foreground mb-0.5">{plan.fromPrefix}</p>
                  )}
                  {billingCycle === 'yearly' && plan.yearlyPrice ? (
                    <>
                      <span className="text-4xl font-extrabold text-foreground">
                        R$ {Math.round((parseFloat(plan.yearlyPrice.replace(',', '.')) || 0) * 12)}
                      </span>
                      <span className="text-muted-foreground text-sm">/ano</span>
                      <p className="text-xs text-muted-foreground mt-1">
                        equivalente a R$ {plan.yearlyPrice}/mês
                      </p>
                    </>
                  ) : (
                    <>
                      <span className="text-4xl font-extrabold text-foreground">R$ {plan.price}</span>
                      <span className="text-muted-foreground text-sm">/mês</span>
                      {plan.yearlyPrice && billingCycle === 'monthly' && (
                        <p className="text-xs text-muted-foreground mt-1">
                          ou R$ {plan.yearlyPrice}/mês no plano anual
                        </p>
                      )}
                    </>
                  )}
                </div>
                {billingCycle === 'yearly' && plan.yearlyPrice && (
                  <div className="p-2.5 rounded-lg bg-primary/5 border border-primary/20 mb-4">
                    <p className="text-xs text-success font-semibold">
                      Pague 10 meses e use por 12 — economize R$ {Math.round((parseFloat(plan.price) - parseFloat(plan.yearlyPrice.replace(',', '.'))) * 12)} por ano
                    </p>
                  </div>
                )}
                <ul className="space-y-2.5 mb-8 flex-1">
                  {plan.features.map((f) => (
                    <li key={f.text} className="flex items-start gap-2 text-sm">
                      {f.included ? (
                        <CheckCircle2 className="h-4 w-4 text-success flex-shrink-0 mt-0.5" />
                      ) : (
                        <div className="h-4 w-4 rounded-full border border-border flex-shrink-0 mt-0.5" />
                      )}
                      <span className={f.included ? 'text-muted-foreground' : 'text-muted-foreground/40 line-through'}>
                        {f.text}
                      </span>
                    </li>
                  ))}
                </ul>
                {/* Item 14: "Falar com Vendas" (ENTERPRISE) leva para o contato,
                    não para o cadastro */}
                <Link href={plan.slug === 'enterprise' ? '/contact' : '/register'} className="block">
                  <Button
                    variant={plan.highlighted ? 'gradient' : 'outline'}
                    className="w-full"
                    size="lg"
                  >
                    {plan.cta}
                  </Button>
                </Link>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Item 12: seção de depoimentos REMOVIDA — só publicaremos depoimentos
          reais, com nome, cargo e autorização por escrito. */}
      {/* ════════════════════════════════════════════════════════════════════
          FAQ
          ════════════════════════════════════════════════════════════════════ */}
      <section id="faq" className="py-24">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl sm:text-4xl font-bold text-foreground">
              Perguntas Frequentes
            </h2>
            <p className="mt-4 text-lg text-muted-foreground">
              Tire suas dúvidas antes de começar
            </p>
          </div>

          <div className="space-y-3">
            {faqs.map((faq, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 10 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.05 }}
                className="rounded-xl border border-border bg-card overflow-hidden"
              >
                <button
                  onClick={() => setOpenFaq(openFaq === i ? null : i)}
                  className="w-full flex items-center justify-between p-5 text-left hover:bg-muted/30 transition-colors"
                >
                  <span className="font-medium text-foreground text-sm pr-4">{faq.q}</span>
                  {openFaq === i ? (
                    <ChevronUp className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                  )}
                </button>
                {openFaq === i && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    className="px-5 pb-5"
                  >
                    <p className="text-sm text-muted-foreground leading-relaxed">{faq.a}</p>
                  </motion.div>
                )}
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* ════════════════════════════════════════════════════════════════════
          CTA FINAL
          ════════════════════════════════════════════════════════════════════ */}
      <section className="py-24 bg-muted/30">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="relative p-10 sm:p-16 rounded-3xl border-2 border-primary/20 bg-card overflow-hidden"
          >
            <div className="absolute inset-0 bg-gradient-to-br from-primary/5 to-transparent" />
            <div className="relative">
              <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl gradient-brand text-white mb-6 shadow-xl">
                <RocketIcon />
              </div>
              <h2 className="text-3xl sm:text-4xl font-bold text-foreground">
                Pronto para revolucionar sua consultoria?
              </h2>
              <p className="mt-4 text-lg text-muted-foreground max-w-xl mx-auto">
                Cadastre-se e em poucos minutos aplique o checklist RDC 216 pronto
                e baixe seu primeiro relatório em PDF assinado, com QR Code de validação.
              </p>
              <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-4">
                <Link href="/register">
                  <Button variant="gradient" size="xl" className="text-base px-8 py-6 rounded-xl shadow-xl shadow-primary/25">
                    Começar Teste Grátis Agora
                    <ArrowRight className="ml-2 h-5 w-5" />
                  </Button>
                </Link>
                <Link href="#plans">
                  <Button variant="outline" size="xl">
                    Comparar Planos
                  </Button>
                </Link>
              </div>
              <p className="mt-6 text-sm text-muted-foreground">
                🔒 Dados protegidos · LGPD · <Link href="/terms" className="underline hover:text-foreground">Termos</Link> · <Link href="/privacy" className="underline hover:text-foreground">Privacidade</Link>
              </p>
            </div>
          </motion.div>
        </div>
      </section>

      {/* ════════════════════════════════════════════════════════════════════
          FOOTER
          ════════════════════════════════════════════════════════════════════ */}
      <Footer />
    </div>
  );
}

// Mini rocket icon inline component
function RocketIcon() {
  return (
    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z" />
      <path d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z" />
      <path d="M9 12H4l.5-2.5L6 9l3 3Z" />
      <path d="M15 12h5l-.5 2.5L18 15l-3-3Z" />
    </svg>
  );
}
