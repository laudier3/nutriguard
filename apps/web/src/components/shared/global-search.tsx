'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Search,
  Loader2,
  Users,
  ChefHat,
  ClipboardCheck,
  ListChecks,
  FileText,
  Truck,
  Package,
  DollarSign,
  Handshake,
  FileSignature,
  GraduationCap,
  Tag,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

interface SearchItem {
  type: string;
  id: string;
  title: string;
  subtitle: string;
}

// Mapa tipo → rótulo, ícone e rota (deve bater com o SearchService da API)
const TYPE_META: Record<string, { label: string; icon: LucideIcon; href: (id: string) => string }> = {
  clients: { label: 'Clientes', icon: Users, href: (id) => `/clients/${id}` },
  recipes: { label: 'Receitas', icon: ChefHat, href: () => '/recipes' },
  inspections: { label: 'Inspeções', icon: ClipboardCheck, href: () => '/inspections' },
  checklists: { label: 'Checklists', icon: ListChecks, href: () => '/checklists' },
  documents: { label: 'Documentos', icon: FileText, href: () => '/documents' },
  suppliers: { label: 'Fornecedores', icon: Truck, href: () => '/suppliers' },
  inventory: { label: 'Estoque', icon: Package, href: () => '/inventory' },
  transactions: { label: 'Financeiro', icon: DollarSign, href: () => '/financial' },
  leads: { label: 'CRM', icon: Handshake, href: () => '/crm' },
  contracts: { label: 'Contratos', icon: FileSignature, href: () => '/contracts' },
  courses: { label: 'Treinamentos', icon: GraduationCap, href: () => '/training' },
  labels: { label: 'Rotulagem', icon: Tag, href: () => '/labeling' },
};

const SUGGESTIONS = ['cliente', 'receita', 'documento', 'fornecedor'];

/**
 * Paleta de busca global (⌘K / clique em "Pesquisar..." no header).
 * Consulta GET /api/v1/search com debounce e navega para o módulo do
 * resultado. Usa fetch nativo de propósito: não dispara o TopLoader
 * (a busca não carrega página) e permite abortar requisições antigas.
 */
export function GlobalSearch({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Ao abrir: limpa estado e foca o input; ao fechar: aborta busca pendente
  useEffect(() => {
    if (open) {
      setQuery('');
      setResults([]);
      setActive(0);
      setLoading(false);
      const t = setTimeout(() => inputRef.current?.focus(), 60);
      return () => clearTimeout(t);
    }
    abortRef.current?.abort();
  }, [open]);

  // Busca com debounce (250ms) — mínimo 2 caracteres
  useEffect(() => {
    if (!open) return;
    const q = query.trim();
    if (q.length < 2) {
      abortRef.current?.abort();
      setResults([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    const timer = setTimeout(async () => {
      try {
        const token =
          typeof window !== 'undefined'
            ? localStorage.getItem('access_token')
            : null;
        const res = await fetch(
          `${API_URL}/api/v1/search?q=${encodeURIComponent(q)}&limit=8`,
          {
            headers: token ? { Authorization: `Bearer ${token}` } : {},
            signal: controller.signal,
          },
        );
        if (!res.ok) throw new Error('busca falhou');
        const data = (await res.json()) as { results?: SearchItem[] };
        setResults(Array.isArray(data?.results) ? data.results : []);
        setActive(0);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setResults([]);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 250);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, open]);

  const navigate = (item: SearchItem) => {
    onClose();
    router.push(TYPE_META[item.type]?.href(item.id) ?? '/dashboard');
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((a) => Math.min(a + 1, results.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === 'Enter' && results[active]) {
      e.preventDefault();
      navigate(results[active]);
    }
  };

  const searching = loading && results.length === 0;
  const noResults = !loading && query.trim().length >= 2 && results.length === 0;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          className="fixed inset-0 z-[70]"
          role="dialog"
          aria-modal="true"
          aria-label="Busca global"
        >
          {/* Backdrop — clique fecha */}
          <div
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            onClick={onClose}
            data-no-loading
          />

          <motion.div
            initial={{ opacity: 0, y: -12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.98 }}
            transition={{ duration: 0.18 }}
            className="relative mx-auto mt-[12vh] w-full max-w-xl px-4"
          >
            <div
              className="overflow-hidden rounded-xl border border-border bg-card shadow-2xl"
              onKeyDown={onKeyDown}
            >
              {/* Input */}
              <div className="flex items-center gap-2 border-b border-border px-4">
                <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
                <input
                  ref={inputRef}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Buscar clientes, receitas, documentos..."
                  data-no-loading
                  className="h-12 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
                />
                {loading ? (
                  <Loader2 className="h-4 w-4 shrink-0 animate-spin text-muted-foreground" />
                ) : (
                  <kbd className="hidden shrink-0 rounded border border-border bg-background px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground sm:inline-flex">
                    ESC
                  </kbd>
                )}
              </div>

              {/* Resultados */}
              <div className="max-h-[50vh] overflow-y-auto p-2">
                {query.trim().length < 2 ? (
                  <div className="px-3 py-8 text-center">
                    <p className="text-sm text-muted-foreground">
                      Comece a digitar para buscar em toda a plataforma.
                    </p>
                    <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                      {SUGGESTIONS.map((suggestion) => (
                        <button
                          key={suggestion}
                          onClick={() => setQuery(suggestion)}
                          data-no-loading
                          className="rounded-full border border-border bg-background px-3 py-1 text-xs text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
                        >
                          {suggestion}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : searching ? (
                  <div className="flex items-center justify-center gap-2 px-3 py-8 text-sm text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Buscando...
                  </div>
                ) : noResults ? (
                  <div className="px-3 py-8 text-center text-sm text-muted-foreground">
                    Nenhum resultado para &ldquo;{query.trim()}&rdquo;.
                  </div>
                ) : (
                  results.map((item, i) => {
                    const meta = TYPE_META[item.type];
                    const Icon = meta?.icon ?? Search;
                    const isNewGroup =
                      i === 0 || results[i - 1].type !== item.type;

                    return (
                      <div key={`${item.type}-${item.id}`}>
                        {isNewGroup && (
                          <p className="px-3 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                            {meta?.label ?? 'Resultados'}
                          </p>
                        )}
                        <button
                          onClick={() => navigate(item)}
                          onMouseEnter={() => setActive(i)}
                          data-no-loading
                          className={cn(
                            'flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left transition-colors',
                            i === active ? 'bg-accent' : 'hover:bg-accent/50',
                          )}
                        >
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-background">
                            <Icon className="h-4 w-4 text-muted-foreground" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-medium text-foreground">
                              {item.title}
                            </span>
                            <span className="block truncate text-xs text-muted-foreground">
                              {item.subtitle}
                            </span>
                          </span>
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
