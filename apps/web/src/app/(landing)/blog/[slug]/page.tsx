import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Metadata } from 'next';
import { LandingHeader, LandingCtaSection } from '@/components/features/landing-header';
import Footer from '@/components/features/footer';
import { ArrowLeft, CalendarDays, Clock, User, Tag } from 'lucide-react';

const articles: Record<string, any> = {
  'rdc-216-boas-praticas': {
    title: 'RDC 216/2004: Guia Completo de Boas Práticas para Serviços de Alimentação',
    author: 'Equipe NutriGuards', date: '2026-07-20', readTime: '8 min', category: 'ANVISA',
    body: `A RDC 216/2004 é a principal norma da ANVISA que estabelece o Regulamento Técnico de Boas Práticas para Serviços de Alimentação. Ela se aplica a todos os estabelecimentos que manipulam, preparam, fracionam, armazenam, distribuem, transportam, expõem à venda e entregam alimentos preparados ao consumo.

## Principais Requisitos

### 1. Edificações e Instalações
O estabelecimento deve ter piso, paredes e teto com revestimento liso, impermeável e lavável. As instalações devem ser projetadas de forma a facilitar a limpeza e evitar a contaminação cruzada.

### 2. Higienização
Devem existir Procedimentos Operacionais Padronizados (POPs) de higienização documentados, incluindo a frequência, os produtos utilizados e as concentrações recomendadas para cada área e equipamento.

### 3. Controle de Pragas
É obrigatório manter um programa de controle integrado de pragas, com registros das aplicações realizadas por empresa especializada ou profissional capacitado.

### 4. Manipuladores
Todos os manipuladores de alimentos devem:
- Usar uniformes limpos e adequados
- Manter cabelos protegidos por toucas ou redes
- Não usar adornos durante a manipulação
- Realizar exames médicos admissionais e periódicos
- Participar de treinamentos em boas práticas

### 5. Matérias-Primas
O recebimento de matérias-primas deve seguir critérios rigorosos de temperatura, integridade das embalagens e prazos de validade.

## Conclusão
A RDC 216 é a base para qualquer programa de segurança alimentar no Brasil. Consultores e estabelecimentos que dominam essa norma estão um passo à frente na conformidade sanitária.`,
  },
  'checklist-inspecao-sanitaria': {
    title: 'Como Montar um Checklist de Inspeção Sanitária Eficiente', author: 'Dr. Carlos Mendes', date: '2026-07-15', readTime: '6 min', category: 'Inspeção',
    body: `Um checklist de inspeção sanitária bem elaborado é a ferramenta mais importante do consultor de alimentos. Ele garante que nenhum item seja esquecido durante a vistoria e facilita a elaboração de relatórios.

## Estrutura do Checklist

### 1. Divida por Áreas Temáticas
Organize seu checklist em seções lógicas: estrutura física, higienização, manipuladores, controle de temperatura, documentação, etc.

### 2. Use Perguntas Objetivas
Prefira perguntas do tipo SIM/NÃO para facilitar a resposta durante a inspeção. Exemplo: "Piso em material liso, impermeável e de fácil higienização?"

### 3. Atribua Pesos
Nem todos os itens têm a mesma criticidade. Atribua pesos maiores para itens relacionados diretamente à segurança do alimento (controle de temperatura, contaminação cruzada) e pesos menores para itens administrativos.

### 4. Inclua Referências Legais
Vincule cada item do checklist à respectiva norma (RDC 216, RDC 275, Portarias estaduais/municipais). Isso fortalece o relatório e justifica as não conformidades.

## Dica Prática
Com o NutriGuards, você cria checklists personalizados em minutos, com arrastar-e-soltar de seções e perguntas. A plataforma já inclui modelos baseados na RDC 216 e outras normas.`,
  },
  'haccp-para-consultores': {
    title: 'HACCP para Consultores: Da Teoria à Prática', author: 'Ana Oliveira', date: '2026-07-10', readTime: '10 min', category: 'HACCP',
    body: `O sistema HACCP (Hazard Analysis and Critical Control Points) é reconhecido internacionalmente como a ferramenta mais eficaz para garantir a segurança dos alimentos.

## Os 7 Princípios do HACCP

1. **Análise de Perigos** — Identificar perigos biológicos, químicos e físicos em cada etapa do processo
2. **Determinação dos PCCs** — Pontos Críticos de Controle onde o perigo pode ser prevenido, eliminado ou reduzido
3. **Estabelecimento de Limites Críticos** — Valores máximos e mínimos para cada PCC
4. **Monitoramento** — Procedimentos para verificar se os PCCs estão sob controle
5. **Ações Corretivas** — O que fazer quando um limite crítico é excedido
6. **Verificação** — Auditorias e testes para confirmar que o sistema funciona
7. **Registros** — Documentação completa de todo o sistema

## Implementação Prática
Para o consultor, o desafio é traduzir esses princípios para a realidade de cada cliente. Uma padaria tem PCCs diferentes de um restaurante japonês. O NutriGuards oferece templates customizáveis que se adaptam a cada tipo de estabelecimento.`,
  },
  'rotulagem-nutricional-2026': {
    title: 'Rotulagem Nutricional 2026: O Que Mudou e Como se Adaptar', author: 'Nutri. Juliana Costa', date: '2026-07-05', readTime: '5 min', category: 'Rotulagem',
    body: `As novas regras de rotulagem nutricional da ANVISA (RDC 429/2020 e IN 75/2020) trouxeram mudanças significativas para a indústria de alimentos.

## Principais Mudanças

- **Rotulagem Frontal**: Alerta em forma de lupa para produtos com alto teor de açúcar adicionado, gordura saturada e sódio
- **Tabela Nutricional**: Novo formato padronizado com declaração obrigatória de açúcares totais e adicionados
- **Porções**: Atualização das porções de referência para refletir o consumo real da população

## Como o NutriGuards Ajuda
Nossa ferramenta de rotulagem calcula automaticamente os valores nutricionais e gera a tabela no formato exigido pela ANVISA, incluindo o alerta de rotulagem frontal quando aplicável.`,
  },
  'tendencias-food-safety': {
    title: 'Tendências em Food Safety para 2026', author: 'Equipe NutriGuards', date: '2026-06-28', readTime: '7 min', category: 'Tendências',
    body: `O mercado de segurança alimentar está em rápida transformação. Conheça as principais tendências para 2026.

## Digitalização de Inspeções
Papel e prancheta estão com os dias contados. Inspeções 100% digitais com fotos, assinatura eletrônica e relatórios automáticos são o novo padrão.

## Inteligência Artificial
IA está sendo usada para prever riscos sanitários com base em dados históricos, ajudando consultores a priorizar os estabelecimentos mais críticos.

## Blockchain na Cadeia de Suprimentos
Rastreabilidade completa dos alimentos, do campo à mesa, com registros imutáveis em blockchain.

## Conclusão
O consultor que abraçar a tecnologia terá vantagem competitiva significativa. O NutriGuards está na vanguarda dessa transformação.`,
  },
  'pop-procedimentos-operacionais': {
    title: 'POPs: Como Elaborar Procedimentos Operacionais Padronizados', author: 'Dr. Carlos Mendes', date: '2026-06-20', readTime: '6 min', category: 'Documentação',
    body: `Os Procedimentos Operacionais Padronizados (POPs) são documentos obrigatórios para estabelecimentos que manipulam alimentos.

## POPs Obrigatórios (RDC 275/2002)

1. Higienização de instalações, equipamentos e utensílios
2. Controle de potabilidade da água
3. Higiene e saúde dos manipuladores
4. Manejo de resíduos
5. Manutenção preventiva e calibração de equipamentos
6. Controle integrado de vetores e pragas urbanas
7. Seleção de matérias-primas, ingredientes e embalagens
8. Programa de recolhimento de alimentos

## Estrutura de um POP
Cada POP deve conter: objetivo, campo de aplicação, definições, responsabilidades, procedimento detalhado, monitoramento, ações corretivas, registros e anexos.

O NutriGuards oferece templates de POPs personalizáveis que atendem a todos os requisitos da RDC 275.`,
  },
};

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const post = articles[slug];
  if (!post) return { title: 'Post não encontrado' };
  return { title: `${post.title} — Blog NutriGuards`, description: post.excerpt || post.title };
}

