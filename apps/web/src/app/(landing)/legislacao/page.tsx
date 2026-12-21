import Link from 'next/link';
import { Metadata } from 'next';
import { Shield, Scale, BookOpen, FileText, AlertTriangle, CheckCircle2, ExternalLink, ArrowRight } from 'lucide-react';
import { LandingHeader } from '@/components/features/landing-header';
import Footer from '@/components/features/footer';

export const metadata: Metadata = {
  title: 'Legislação — NutriGuards',
  description: 'Base completa da legislação brasileira de segurança alimentar: ANVISA, RDC, HACCP, BPF e mais.',
};

const leis = [
  {
    id: 'rdc-216',
    titulo: 'RDC 216/2004',
    descricao: 'Regulamento Técnico de Boas Práticas para Serviços de Alimentação',
    orgao: 'ANVISA',
    aplicacao: 'Restaurantes, padarias, lanchonetes, buffets, cozinhas industriais e demais serviços de alimentação',
    pontos: [
      'Edificações e instalações adequadas',
      'Higienização de instalações, equipamentos e utensílios',
      'Controle integrado de vetores e pragas urbanas',
      'Qualidade da água para consumo humano',
      'Saúde e higiene dos manipuladores de alimentos',
      'Controle de matérias-primas e ingredientes',
      'Armazenamento e transporte de alimentos',
      'Exposição e comercialização de alimentos preparados',
      'Documentação e registros obrigatórios',
    ],
    link: 'https://bvsms.saude.gov.br/bvs/saudelegis/anvisa/2004/res0216_15_09_2004.html',
  },
  {
    id: 'rdc-275',
    titulo: 'RDC 275/2002',
    descricao: 'Procedimentos Operacionais Padronizados (POPs) para estabelecimentos produtores/industrializadores de alimentos',
    orgao: 'ANVISA',
    aplicacao: 'Indústrias de alimentos, fábricas, processadores e estabelecimentos que produzem alimentos em escala',
    pontos: [
      'POP de higienização de instalações, equipamentos e utensílios',
      'POP de controle de potabilidade da água',
      'POP de higiene e saúde dos manipuladores',
      'POP de manejo de resíduos',
      'POP de manutenção preventiva e calibração de equipamentos',
      'POP de controle integrado de pragas',
      'POP de seleção de matérias-primas',
      'Programa de recolhimento de alimentos (recall)',
    ],
    link: 'https://bvsms.saude.gov.br/bvs/saudelegis/anvisa/2002/anexos/anexo_res0275_21_10_2002_rep.pdf',
  },
  {
    id: 'rdc-429',
    titulo: 'RDC 429/2020 e IN 75/2020',
    descricao: 'Novas regras de rotulagem nutricional de alimentos embalados',
    orgao: 'ANVISA',
    aplicacao: 'Indústrias de alimentos, importadores e distribuidores de produtos alimentícios embalados',
    pontos: [
      'Rotulagem nutricional frontal com alerta de lupa',
      'Novo formato padronizado da tabela nutricional',
      'Declaração obrigatória de açúcares totais e adicionados',
      'Atualização das porções de referência',
      'Regras para alegações nutricionais',
      'Prazos de adequação escalonados por porte de empresa',
    ],
    link: 'https://www.in.gov.br/en/web/dou/-/resolucao-de-diretoria-colegiada-rdc-n-429-de-8-de-outubro-de-2020-282070599',
  },
  {
    id: 'lei-1283',
    titulo: 'Lei 1.283/1950 e Decreto 9.013/2017 (RIISPOA)',
    descricao: 'Inspeção industrial e sanitária de produtos de origem animal',
    orgao: 'MAPA',
    aplicacao: 'Frigoríficos, laticínios, entrepostos de pescado, mel e ovos — produtos de origem animal',
    pontos: [
      'Registro de estabelecimentos no SIF (Selo de Inspeção Federal)',
      'Classificação e padronização de produtos',
      'Inspeção ante e post mortem',
      'Controle de temperatura e cadeia de frio',
      'Rotulagem de produtos de origem animal',
      'Programas de autocontrole (PAC) — equivalentes ao HACCP',
    ],
    link: 'https://www.planalto.gov.br/ccivil_03/decreto/1950-1969/d30691.htm',
  },
  {
    id: 'abnt-nbr-15635',
    titulo: 'ABNT NBR 15635:2020',
    descricao: 'Boas práticas para serviços de alimentação — requisitos de segurança',
    orgao: 'ABNT',
    aplicacao: 'Todos os serviços de alimentação que desejam certificação de qualidade',
    pontos: [
      'Sistema de gestão da segurança de alimentos',
      'Controle de fornecedores e matérias-primas',
      'Rastreabilidade dos ingredientes',
      'Programa de capacitação continuada',
      'Análise de perigos e medidas de controle',
      'Gestão de resíduos e sustentabilidade',
    ],
    link: 'https://www.abntcatalogo.com.br/',
  },
  {
    id: 'codex-alimentarius',
    titulo: 'Codex Alimentarius',
    descricao: 'Normas internacionais de segurança alimentar — referência global',
    orgao: 'FAO/OMS',
    aplicacao: 'Referência internacional para comércio de alimentos e padrões de segurança',
    pontos: [
      'Princípios gerais de higiene dos alimentos (CXC 1-1969)',
      'Sistema HACCP e diretrizes para sua aplicação',
      'Rotulagem de alimentos pré-embalados',
      'Limites máximos de contaminantes e resíduos',
      'Aditivos alimentares aprovados',
      'Métodos de análise e amostragem',
    ],
    link: 'https://www.fao.org/fao-who-codexalimentarius/en/',
  },
];

