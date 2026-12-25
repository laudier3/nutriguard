'use client';

import { useState, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import {
  HeartPulse, Droplets, Scale, Utensils, NotebookPen,
  Loader2, Plus, Clock, BellRing,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardContent, CardTitle, CardDescription } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/error-state';
import { EmptyState } from '@/components/ui/empty-state';
import { Label } from '@/components/ui/label';
import { PushToggle } from '@/components/shared/push-toggle';
import { patientsApi } from '@/lib/api-services';
import { formatDate } from '@/lib/utils';

const inputCls =
  'mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50';

// ===================================================================
// Portal do paciente (role CLIENT) — plano, água, peso e evolução.
// Os dados vêm de /patients/portal/*, resolvidos pelo vínculo do
// próprio usuário (nunca por IDs — IDOR-safe).
// ===================================================================
export default function PortalPage() {
  const [dashboard, setDashboard] = useState<any | null>(null);
  const [evolution, setEvolution] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const [waterMl, setWaterMl] = useState('');
  const [weightKg, setWeightKg] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [saving, setSaving] = useState<string | null>(null);

  const load = useCallback(() => {
    setIsLoading(true);
    setError(null);
    Promise.all([patientsApi.portalDashboard(), patientsApi.portalEvolution()])
      .then(([dashRes, evoRes]: any[]) => {
        setDashboard(dashRes.data);
        setEvolution(Array.isArray(evoRes.data) ? evoRes.data : []);
        setIsLoading(false);
      })
      .catch((err: any) => {
        setError(err);
        setIsLoading(false);
      });
  }, []);

  useEffect(() => { load(); }, [load]);

  const logWater = async (amountMl?: number) => {
    const ml = amountMl ?? Number(waterMl);
    if (!ml || ml <= 0) return;
    setSaving('water');
    try {
      await patientsApi.portalLogWater({ amountMl: ml });
      setWaterMl('');
      load();
    } catch {
      // silencioso
    } finally {
      setSaving(null);
    }
  };

  const addWeight = async () => {
    const kg = Number(weightKg);
    if (!kg || kg <= 0) return;
    setSaving('weight');
    try {
      await patientsApi.portalAddWeight({ weightKg: kg });
      setWeightKg('');
      load();
    } catch {
      // silencioso
    } finally {
      setSaving(null);
    }
  };

  const addNote = async () => {
    if (!noteContent.trim()) return;
    setSaving('note');
    try {
      await patientsApi.portalAddEvolution({ content: noteContent });
      setNoteContent('');
      load();
    } catch {
      // silencioso
    } finally {
      setSaving(null);
    }
  };

  if (error && !isLoading) {
    return (
      <ErrorState
        title="Erro ao carregar seu portal"
        message={(error as any)?.response?.data?.message || (error as any)?.message || 'Não foi possível carregar os dados do portal.'}
        onRetry={load}
      />
    );
  }

  const profile = dashboard?.profile;
  const mealPlan = dashboard?.mealPlan;
  const water = dashboard?.water;
  const weights = dashboard?.weights ?? [];
  const latestWeight = weights[0];
  const goalMl = water?.goal?.dailyTargetMl ?? 0;
  const todayMl = water?.todayIntakeMl ?? 0;
  const waterPct = goalMl > 0 ? Math.min((todayMl / goalMl) * 100, 100) : 0;

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <PageHeader
        title={`Olá, ${profile?.name?.split(' ')[0] ?? 'Paciente'}!`}
        description="Acompanhe seu plano alimentar, água, peso e evolução"
      >
        <Badge variant="success">
          <HeartPulse className="h-3.5 w-3.5 mr-1" />
          Portal do paciente
        </Badge>
      </PageHeader>

      {isLoading ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {[0, 1, 2, 3].map((i) => (
            <Card key={i}>
              <CardContent className="p-6">
                <Skeleton variant="text" className="w-1/3" />
                <Skeleton variant="text" className="w-1/2 mt-3" />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Água */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Droplets className="h-4 w-4 text-sky-500" />
                Água de hoje
              </CardTitle>
              <CardDescription>
                {goalMl > 0 ? `Meta: ${goalMl} ml por dia` : 'Nenhuma meta definida pelo nutricionista'}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {goalMl > 0 && (
                <>
                  <div className="flex items-end justify-between">
                    <p className="text-2xl font-bold text-foreground">
                      {todayMl} <span className="text-sm font-medium text-muted-foreground">/ {goalMl} ml</span>
                    </p>
                    <p className="text-sm font-medium text-sky-500">{Math.round(waterPct)}%</p>
                  </div>
                  <div className="h-2.5 rounded-full bg-muted overflow-hidden">
                    <div
                      className="h-full rounded-full bg-sky-500 transition-all duration-500"
                      style={{ width: `${waterPct}%` }}
                    />
                  </div>
                </>
              )}

              {water?.goal?.reminderTimes?.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {water.goal.reminderTimes.map((time: string) => (
                    <Badge key={time} variant="outline">
                      <Clock className="h-3 w-3 mr-1" />
                      {time}
                    </Badge>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                {[200, 300, 500].map((ml) => (
                  <Button
                    key={ml}
                    variant="outline"
                    size="sm"
                    onClick={() => logWater(ml)}
                    disabled={saving === 'water'}
                  >
                    <Plus className="h-3.5 w-3.5 mr-1" />
                    {ml} ml
                  </Button>
                ))}
                <div className="flex gap-2 w-full sm:w-auto">
                  <input
                    type="number"
                    min="0"
                    className={`${inputCls} w-full sm:w-28`}
                    placeholder="ml"
                    value={waterMl}
                    onChange={(e) => setWaterMl(e.target.value)}
                  />
                  <Button
                    variant="gradient"
                    size="sm"
                    onClick={() => logWater()}
                    disabled={saving === 'water' || !waterMl}
                  >
                    {saving === 'water' && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                    Registrar
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Notificações push (lembretes de água) */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <BellRing className="h-4 w-4 text-emerald-500" />
                Lembretes de água
              </CardTitle>
              <CardDescription>
                Receba uma notificação no navegador nos horários definidos pelo nutricionista
              </CardDescription>
            </CardHeader>
            <CardContent>
              <PushToggle />
            </CardContent>
          </Card>

          {/* Peso */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Scale className="h-4 w-4 text-emerald-500" />
                Peso
              </CardTitle>
              <CardDescription>
                {profile?.goalWeightKg != null ? `Meta: ${profile.goalWeightKg} kg` : 'Registre seu peso regularmente'}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {latestWeight && (
                <div className="flex items-end gap-2">
                  <p className="text-3xl font-bold text-foreground">{latestWeight.weightKg}</p>
                  <p className="text-sm text-muted-foreground mb-1">
                    kg em {formatDate(latestWeight.measuredAt)} às{' '}
                    {new Date(latestWeight.measuredAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                  </p>
                </div>
              )}

              <div className="flex gap-2">
                <input
                  type="number"
                  min="0"
                  step="0.1"
                  className={inputCls}
                  placeholder="Peso atual (kg)"
                  value={weightKg}
                  onChange={(e) => setWeightKg(e.target.value)}
                />
                <Button
                  variant="gradient"
                  size="sm"
                  onClick={addWeight}
                  disabled={saving === 'weight' || !weightKg}
                >
                  {saving === 'weight' && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                  Registrar
                </Button>
              </div>

              {weights.length > 1 && (
                <div className="flex flex-wrap gap-2">
                  {weights.slice(1, 8).map((w: any) => (
                    <Badge key={w.id} variant="secondary">
                      {w.weightKg} kg · {formatDate(w.measuredAt)}
                    </Badge>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Plano alimentar */}
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Utensils className="h-4 w-4 text-violet-500" />
                Plano alimentar
              </CardTitle>
              <CardDescription>
                {mealPlan
                  ? `${mealPlan.name} · desde ${formatDate(mealPlan.startDate)}`
                  : 'Seu nutricionista ainda não publicou um plano'}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {!mealPlan ? (
                <EmptyState
                  icon={Utensils}
                  title="Nenhum plano ativo"
                  description="Assim que seu nutricionista criar um plano alimentar, ele aparecerá aqui."
                />
              ) : (
                <div className="space-y-4">
                  {(mealPlan.dailyKcal != null ||
                    mealPlan.dailyProteinG != null ||
                    mealPlan.dailyCarbsG != null ||
                    mealPlan.dailyFatG != null) && (
                    <div className="flex flex-wrap gap-2">
                      {mealPlan.dailyKcal != null && (
                        <Badge variant="secondary">{mealPlan.dailyKcal} kcal/dia</Badge>
                      )}
                      {mealPlan.dailyProteinG != null && (
                        <Badge variant="secondary">Proteínas: {mealPlan.dailyProteinG} g</Badge>
                      )}
                      {mealPlan.dailyCarbsG != null && (
                        <Badge variant="secondary">Carboidratos: {mealPlan.dailyCarbsG} g</Badge>
                      )}
                      {mealPlan.dailyFatG != null && (
                        <Badge variant="secondary">Gorduras: {mealPlan.dailyFatG} g</Badge>
                      )}
                    </div>
                  )}

                  {mealPlan.notes && (
                    <p className="text-sm text-foreground bg-muted/50 rounded-lg p-3 whitespace-pre-wrap">
                      {mealPlan.notes}
                    </p>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {mealPlan.meals?.map((meal: any) => (
                      <div key={meal.id} className="rounded-xl border border-border p-4">
                        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                          <h3 className="font-semibold text-foreground min-w-0 break-words">{meal.title}</h3>
                          {meal.timeHint && (
                            <span className="flex items-center gap-1 text-xs text-muted-foreground">
                              <Clock className="h-3 w-3" />
                              {meal.timeHint}
                            </span>
                          )}
                        </div>
                        {meal.notes && (
                          <p className="text-xs text-muted-foreground mt-1">{meal.notes}</p>
                        )}
                        {meal.items?.length > 0 && (
                          <ul className="mt-3 space-y-2">
                            {meal.items.map((item: any) => (
                              <li key={item.id} className="text-sm">
                                <div className="flex items-start justify-between gap-2">
                                  <span className="text-foreground">
                                    {item.description}
                                    {item.quantity ? ` — ${item.quantity}` : ''}
                                  </span>
                                  <span className="text-muted-foreground text-xs whitespace-nowrap">
                                    {[
                                      item.kcal != null ? `${item.kcal} kcal` : null,
                                      item.proteinG != null ? `P ${item.proteinG}g` : null,
                                      item.carbsG != null ? `C ${item.carbsG}g` : null,
                                      item.fatG != null ? `G ${item.fatG}g` : null,
                                    ]
                                      .filter(Boolean)
                                      .join(' · ')}
                                  </span>
                                </div>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Evolução */}
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <NotebookPen className="h-4 w-4 text-amber-500" />
                Minha evolução
              </CardTitle>
              <CardDescription>
                Registre como está se sentindo — seu nutricionista acompanha por aqui
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>Nova anotação</Label>
                <textarea
                  rows={2}
                  className={inputCls}
                  placeholder="Ex.: Senti mais disposição esta semana..."
                  value={noteContent}
                  onChange={(e) => setNoteContent(e.target.value)}
                />
                <div className="flex justify-end">
                  <Button
                    variant="gradient"
                    size="sm"
                    onClick={addNote}
                    disabled={saving === 'note' || !noteContent.trim()}
                  >
                    {saving === 'note' && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                    Registrar
                  </Button>
                </div>
              </div>

              {evolution.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nenhum registro ainda.</p>
              ) : (
                <ul className="space-y-2 max-h-80 overflow-y-auto">
                  {evolution.map((entry: any) => (
                    <li key={entry.id} className="rounded-lg bg-muted/50 px-3 py-2 text-sm">
                      {entry.title && <p className="font-semibold text-foreground">{entry.title}</p>}
                      <p className="text-foreground whitespace-pre-wrap">{entry.content}</p>
                      <p className="text-xs text-muted-foreground mt-1">
                        {formatDate(entry.recordedAt)} ·{' '}
                        {new Date(entry.recordedAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                        {entry.type !== 'note' && (
                          <span className="ml-2">
                            {entry.type === 'measurement' ? '· Medida do nutricionista' : '· Consulta'}
                          </span>
                        )}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </motion.div>
  );
}
