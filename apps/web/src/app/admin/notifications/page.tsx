'use client';

/**
 * Notificações de cobrança (admin):
 * - regras de lembrete (dias antes/no dia/após o vencimento, por canal)
 * - histórico real de envio com dedupKey (dedup garantido pela API)
 */

import { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Bell, Loader2, Save, RefreshCw, ChevronLeft, ChevronRight } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ErrorState } from '@/components/ui/error-state';
import { adminApi } from '@/lib/api-services';
import { cn, formatDate } from '@/lib/utils';

const dateTimeOptions: Intl.DateTimeFormatOptions = {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
};

interface Rule {
  id: string;
  eventType: string;
  label: string;
  daysOffset: number;
  emailEnabled: boolean;
  pushEnabled: boolean;
  whatsappEnabled: boolean;
  isActive: boolean;
}

const CHANNEL_LABELS: Record<string, string> = {
  EMAIL: 'Email',
  PUSH: 'Plataforma',
  WHATSAPP: 'WhatsApp',
};

function channelBadge(channel: string) {
  const colors: Record<string, string> = {
    EMAIL: 'bg-blue-500/10 text-blue-600',
    PUSH: 'bg-emerald-500/10 text-emerald-600',
    WHATSAPP: 'bg-green-500/10 text-green-600',
  };
  return cn(
    'inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium',
    colors[channel] || 'bg-muted text-muted-foreground',
  );
}

function Toggle({ checked, onChange, disabled }: { checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        'relative inline-flex h-5 w-9 items-center rounded-full transition-colors',
        checked ? 'bg-primary' : 'bg-muted',
        disabled && 'opacity-50 cursor-not-allowed',
      )}
    >
      <span
        className={cn(
          'inline-block h-4 w-4 transform rounded-full bg-white transition-transform',
          checked ? 'translate-x-4' : 'translate-x-0.5',
        )}
      />
    </button>
  );
}