export default async function BlogPostPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const post = articles[slug];
  if (!post) notFound();

  return (
    <div className="min-h-screen bg-background">
      <LandingHeader />
      <article className="max-w-3xl mx-auto px-4 py-16">
        <Link href="/blog" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground mb-8">
          <ArrowLeft className="h-4 w-4" /> Voltar ao Blog
        </Link>

        <span className="text-xs font-medium text-primary bg-primary/10 px-2 py-0.5 rounded-full">{post.category}</span>
        <h1 className="text-3xl md:text-4xl font-extrabold text-foreground mt-4">{post.title}</h1>

        <div className="flex items-center gap-4 mt-4 text-sm text-muted-foreground">
          <span className="flex items-center gap-1"><User className="h-4 w-4" />{post.author}</span>
          <span className="flex items-center gap-1"><CalendarDays className="h-4 w-4" />{new Date(post.date).toLocaleDateString('pt-BR')}</span>
          <span className="flex items-center gap-1"><Clock className="h-4 w-4" />{post.readTime}</span>
        </div>

        <div className="mt-8 prose prose-gray dark:prose-invert max-w-none text-foreground/90 leading-relaxed space-y-4 text-base">
          {post.body.split('\n').map((p: string, i: number) => {
            if (p.startsWith('## ')) return <h2 key={i} className="text-xl font-bold text-foreground mt-8 mb-4">{p.replace('## ', '')}</h2>;
            if (p.startsWith('### ')) return <h3 key={i} className="text-lg font-semibold text-foreground mt-6 mb-2">{p.replace('### ', '')}</h3>;
            if (p.startsWith('1. ') || p.startsWith('2. ') || p.startsWith('3. ') || p.startsWith('4. ') || p.startsWith('5. ') || p.startsWith('6. ') || p.startsWith('7. ') || p.startsWith('8. ')) {
              return <div key={i} className="flex gap-2 text-foreground/85"><span className="font-bold text-primary">{p.match(/^\d+/)?.[0]}.</span><span>{p.replace(/^\d+\.\s*/, '')}</span></div>;
            }
            if (p.startsWith('- ')) return <div key={i} className="flex gap-2 pl-4 text-foreground/80"><span className="text-primary">•</span> {p.replace('- ', '')}</div>;
            if (p.trim() === '') return <div key={i} className="h-2" />;
            return <p key={i} className="text-foreground/85">{p}</p>;
          })}
        </div>

        <div className="mt-12 pt-8 border-t border-border">
          <Link href="/blog" className="text-sm font-medium text-primary hover:underline">← Voltar para todos os artigos</Link>
        </div>
      </article>
    
      <LandingCtaSection />
      <Footer />
</div>
  );
}