export default function LegislacaoPage() {
  return (
    <div className="min-h-screen bg-background">
      <LandingHeader />
      {/* Hero */}
      <section className="py-16 md:py-24 border-b border-border bg-gradient-to-b from-primary/5 to-background">
        <div className="max-w-6xl mx-auto px-4 text-center">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-primary/10 mb-6">
            <Scale className="h-7 w-7 text-primary" />
          </div>
          <h1 className="text-4xl md:text-5xl font-extrabold text-foreground">
            Legislação de Segurança Alimentar
          </h1>
          <p className="text-lg text-muted-foreground mt-4 max-w-2xl mx-auto">
            Base completa da legislação brasileira para consultores, nutricionistas e estabelecimentos. ANVISA, MAPA, ABNT e normas internacionais.
          </p>
        </div>
      </section>

      {/* Leis Grid */}
      <section className="py-16">
        <div className="max-w-6xl mx-auto px-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {leis.map((lei) => (
              <div key={lei.id} className="rounded-2xl border border-border bg-card p-6 hover:shadow-lg transition-all">
                <div className="flex items-start justify-between mb-4">
                  <div>
                    <span className="text-xs font-medium text-primary bg-primary/10 px-2 py-0.5 rounded-full">{lei.orgao}</span>
                    <h2 className="text-xl font-bold text-foreground mt-2">{lei.titulo}</h2>
                  </div>
                  <Shield className="h-8 w-8 text-primary/20 flex-shrink-0" />
                </div>

                <p className="text-sm text-muted-foreground mb-3">{lei.descricao}</p>

                <div className="flex items-center gap-2 text-xs text-muted-foreground mb-4">
                  <BookOpen className="h-3.5 w-3.5" />
                  <span><strong>Aplicação:</strong> {lei.aplicacao}</span>
                </div>

                <div className="space-y-1.5 mb-4">
                  {lei.pontos.map((p, i) => (
                    <div key={i} className="flex items-start gap-2 text-sm text-foreground/80">
                      <CheckCircle2 className="h-4 w-4 text-success flex-shrink-0 mt-0.5" />
                      <span>{p}</span>
                    </div>
                  ))}
                </div>

                <a href={lei.link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
                  <ExternalLink className="h-4 w-4" /> Texto oficial na íntegra
                </a>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-16 border-t border-border">
        <div className="max-w-3xl mx-auto px-4 text-center">
          <h2 className="text-2xl font-bold text-foreground">Automatize a conformidade legal</h2>
          <p className="text-muted-foreground mt-2 mb-6">
            O NutriGuards já inclui checklists baseados nas principais normas. Concentre-se nas auditorias, não na papelada.
          </p>
          <Link href="/register" className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-primary text-primary-foreground font-medium hover:opacity-90 transition-opacity">
            Começar Agora <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>
      <Footer />
    </div>
  );
}
