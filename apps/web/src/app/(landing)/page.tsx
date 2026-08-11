'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion, useScroll, useTransform } from 'framer-motion';
import {
  Shield, ClipboardCheck, SearchCheck, FileText,
  Users, ChefHat, Sparkles, Zap, Globe,
  CreditCard, BarChart3, Bell, Smartphone,
  ArrowRight, CheckCircle2, Star, Menu, X,
  User, TrendingUp, Clock, Award, FileCheck,
  PieChart, MessageCircle, Headphones, Lock,
  Building2, Store, UtensilsCrossed, Hammer,
  Truck, Heart, BadgeCheck, Quote, Target,
  CalendarCheck, Download, QrCode, Wifi,
  HelpCircle, ChevronDown, ChevronUp,
} from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { cn, getInitials, getFileViewUrl } from '@/lib/utils';
import { useAuth } from '@/stores/auth-store';

// ── Data ────────────────────────────────────────────────────────────────────

const stats = [
  { value: '500+', label: 'Consultores ativos', icon: Users },
  { value: '15.000+', label: 'Inspeções realizadas', icon: SearchCheck },
  { value: '98%', label: 'Satisfação dos clientes', icon: Heart },
  { value: '85%', label: 'Economia de tempo', icon: Clock },
];

const features = [
  {
    icon: ClipboardCheck,
    title: 'Checklists Inteligentes',
    description: 'Construtor visual drag-and-drop com 20+ templates prontos (RDC 216, RDC 275, ISO 22000). Categorias, pesos, referências normativas e modo offline.',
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
    description: 'Notificações de prazos de correção, vencimentos de documentos, retorno de inspeções e aniversários. Email, push e WhatsApp.',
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
  { icon: Hammer, name: 'Indústrias', desc: 'APPCC, ISO 22000, RDC 275 e POPs obrigatórios' },
  { icon: Truck, name: 'Distribuidores', desc: 'Controle de temperatura, rastreabilidade e recall' },
  { icon: Users, name: 'Consultorias', desc: 'Múltiplos clientes, relatórios white label e dashboards' },
  { icon: Building2, name: 'Redes e Franquias', desc: 'Padronização de checklists entre unidades' },
];

const plans = [
  {
    name: 'Starter',
    price: '97',
    yearlyPrice: '77',
    description: 'Ideal para consultores iniciantes',
    features: [
      { text: 'Até 5 usuários da equipe', included: true },
      { text: '100 clientes cadastrados', included: true },
      { text: '30 checklists personalizados', included: true },
      { text: '50 inspeções mensais', included: true },
      { text: '5GB de armazenamento', included: true },
      { text: 'Relatórios em PDF', included: true },
      { text: 'Assinatura digital', included: true },
      { text: 'Upload de fotos', included: true },
      { text: 'App mobile offline', included: true },
      { text: 'Suporte por email', included: true },
      { text: 'Receitas e Rotulagem', included: false },
      { text: 'Financeiro e CRM', included: false },
      { text: 'API de integração', included: false },
      { text: 'White label', included: false },
    ],
    highlighted: false,
    cta: 'Começar Grátis',
    slug: 'starter',
  },
  {
    name: 'Profissional',
    price: '247',
    yearlyPrice: '197',
    description: 'Para consultores e empresas de médio porte',
    features: [
      { text: 'Até 20 usuários da equipe', included: true },
      { text: '1.000 clientes cadastrados', included: true },
      { text: 'Checklists ilimitados', included: true },
      { text: '500 inspeções mensais', included: true },
      { text: '25GB de armazenamento', included: true },
      { text: 'Relatórios em PDF avançados', included: true },
      { text: 'Assinatura digital com QR Code', included: true },
      { text: 'Fotos com geolocalização', included: true },
      { text: 'App mobile offline', included: true },
      { text: 'Suporte prioritário (chat)', included: true },
      { text: 'Receitas e Rotulagem', included: true },
      { text: 'Financeiro e CRM', included: true },
      { text: 'Contratos digitais', included: true },
      { text: 'API de integração', included: true },
    ],
    highlighted: true,
    cta: 'Testar 7 Dias Grátis',
    slug: 'professional',
  },
  {
    name: 'Enterprise',
    price: '597',
    yearlyPrice: '477',
    description: 'Para grandes operações e redes',
    features: [
      { text: 'Usuários ilimitados', included: true },
      { text: 'Clientes ilimitados', included: true },
      { text: 'Tudo ilimitado', included: true },
      { text: '100GB de armazenamento', included: true },
      { text: 'Relatórios white label', included: true },
      { text: 'Assinatura digital avançada', included: true },
      { text: 'Fotos e vídeos HD', included: true },
      { text: 'App mobile customizado', included: true },
      { text: 'Suporte 24/7 dedicado', included: true },
      { text: 'Onboarding e treinamento', included: true },
      { text: 'SSO / SAML / LDAP', included: true },
      { text: 'API avançada + webhooks', included: true },
      { text: 'SLA 99.9% garantido', included: true },
      { text: 'Gerente de conta dedicado', included: true },
    ],
    highlighted: false,
    cta: 'Falar com Vendas',
    slug: 'enterprise',
  },
];

const testimonials = [
  {
    name: 'Dra. Ana Beatriz Silva',
    role: 'Nutricionista — Consultora de Segurança Alimentar',
    avatar: 'AB',
    content: 'Antes do NutriGuard eu levava 4 horas para gerar um relatório no Word. Hoje em 20 minutos está pronto, com fotos, assinatura digital e QR Code. Meus clientes adoram o visual profissional. Minha carteira dobrou em 6 meses.',
    rating: 5,
    result: 'Carteira dobrou em 6 meses',
  },
  {
    name: 'Carlos Mendes Oliveira',
    role: 'Proprietário — Rede Sabor Natural (12 unidades)',
    avatar: 'CM',
    content: 'Gerencio 12 restaurantes e antes era um caos: cada unidade usava um modelo de checklist diferente. Com o NutriGuard padronizei tudo. O dashboard me mostra em tempo real quais unidades estão em conformidade e quais precisam de atenção. Economizei R$ 4.500/mês em consultoria externa.',
    rating: 5,
    result: 'Economia de R$ 4.500/mês',
  },
  {
    name: 'Dra. Juliana Costa',
    role: 'Engenheira de Alimentos — Especialista em Rotulagem',
    avatar: 'JC',
    content: 'O módulo de rotulagem é um divisor de águas. Gerar uma tabela nutricional que antes levava 2h no Excel agora sai em 5 minutos. A base de dados TACO/IBGE integrada é perfeita. Já rotulei mais de 200 produtos esse ano usando o NutriGuard.',
    rating: 5,
    result: '200+ produtos rotulados no ano',
  },
  {
    name: 'Marcos Antônio Ribeiro',
    role: 'Diretor Técnico — FriGel Indústria de Alimentos',
    avatar: 'MR',
    content: 'A auditoria da ANVISA sempre foi nosso maior medo. Com o NutriGuard paramos de ter medo. Os checklists RDC 275, controle de POPs e histórico de inspeções deixaram tudo documentado. Passamos na última auditoria com 96% de conformidade, nosso melhor resultado em 8 anos.',
    rating: 5,
    result: '96% de conformidade na ANVISA',
  },
  {
    name: 'Patrícia Albuquerque',
    role: 'Consultora — Especialista em Food Service',
    avatar: 'PA',
    content: 'O que mais me impressiona é o app offline. Faço inspeção em cozinhas industriais sem sinal de internet, tiro fotos, registro tudo. Quando volto pro escritório conecta no Wi-Fi e sincroniza sozinho. Meus relatórios já saem prontos. Isso mudou minha produtividade completamente.',
    rating: 5,
    result: 'Produtividade triplicada',
  },
  {
    name: 'Dr. Roberto Nogueira',
    role: 'Médico Veterinário — Fiscal Sanitário',
    avatar: 'RN',
    content: 'Uso o NutriGuard há 1 ano e o que mais me dá segurança é o respaldo normativo. Cada item do checklist tem a referência da legislação. Quando aponto uma não conformidade, o cliente vê exatamente qual lei está sendo violada. Isso acaba com qualquer discussão. Profissionalismo total.',
    rating: 5,
    result: '1 ano de uso ininterrupto',
  },
];

const faqs = [
  {
    q: 'Preciso de cartão de crédito para testar?',
    a: 'Não! O teste grátis de 7 dias não requer cartão de crédito. Você se cadastra, explora todas as funcionalidades do plano Profissional e só decide depois se quer continuar.',
  },
  {
    q: 'Dá para usar no celular e tablet?',
    a: 'Sim! O NutriGuard é um PWA (Progressive Web App) — funciona em qualquer navegador moderno e pode ser instalado na tela inicial do seu celular ou tablet. Inspeções offline completas com fotos e assinatura.',
  },
  {
    q: 'Quais legislações os checklists cobrem?',
    a: 'Templates prontos para RDC 216/2004, RDC 275/2002, RDC 429/2020 (rotulagem), ISO 22000:2018, BPF, APPCC/HACCP, entre outros. Você também pode criar seus próprios checklists do zero ou adaptar os existentes.',
  },
  {
    q: 'Posso personalizar os relatórios com minha marca?',
    a: 'Sim! Em todos os planos você pode incluir seu logo nos relatórios. No plano Enterprise é white label completo: relatórios sem menção ao NutriGuard, domínio próprio e cores da sua marca.',
  },
  {
    q: 'Como funciona o suporte?',
    a: 'Starter: suporte por email com resposta em até 24h. Profissional: chat prioritário em horário comercial. Enterprise: suporte 24/7 por chat e telefone com gerente dedicado. Todos os planos têm central de ajuda e base de conhecimento.',
  },
  {
    q: 'Dá para cancelar a qualquer momento?',
    a: 'Sim, sem multa e sem letras miúdas. Cancele quando quiser, diretamente pelo painel. Seus dados ficam disponíveis para exportação por 30 dias após o cancelamento.',
  },
  {
    q: 'Meus dados ficam seguros?',
    a: 'Sim. Usamos criptografia AES-256 em trânsito e em repouso, servidores em data centers Tier III no Brasil (LGPD compliant), backup automático diário e autenticação de dois fatores (2FA) disponível.',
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
              <span className="text-xl font-bold text-foreground">NutriGuard</span>
            </Link>

            {/* Desktop nav */}
            <div className="hidden md:flex items-center gap-6">
              <a href="#features" className="text-sm text-muted-foreground hover:text-foreground transition-colors">Funcionalidades</a>
              <a href="#segments" className="text-sm text-muted-foreground hover:text-foreground transition-colors">Segmentos</a>
              <a href="#plans" className="text-sm text-muted-foreground hover:text-foreground transition-colors">Planos</a>
              <a href="#testimonials" className="text-sm text-muted-foreground hover:text-foreground transition-colors">Depoimentos</a>
              <a href="#faq" className="text-sm text-muted-foreground hover:text-foreground transition-colors">Dúvidas</a>
              {isAuthenticated && user ? (
                <button
                  onClick={() => router.push('/dashboard')}
                  className="flex items-center justify-center w-9 h-9 rounded-lg gradient-brand text-white text-xs font-bold shadow-md hover:shadow-lg transition-all duration-200 overflow-hidden"
                  title="Ir para Dashboard"
                >
                  {user.avatar ? (
                    <img src={getFileViewUrl(user.avatar)!} alt={user.name} className="w-full h-full object-cover" />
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
              <a href="#plans" onClick={() => setMobileMenuOpen(false)} className="block text-sm text-muted-foreground hover:text-foreground py-2">Planos</a>
              <a href="#testimonials" onClick={() => setMobileMenuOpen(false)} className="block text-sm text-muted-foreground hover:text-foreground py-2">Depoimentos</a>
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
              A plataforma #1 em segurança de alimentos no Brasil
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
            <Link href="/register">
              <Button variant="gradient" size="xl" className="text-base px-8 py-6 rounded-xl shadow-xl shadow-primary/25">
                Começar Teste Grátis — 7 Dias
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
              <span>Criptografia AES-256 · LGPD compliant</span>
            </div>
            <div className="flex items-center gap-2">
              <Shield className="h-5 w-5 text-primary" />
              <span>Servidores Tier III no Brasil</span>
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
              Seja qual for o seu nicho, o NutriGuard tem templates e checklists específicos para sua área de atuação.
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
              Anual <span className="text-xs text-success font-semibold ml-1">-20%</span>
            </span>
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
                  'relative rounded-2xl p-8 flex flex-col',
                  plan.highlighted
                    ? 'border-2 border-primary bg-card shadow-xl shadow-primary/10 scale-[1.03]'
                    : 'border border-border bg-card',
                )}
              >
                {plan.highlighted && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-4 py-1 rounded-full bg-primary text-primary-foreground text-xs font-bold shadow-lg">
                    ⭐ Mais Popular
                  </div>
                )}
                <h3 className="text-xl font-bold text-foreground">{plan.name}</h3>
                <p className="text-sm text-muted-foreground mt-1">{plan.description}</p>
                <div className="mt-6 mb-2">
                  <span className="text-4xl font-extrabold text-foreground">
                    R$ {billingCycle === 'yearly' ? plan.yearlyPrice : plan.price}
                  </span>
                  <span className="text-muted-foreground text-sm">/mês</span>
                </div>
                {billingCycle === 'yearly' && (
                  <p className="text-xs text-success font-medium mb-4">
                    Economize R$ {((parseInt(plan.price) - parseInt(plan.yearlyPrice)) * 12).toFixed(0)} por ano
                  </p>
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
                <Link href="/register" className="block">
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

      {/* ════════════════════════════════════════════════════════════════════
          TESTIMONIALS
          ════════════════════════════════════════════════════════════════════ */}
      <section id="testimonials" className="py-24 bg-muted/30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
            >
              <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-border bg-card text-sm text-muted-foreground mb-4">
                <Quote className="h-4 w-4 text-primary" />
                Depoimentos
              </div>
              <h2 className="text-3xl sm:text-4xl font-bold text-foreground">
                Resultados reais de profissionais reais
              </h2>
              <p className="mt-4 text-lg text-muted-foreground max-w-2xl mx-auto">
                Centenas de consultores e empresas já transformaram sua rotina com o NutriGuard.
                Veja o que eles dizem.
              </p>
            </motion.div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 max-w-6xl mx-auto">
            {testimonials.map((t, index) => (
              <motion.div
                key={t.name}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: index * 0.08 }}
                className="rounded-2xl border border-border bg-card p-6 flex flex-col"
              >
                <div className="flex items-center gap-3 mb-4">
                  <div className="flex items-center justify-center w-10 h-10 rounded-full gradient-brand text-white text-sm font-bold flex-shrink-0">
                    {t.avatar}
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-foreground">{t.name}</p>
                    <p className="text-xs text-muted-foreground">{t.role}</p>
                  </div>
                </div>
                <div className="flex items-center gap-1 mb-3">
                  {[...Array(t.rating)].map((_, i) => (
                    <Star key={i} className="h-3.5 w-3.5 fill-amber-500 text-amber-500" />
                  ))}
                </div>
                <p className="text-sm text-foreground/90 mb-4 leading-relaxed flex-1">
                  &ldquo;{t.content}&rdquo;
                </p>
                <div className="pt-3 border-t border-border">
                  <div className="flex items-center gap-1.5 text-xs">
                    <Target className="h-3.5 w-3.5 text-success" />
                    <span className="text-success font-medium">{t.result}</span>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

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
                Junte-se a <strong>500+ profissionais</strong> que já economizam horas de trabalho
                e entregam relatórios impecáveis com o NutriGuard.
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
      <footer className="border-t border-border py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 md:grid-cols-5 gap-8">
            <div className="col-span-2 md:col-span-1">
              <div className="flex items-center gap-2 mb-4">
                <div className="flex items-center justify-center w-8 h-8 rounded-lg gradient-brand">
                  <Shield className="w-4 h-4 text-white" />
                </div>
                <span className="text-lg font-bold text-foreground">NutriGuard</span>
              </div>
              <p className="text-sm text-muted-foreground">
                Segurança alimentar simplificada para profissionais e empresas.
              </p>
            </div>
            <div>
              <h4 className="text-sm font-semibold text-foreground mb-3">Produto</h4>
              <div className="space-y-2">
                <a href="#features" className="block text-sm text-muted-foreground hover:text-foreground">Funcionalidades</a>
                <a href="#plans" className="block text-sm text-muted-foreground hover:text-foreground">Planos</a>
                <a href="#segments" className="block text-sm text-muted-foreground hover:text-foreground">Segmentos</a>
                <a href="#faq" className="block text-sm text-muted-foreground hover:text-foreground">FAQ</a>
              </div>
            </div>
            <div>
              <h4 className="text-sm font-semibold text-foreground mb-3">Recursos</h4>
              <div className="space-y-2">
                <Link href="/legislacao" className="block text-sm text-muted-foreground hover:text-foreground">Legislação</Link>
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
              <p className="text-xs text-muted-foreground mt-3">Seg a Sex: 9h às 18h</p>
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
