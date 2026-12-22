"use client";

import { useEffect, useState } from "react";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Sparkles, Loader2, CheckCircle2, AlertTriangle } from "lucide-react";
import { inspectionsApi } from "@/lib/api-services";
import { cn } from "@/lib/utils";

interface Suggestion {
  nonConformityId: string;
  description: string;
  action: string;
  responsibleName: string | null;
  deadline: string;
  severity: string;
  verification: string;
  reference: string | null;
}

interface EditableSuggestion extends Suggestion {
  editedAction: string;
  editedResponsible: string;
  editedDeadline: string;
}

/**
 * Item 4 dos diferenciais: plano de ação automático a partir das não
 * conformidades. Sugere ação, responsável, prazo (por gravidade) e como
 * verificar — aceitável com 1 clique ou editável item a item.
 */
export function ActionPlanSuggestions({ inspectionId, onAccepted }: { inspectionId: string; onAccepted?: () => void }) {
  const [suggestions, setSuggestions] = useState<EditableSuggestion[] | null>(null);
  const [accepting, setAccepting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    inspectionsApi.getActionPlanSuggestions(inspectionId)
      .then(({ data }: any) => {
        if (cancelled) return;
        const list: EditableSuggestion[] = (data ?? []).map((s: Suggestion) => ({
          ...s,
          editedAction: s.action,
          editedResponsible: s.responsibleName ?? "",
          editedDeadline: s.deadline ? s.deadline.slice(0, 10) : "",
        }));
        setSuggestions(list);
      })
      .catch(() => { if (!cancelled) setSuggestions([]); });
    return () => { cancelled = true; };
  }, [inspectionId]);

  if (suggestions === null) return null; // carregando silencioso
  if (suggestions.length === 0) return null; // nada a sugerir (tudo já planejado)

  const severityLabel = (severity: string) =>
    severity === "HIGH" ? "Crítico" : severity === "LOW" ? "Baixo" : "Médio";

  const handleAccept = async () => {
    setAccepting(true);
    try {
      await inspectionsApi.acceptActionPlanSuggestions(inspectionId, {
        plans: suggestions.map((s) => ({
          nonConformityId: s.nonConformityId,
          description: s.editedAction,
          responsibleName: s.editedResponsible || null,
          deadline: s.editedDeadline || undefined,
        })),
      });
      toast.success("Plano de ação criado! As tarefas estão no cliente e no relatório.");
      setSuggestions([]);
      onAccepted?.();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Erro ao criar o plano de ação");
    } finally {
      setAccepting(false);
    }
  };

  return (
    <Card className="border-primary/30">
      <CardHeader className="pb-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Sparkles className="h-4 w-4 text-primary" /> Plano de ação sugerido
            </CardTitle>
            <CardDescription>
              Ações corretivas recomendadas para as {suggestions.length} não conformidade(s) — edite o que quiser ou aceite tudo com 1 clique.
            </CardDescription>
          </div>
          <Button variant="gradient" size="sm" onClick={handleAccept} loading={accepting}>
            {accepting ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <CheckCircle2 className="h-4 w-4 mr-1.5" />}
            Aceitar tudo
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {suggestions.map((s, i) => (
          <div key={s.nonConformityId} className="rounded-xl border border-border p-3 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <p className="text-sm font-medium text-foreground flex-1">
                {i + 1}. {s.description}
              </p>
              <Badge variant={s.severity === "HIGH" ? "destructive" : s.severity === "LOW" ? "secondary" : "warning"}>
                {severityLabel(s.severity)}
              </Badge>
            </div>
            <div className="space-y-2">
              <textarea
                value={s.editedAction}
                onChange={(e) =>
                  setSuggestions((prev) => prev!.map((x) => (x.nonConformityId === s.nonConformityId ? { ...x, editedAction: e.target.value } : x)))
                }
                rows={2}
                className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 resize-y"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground flex-shrink-0">Responsável:</span>
                  <input
                    value={s.editedResponsible}
                    onChange={(e) =>
                      setSuggestions((prev) => prev!.map((x) => (x.nonConformityId === s.nonConformityId ? { ...x, editedResponsible: e.target.value } : x)))
                    }
                    placeholder="Nome"
                    className="w-full rounded-lg border border-input bg-background px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground flex-shrink-0">Prazo:</span>
                  <input
                    type="date"
                    value={s.editedDeadline}
                    onChange={(e) =>
                      setSuggestions((prev) => prev!.map((x) => (x.nonConformityId === s.nonConformityId ? { ...x, editedDeadline: e.target.value } : x)))
                    }
                    className="w-full rounded-lg border border-input bg-background px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
                  />
                </div>
              </div>
              <p className="text-xs text-muted-foreground flex items-start gap-1">
                <AlertTriangle className="h-3.5 w-3.5 mt-0.5 flex-shrink-0 text-amber-500" />
                <span>
                  <strong>Como verificar:</strong> {s.verification}
                  {s.reference ? ` · Base legal: ${s.reference}` : ""}
                </span>
              </p>
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
