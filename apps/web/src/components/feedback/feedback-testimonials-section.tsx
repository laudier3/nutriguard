'use client';

import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Star, Target, ThumbsUp, ChevronDown, ChevronUp } from 'lucide-react';
import { cn } from '@/lib/utils';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { FEEDBACK_CATEGORY_LABELS } from '@/lib/feedback-labels';

interface FallbackTestimonial {
  name: string;
  role: string;
  avatar: string;
  content: string;
  rating: number;
  result: string;
}

/** "Maria da Silva" -> "MS" */
function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  const first = parts[0]?.[0] ?? '';
  const last = parts.length > 1 ? parts[parts.length - 1][0] : '';
  return `${first}${last}`.toUpperCase();
}

/**
 * Depoimentos da landing page. Prefere os feedbacks APROVADOS pelo admin
 * (elogios e notas >= 4, vindos de /feedback/testimonials — público) e
 * completa os 6 cards com os depoimentos originais enquanto não houver
 * feedbacks aprovados suficientes. "Ver mais depoimentos" revela os demais
 * aprovados.
 */
export function FeedbackTestimonialsSection({ fallback }: { fallback: FallbackTestimonial[] }) {
  const [approved, setApproved] = useState<any[] | null>(null);
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    api.get('/feedback/testimonials', { params: { limit: 24 } })
      .then(({ data }) => setApproved(data?.data ?? []))
      .catch(() => setApproved([]));
  }, []);

  // Enquanto carrega (ou sem aprovados), mantém os depoimentos originais
  const hasApproved = !!approved && approved.length > 0;
  const visibleApproved = hasApproved
    ? (showAll ? approved! : approved!.slice(0, 6))
    : [];
  // Preenche os 6 cards com os originais quando faltam aprovados
  const padding = hasApproved && !showAll
    ? fallback.slice(0, Math.max(0, 6 - visibleApproved.length))
    : [];
  // Ao expandir, mostra todos os aprovados + os originais que não viraram padding
  const tail = hasApproved && showAll
    ? fallback.slice(Math.max(0, 6 - Math.min(6, approved!.length)))
    : [];

  const cards: {
    key: string;
    name: string;
    role: string;
    avatar: string;
    content: string;
    rating: number;
    result: string | null;
    votes: number;
    category: string | null;
  }[] = hasApproved
    ? [
        ...visibleApproved.map((f: any) => ({
          key: f.id,
          name: f.author?.name ?? 'Usuário NutriGuards',
          role: f.company?.name ?? 'Cliente NutriGuards',
          avatar: initials(f.author?.name ?? 'N'),
          content: f.description,
          rating: f.satisfaction ?? 5,
          result: null,
          votes: f._count?.votes ?? 0,
          category: f.category,
        })),
        ...[...padding, ...tail].map((t) => ({
          key: t.name,
          name: t.name,
          role: t.role,
          avatar: t.avatar,
          content: t.content,
          rating: t.rating,
          result: t.result,
          votes: 0,
          category: null,
        })),
      ]
    : fallback.map((t) => ({
        key: t.name,
        name: t.name,
        role: t.role,
        avatar: t.avatar,
        content: t.content,
        rating: t.rating,
        result: t.result,
        votes: 0,
        category: null,
      }));

  const showMoreButton = hasApproved && approved!.length > 6;

  return (
    <>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 max-w-6xl mx-auto">
        {cards.map((t, index) => (
          <motion.div
            key={t.key}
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
            <p className={cn('text-sm text-foreground/90 mb-4 leading-relaxed flex-1', t.result === null && 'line-clamp-4')}>
              &ldquo;{t.content}&rdquo;
            </p>
            <div className="pt-3 border-t border-border">
              <div className="flex items-center gap-1.5 text-xs">
                <Target className="h-3.5 w-3.5 text-success" />
                <span className="text-success font-medium">
                  {t.result ?? (t.category ? FEEDBACK_CATEGORY_LABELS[t.category] : '')}
                </span>
                {t.category && (
                  <span className="ml-auto flex items-center gap-1 text-muted-foreground">
                    <ThumbsUp className="h-3 w-3" aria-hidden /> {t.votes}
                  </span>
                )}
              </div>
            </div>
          </motion.div>
        ))}
      </div>

      {showMoreButton && (
        <div className="mt-10 text-center">
          <Button variant="outline" onClick={() => setShowAll((v) => !v)}>
            {showAll ? (
              <>Ver menos depoimentos <ChevronUp className="h-4 w-4 ml-2" aria-hidden /></>
            ) : (
              <>Ver mais depoimentos <ChevronDown className="h-4 w-4 ml-2" aria-hidden /></>
            )}
          </Button>
        </div>
      )}
    </>
  );
}
