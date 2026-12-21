import Link from 'next/link';
import { Metadata } from 'next';
import { ArrowRight, CalendarDays, Clock, User } from 'lucide-react';
import { LandingHeader, LandingCtaSection } from '@/components/features/landing-header';
import Footer from '@/components/features/footer';

export const metadata: Metadata = { title: 'Blog — NutriGuards', description: 'Artigos sobre segurança alimentar, ANVISA, HACCP e boas práticas para consultores.' };

const posts = [
  {
    slug: 'rdc-216-boas-praticas',
    title: 'RDC 216/2004: Guia Completo de Boas Práticas para Serviços de Alimentação',
    excerpt: 'Entenda todos os requisitos da RDC 216, a principal norma da ANVISA para restaurantes, padarias, lanchonetes e outros serviços de alimentação.',
    author: 'Equipe NutriGuards',
    date: '2026-07-20',
    readTime: '8 min',
    category: 'ANVISA',
  },
  {
    slug: 'checklist-inspecao-sanitaria',
    title: 'Como Montar um Checklist de Inspeção Sanitária Eficiente',
    excerpt: 'Aprenda a criar checklists personalizados que realmente funcionam para inspeções sanitárias. Modelos prontos e dicas práticas.',
    author: 'Dr. Carlos Mendes',
    date: '2026-07-15',
    readTime: '6 min',
    category: 'Inspeção',
  },
  {
    slug: 'haccp-para-consultores',
    title: 'HACCP para Consultores: Da Teoria à Prática',
    excerpt: 'Guia prático para implementar o sistema HACCP em estabelecimentos de alimentos. PCC, limites críticos e documentação.',
    author: 'Ana Oliveira',
    date: '2026-07-10',
    readTime: '10 min',
    category: 'HACCP',
  },
  {
    slug: 'rotulagem-nutricional-2026',
    title: 'Rotulagem Nutricional 2026: O Que Mudou e Como se Adaptar',
    excerpt: 'As novas regras de rotulagem nutricional já estão em vigor. Saiba o que mudou e como adequar as embalagens dos seus clientes.',
    author: 'Nutri. Juliana Costa',
    date: '2026-07-05',
    readTime: '5 min',
    category: 'Rotulagem',
  },
  {
    slug: 'tendencias-food-safety',
    title: 'Tendências em Food Safety para 2026',
    excerpt: 'Digitalização, IA, blockchain e outras tendências que estão transformando a segurança alimentar no Brasil e no mundo.',
    author: 'Equipe NutriGuards',
    date: '2026-06-28',
    readTime: '7 min',
    category: 'Tendências',
  },
  {
    slug: 'pop-procedimentos-operacionais',
    title: 'POPs: Como Elaborar Procedimentos Operacionais Padronizados',
    excerpt: 'Os Procedimentos Operacionais Padronizados são obrigatórios. Aprenda a criar POPs claros e conformes com a legislação.',
    author: 'Dr. Carlos Mendes',
    date: '2026-06-20',
    readTime: '6 min',
    category: 'Documentação',
  },
];

export default function BlogPage() {
  return (
    <div className="min-h-screen bg-background">
      <LandingHeader />
      {/* Header */}
      <section className="py-16 md:py-24 border-b border-border">
        <div className="max-w-6xl mx-auto px-4 text-center">
          <span className="text-sm font-medium text-primary bg-primary/10 px-3 py-1 rounded-full">Blog</span>
          <h1 className="text-4xl md:text-5xl font-extrabold text-foreground mt-4">Segurança Alimentar em Foco</h1>
          <p className="text-lg text-muted-foreground mt-4 max-w-2xl mx-auto">
            Artigos, guias e tendências sobre ANVISA, HACCP, rotulagem e boas práticas para profissionais da área de alimentos.
          </p>
        </div>
      </section>

      {/* Posts Grid */}
      <section className="py-16">
        <div className="max-w-6xl mx-auto px-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {posts.map((post) => (
              <Link key={post.slug} href={`/blog/${post.slug}`} className="group block rounded-2xl border border-border bg-card hover:shadow-lg transition-all p-6">
                <span className="text-xs font-medium text-primary bg-primary/10 px-2 py-0.5 rounded-full">{post.category}</span>
                <h2 className="text-lg font-bold text-foreground mt-3 group-hover:text-primary transition-colors">{post.title}</h2>
                <p className="text-sm text-muted-foreground mt-2 line-clamp-3">{post.excerpt}</p>
                <div className="flex items-center gap-3 mt-4 pt-4 border-t border-border text-xs text-muted-foreground">
                  <span className="flex items-center gap-1"><User className="h-3 w-3" />{post.author}</span>
                  <span className="flex items-center gap-1"><CalendarDays className="h-3 w-3" />{new Date(post.date).toLocaleDateString('pt-BR')}</span>
                  <span className="flex items-center gap-1"><Clock className="h-3 w-3" />{post.readTime}</span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Item 17: chamada para teste grátis */}
      <LandingCtaSection />
      <Footer />
    </div>
  );
}
