'use client';

import { useEffect, useState } from 'react';
import { Loader2, Save } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { adminFeedbackApi } from '@/lib/api-services';
import { FEEDBACK_CATEGORY_LABELS } from '@/lib/feedback-labels';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/error-state';

interface Settings {
  portalEnabled: boolean;
  moderationEnabled: boolean;
  defaultPublic: boolean;
  allowSatisfaction: boolean;
  homeEnabled: boolean;
  categories: string[];
}

const CATEGORIES = ['SUGGESTION', 'BUG', 'COMPLAINT', 'PRAISE'];

function Toggle({ label, description, checked, onChange }: {
  label: string; description: string; checked: boolean; onChange: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={onChange}
      className="flex w-full items-center justify-between gap-3 rounded-xl border border-border bg-background p-4 text-left transition-colors hover:bg-accent/50"
    >
      <span>
        <span className="block text-sm font-medium text-foreground">{label}</span>
        <span className="block text-xs text-muted-foreground">{description}</span>
      </span>
      <span className={cn('relative inline-flex h-6 w-11 flex-shrink-0 items-center rounded-full transition-colors', checked ? 'bg-primary' : 'bg-muted')}>
        <span className={cn('inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform', checked ? 'translate-x-6' : 'translate-x-1')} />
      </span>
    </button>
  );
}

/** Configurações globais do feedback (portal, moderação, categorias). */
export default function AdminFeedbackSettingsPage() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    adminFeedbackApi.getSettings()
      .then(({ data }: any) => setSettings(data))
      .catch((err: any) => setError(err?.response?.data?.message ?? 'Falha ao carregar as configurações.'))
      .finally(() => setLoading(false));
  }, []);

  const patch = (partial: Partial<Settings>) => {
    setSettings((prev) => (prev ? { ...prev, ...partial } : prev));
  };

  const toggleCategory = (category: string) => {
    if (!settings) return;
    const categories = settings.categories.includes(category)
      ? settings.categories.filter((c) => c !== category)
      : [...settings.categories, category];
    if (categories.length === 0) {
      toast.error('Pelo menos uma categoria precisa ficar ativa.');
      return;
    }
    patch({ categories });
  };

  const save = async () => {
    if (!settings || saving) return;
    setSaving(true);
    try {
      const { data } = await adminFeedbackApi.updateSettings(settings);
      setSettings(data);
      toast.success('Configurações salvas.');
    } catch (err: any) {
      toast.error(err?.response?.data?.message ?? 'Falha ao salvar.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="space-y-4"><Skeleton className="h-8 w-64" /><Skeleton className="h-64 w-full rounded-2xl" /></div>;
  }

  if (error || !settings) {
    return <ErrorState title="Erro ao carregar" message={error ?? 'Configurações indisponíveis.'} />;
  }

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-4">
        <h1 className="text-2xl font-bold text-foreground">Configurações do Feedback</h1>
        <p className="text-sm text-muted-foreground">Portal, moderação, destaque na home, nota de satisfação e categorias ativas</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Portal público</CardTitle>
          <CardDescription>Quem pode ver e enviar feedbacks</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <Toggle
            label="Portal habilitado"
            description="Exibe a página /feedback com as sugestões aprovadas e permite votos/comentários"
            checked={settings.portalEnabled}
            onChange={() => patch({ portalEnabled: !settings.portalEnabled })}
          />
          <Toggle
            label="Moderação"
            description="Todo feedback novo nasce PRIVADO e só aparece no portal após aprovação de um admin"
            checked={settings.moderationEnabled}
            onChange={() => patch({ moderationEnabled: !settings.moderationEnabled })}
          />
          {!settings.moderationEnabled && (
            <Toggle
              label="Público por padrão"
              description="Com a moderação desligada, novos feedbacks já nascem públicos"
              checked={settings.defaultPublic}
              onChange={() => patch({ defaultPublic: !settings.defaultPublic })}
            />
          )}
          <Toggle
            label="Nota de satisfação"
            description="Mostra as estrelas (1-5) no formulário do widget"
            checked={settings.allowSatisfaction}
            onChange={() => patch({ allowSatisfaction: !settings.allowSatisfaction })}
          />
          <Toggle
            label="Destaque na home"
            description="Exibe as sugestões mais votadas na página inicial do SaaS (requer portal habilitado)"
            checked={settings.homeEnabled}
            onChange={() => patch({ homeEnabled: !settings.homeEnabled })}
          />
        </CardContent>
      </Card>

      <Card className="mt-4">
        <CardHeader>
          <CardTitle>Categorias ativas</CardTitle>
          <CardDescription>As categorias desativadas não aparecem no formulário do widget</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          {CATEGORIES.map((c) => {
            const active = settings.categories.includes(c);
            return (
              <button
                key={c}
                type="button"
                aria-pressed={active}
                onClick={() => toggleCategory(c)}
                className={cn(
                  'rounded-full border px-3.5 py-1.5 text-sm font-semibold transition-colors',
                  active
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-border text-muted-foreground hover:bg-accent',
                )}
              >
                {FEEDBACK_CATEGORY_LABELS[c]}
                {active ? ' ✓' : ''}
              </button>
            );
          })}
          <Badge variant="outline" className="self-center">{settings.categories.length}/4 ativas</Badge>
        </CardContent>
      </Card>

      <div className="mt-4 flex justify-end">
        <Button type="button" onClick={save} disabled={saving}>
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Salvar configurações
        </Button>
      </div>
    </div>
  );
}