export default function AdminNotificationsPage() {
  const [rules, setRules] = useState<Rule[] | null>(null);
  const [log, setLog] = useState<any>(null);
  const [page, setPage] = useState(1);
  const [loadingRules, setLoadingRules] = useState(true);
  const [loadingLog, setLoadingLog] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [logError, setLogError] = useState<string | null>(null);

  const fetchRules = useCallback(async () => {
    setLoadingRules(true);
    setError(null);
    try {
      const { data: res } = await adminApi.getBillingReminderRules();
      setRules(res);
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Erro desconhecido');
    } finally {
      setLoadingRules(false);
    }
  }, []);

  const fetchLog = useCallback(async () => {
    setLoadingLog(true);
    setLogError(null);
    try {
      const { data: res } = await adminApi.getNotifications({ page, limit: 15 });
      setLog(res);
    } catch (err: any) {
      setLogError(err?.response?.data?.message || err?.message || 'Erro desconhecido');
    } finally {
      setLoadingLog(false);
    }
  }, [page]);

  useEffect(() => {
    fetchRules();
    fetchLog();
  }, [fetchRules, fetchLog]);

  const patchRule = (id: string, patch: Partial<Rule>) => {
    setRules((prev) => prev?.map((r) => (r.id === id ? { ...r, ...patch } : r)) ?? null);
  };

  const saveRules = async () => {
    if (!rules) return;
    setSaving(true);
    setError(null);
    try {
      await adminApi.updateBillingReminderRules({ rules });
      setSavedAt(new Date().toLocaleTimeString('pt-BR'));
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Erro ao salvar regras');
    } finally {
      setSaving(false);
    }
  };

  const meta = log?.meta;

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Notificações de cobrança</h1>
        <p className="text-muted-foreground mt-1">
          Regras de lembrete (e-mail, plataforma e WhatsApp) e histórico real de envio com dedup.
        </p>
      </div>

      {/* Regras de lembrete */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-base">Regras de lembrete</CardTitle>
            <CardDescription>
              Dias relativos ao vencimento: negativo = antes, 0 = no dia, positivo = após.
            </CardDescription>
          </div>
          <Button onClick={saveRules} disabled={saving || !rules}>
            {saving ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <Save className="h-4 w-4 mr-1.5" />}
            Salvar
          </Button>
        </CardHeader>
        <CardContent>
          {loadingRules ? (
            <div className="flex justify-center py-10"><Loader2 className="h-8 w-8 animate-spin text-muted-foreground" /></div>
          ) : error && !rules ? (
            <ErrorState title="Erro ao carregar regras" message={error} onRetry={fetchRules} />
          ) : (
            <>
              {error && rules && <p className="text-sm text-destructive mb-3">{error}</p>}
              {savedAt && <p className="text-sm text-emerald-600 mb-3">Regras salvas às {savedAt}</p>}
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border text-muted-foreground">
                      <th className="text-left font-medium py-2 px-2">Evento</th>
                      <th className="text-center font-medium py-2 px-2">Dias</th>
                      <th className="text-center font-medium py-2 px-2">Email</th>
                      <th className="text-center font-medium py-2 px-2">Plataforma</th>
                      <th className="text-center font-medium py-2 px-2">WhatsApp</th>
                      <th className="text-center font-medium py-2 px-2">Ativa</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rules?.map((r) => (
                      <tr key={r.id} className="border-b border-border/60">
                        <td className="py-2.5 px-2">{r.label}</td>
                        <td className="py-2.5 px-2 text-center">
                          <input
                            type="number"
                            min={-30}
                            max={30}
                            value={r.daysOffset}
                            onChange={(e) => patchRule(r.id, { daysOffset: parseInt(e.target.value || '0', 10) })}
                            className="w-16 h-8 rounded-md border border-input bg-background px-2 text-center text-sm"
                          />
                        </td>
                        <td className="py-2.5 px-2 text-center">
                          <Toggle checked={r.emailEnabled} onChange={(v) => patchRule(r.id, { emailEnabled: v })} />
                        </td>
                        <td className="py-2.5 px-2 text-center">
                          <Toggle checked={r.pushEnabled} onChange={(v) => patchRule(r.id, { pushEnabled: v })} />
                        </td>
                        <td className="py-2.5 px-2 text-center">
                          <Toggle checked={r.whatsappEnabled} onChange={(v) => patchRule(r.id, { whatsappEnabled: v })} />
                        </td>
                        <td className="py-2.5 px-2 text-center">
                          <Toggle checked={r.isActive} onChange={(v) => patchRule(r.id, { isActive: v })} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Histórico de notificações */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-base">Histórico de envio</CardTitle>
            <CardDescription>Últimas notificações da plataforma (uma por dedupKey)</CardDescription>
          </div>
          <Button variant="outline" size="sm" onClick={fetchLog} disabled={loadingLog}>
            <RefreshCw className={cn('h-4 w-4 mr-1.5', loadingLog && 'animate-spin')} />
            Atualizar
          </Button>
        </CardHeader>
        <CardContent className="p-0">
          {logError && <ErrorState title="Erro ao carregar histórico" message={logError} onRetry={fetchLog} />}
          {!logError && (loadingLog ? (
            <div className="flex justify-center py-12"><Loader2 className="h-8 w-8 animate-spin text-muted-foreground" /></div>
          ) : log?.data?.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-muted-foreground">
                    <th className="text-left font-medium px-4 py-3">Título</th>
                    <th className="text-left font-medium px-4 py-3">Tipo</th>
                    <th className="text-left font-medium px-4 py-3">Empresa</th>
                    <th className="text-left font-medium px-4 py-3">Canal</th>
                    <th className="text-left font-medium px-4 py-3">Enviado em</th>
                  </tr>
                </thead>
                <tbody>
                  {log.data.map((n: any) => (
                    <tr key={n.id} className="border-b border-border/60 hover:bg-muted/40">
                      <td className="px-4 py-3 max-w-xs">
                        <p className="font-medium truncate">{n.title}</p>
                        <p className="text-xs text-muted-foreground truncate">{n.body}</p>
                      </td>
                      <td className="px-4 py-3 text-xs font-mono">{n.type}</td>
                      <td className="px-4 py-3">{n.company?.name ?? '—'}</td>
                      <td className="px-4 py-3">{channelBadge(n.channel)}</td>
                      <td className="px-4 py-3 text-muted-foreground">{formatDate(n.createdAt, dateTimeOptions)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {meta && meta.totalPages > 1 && (
                <div className="flex items-center justify-between px-4 py-3 border-t border-border">
                  <p className="text-sm text-muted-foreground">
                    {meta.total} notificação(ões) · página {meta.page} de {meta.totalPages}
                  </p>
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" disabled={meta.page <= 1} onClick={() => setPage((p) => p - 1)}>
                      <ChevronLeft className="h-4 w-4" />
                    </Button>
                    <Button variant="outline" size="sm" disabled={meta.page >= meta.totalPages} onClick={() => setPage((p) => p + 1)}>
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-14 text-muted-foreground">
              <Bell className="h-10 w-10 mb-2 opacity-40" />
              <p className="text-sm">Nenhuma notificação enviada ainda</p>
            </div>
          ))}
        </CardContent>
      </Card>
    </motion.div>
  );
}
