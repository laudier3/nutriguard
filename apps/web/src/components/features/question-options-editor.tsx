'use client';

// Editor de alternativas (options) para perguntas MULTIPLE_CHOICE / SINGLE_CHOICE.
// Formato canônico: lista de strings. Aceita o formato legado {label, value}
// apenas na LEITURA (normaliza para strings antes de editar).

import { useEffect, useRef, useState } from 'react';
import { Plus, Trash2, ListChecks } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

/** Converte qualquer formato legado de options em lista de strings. */
export function optionsToStringList(options: any): string[] {
  if (!Array.isArray(options)) return [];
  return options
    .map((o: any) => {
      if (typeof o === 'string') return o;
      if (typeof o === 'object' && o !== null) {
        const label = o?.label ?? o?.value;
        return typeof label === 'string' ? label : '';
      }
      return '';
    })
    .filter((s) => typeof s === 'string');
}

interface Props {
  options: any;
  /** Chamado com a nova lista de strings a cada alteração (adicionar/remover/editar). */
  onChange: (options: string[]) => void;
  disabled?: boolean;
}

export function QuestionOptionsEditor({ options, onChange, disabled = false }: Props) {
  const [items, setItems] = useState<string[]>(() => optionsToStringList(options));
  // Último CONTEÚDO de options vindo de fora já sincronizado. O pai pode
  // recriar o array a cada render (`q.options || []`), então a comparação é
  // por valor, não por identidade — comparar identidade apagaria o texto
  // digitado a cada re-render.
  const lastSynced = useRef<string[]>(optionsToStringList(options));

  // Sincroniza apenas quando o conteúdo vindo de fora mudou de fato
  // (carregamento do servidor / React Query). Edições locais (linha vazia
  // sendo digitada) não são sobrescritas por re-render do pai.
  useEffect(() => {
    const next = optionsToStringList(options);
    const prev = lastSynced.current;
    const changed = next.length !== prev.length || next.some((v, i) => v !== prev[i]);
    if (!changed) return;
    lastSynced.current = next;
    setItems(next);
  }, [options]);

  const commit = (next: string[]) => {
    const cleaned = next
      .map((s) => (s ?? '').trim())
      .filter((s) => s.length > 0);
    setItems(cleaned);
    onChange(cleaned);
  };

  return (
    <div className="space-y-2 rounded-lg border border-border/60 bg-background/60 p-3">
      <div className="flex items-center gap-1.5">
        <ListChecks className="h-3.5 w-3.5 text-primary" />
        <span className="text-xs font-semibold text-foreground">Alternativas</span>
        <span className="text-xs text-muted-foreground">
          {items.length === 0 ? '(nenhuma cadastrada)' : `(${items.length})`}
        </span>
      </div>

      <div className="space-y-1.5">
        {items.map((item, idx) => (
          <div key={idx} className="flex items-center gap-1.5">
            <span className="text-xs text-muted-foreground w-4 text-right shrink-0">
              {idx + 1}.
            </span>
            <Input
              className="h-8 text-sm"
              placeholder={`Alternativa ${idx + 1}`}
              value={item}
              disabled={disabled}
              onChange={(e) => {
                const next = [...items];
                next[idx] = e.target.value;
                setItems(next);
              }}
              onBlur={() => commit(items)}
              onKeyDown={(e) => {
                // Enter confirma a alternativa digitada (equivale ao blur,
                // que nem sempre dispara — ex.: clicar em "Criar Checklist"
                // logo após digitar).
                if (e.key === 'Enter') {
                  e.preventDefault();
                  (e.target as HTMLInputElement).blur();
                }
              }}
            />
            <Button
              variant="ghost"
              size="icon"
              type="button"
              className="h-7 w-7 text-muted-foreground hover:text-destructive shrink-0"
              disabled={disabled}
              title="Remover alternativa"
              onClick={() => commit(items.filter((_, i) => i !== idx))}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </div>
        ))}
      </div>

      <Button
        variant="ghost"
        size="sm"
        type="button"
        className="h-8 w-full justify-start text-muted-foreground hover:text-foreground"
        disabled={disabled}
        onClick={() => {
          const next = [...items, ''];
          setItems(next);
          onChange(next);
        }}
      >
        <Plus className="h-3.5 w-3.5 mr-1" /> Adicionar alternativa
      </Button>
    </div>
  );
}
