"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  Bell, Scale, ArrowLeft, MapPin, Building2, CheckCircle2, Loader2,
  AlertTriangle, CalendarClock, ListChecks, Plus,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

interface ChangeEvent {
  id: string;
  type: string;
  typeLabel: string;
  summary: string;
  effectiveDate: string | null;
  createdAt: string;
  law: { id: string; number: string; title: string; organ: string; state: string | null; status: string };
}

interface AlertItem {
  id: string;
  readAt: string | null;
  createdAt: string;
  affectedClientsCount: number;
  affectedChecklistsCount: number;
  event: ChangeEvent;
}

interface AffectedClient {
  id: string;
  name: string;
  segment: string;
  state: string | null;
  city: string | null;
}

interface TaskItem {
  id: string;
  title: string;
  description: string;
  status: string;
  deadline: string | null;
  client: { id: string; name: string } | null;
  law: { id: string; number: string } | null;
}

const TYPE_STYLES: Record<string, { label: string; variant: any }> = {
  CREATED: { label: "Nova norma", variant: "success" },
  UPDATED: { label: "Alterada", variant: "warning" },
  REVOKED: { label: "Revogada", variant: "destructive" },
};

/**
 * Item 3 dos diferenciais: página "Novidades da legislação" — histórico de
 * mudanças com filtro por estado e os alertas da usuária com os clientes
 * afetados e a criação de tarefa de adequação em 2 cliques.
 */
export default function LawsNovidadesPage() {
  const [filter, setFilter] = useState<string>("");
  const [changes, setChanges] = useState<ChangeEvent[]>([]);
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [details, setDetails] = useState<{ clients: AffectedClient[]; checklists: any[] } | null>(null);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState<string | null>(null);

  const load = async (stateFilter: string) => {
    try {
      const [{ data: c }, { data: a }, { data: t }] = await Promise.all([
        api.get("/laws/changes", { params: stateFilter ? { state: stateFilter } : {} }),
        api.get("/laws/alerts"),
        api.get("/laws/tasks"),
      ]);
      setChanges(c ?? []);
      setAlerts(a ?? []);
      setTasks(t ?? []);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Erro ao carregar novidades");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(filter); }, [filter]);

  const toggleDetails = async (alertId: string) => {
    if (expanded === alertId) {
      setExpanded(null);
      setDetails(null);
      return;
    }
    setExpanded(alertId);
    setDetails(null);
    try {
      const { data } = await api.get(`/laws/alerts/${alertId}/details`);
      setDetails(data ?? { clients: [], checklists: [] });
      api.post(`/laws/alerts/${alertId}/read`).catch(() => {});
    } catch {
      setDetails({ clients: [], checklists: [] });
    }
  };

  const createTask = async (alertId: string, clientId?: string) => {
    setCreating(alertId + (clientId ?? "all"));
    try {
      await api.post(`/laws/alerts/${alertId}/task`, { clientId });
      toast.success("Tarefa de adequação criada!");
      const { data } = await api.get("/laws/tasks");
      setTasks(data ?? []);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Erro ao criar a tarefa");
    } finally {
      setCreating(null);
    }
  };

  const fmtDate = (value: string | null) =>
    value ? new Date(value).toLocaleDateString("pt-BR") : "—";

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="max-w-4xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <Link href="/laws">
          <Button variant="ghost" size="icon"><ArrowLeft className="h-5 w-5" /></Button>
        </Link>
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
            <Bell className="h-5 w-5 text-primary" /> Novidades da legislação
          </h1>
          <p className="text-muted-foreground mt-1">
            Mudanças de normas com alerta automático para os seus clientes afetados.
          </p>
        </div>
      </div>

      {/* Filtro por estado */}
      <div className="flex gap-2 flex-wrap">
        {[
          { value: "", label: "Todas" },
          { value: "SP", label: "São Paulo (CVS)" },
          { value: "ANVISA", label: "ANVISA / federal" },
        ].map((f) => (
          <Button
            key={f.value}
            variant={filter === f.value ? "default" : "outline"}
            size="sm"
            onClick={() => setFilter(f.value)}
          >
            {f.label}
          </Button>
        ))}
      </div>

      {/* Seus alertas */}
      {alerts.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <Bell className="h-4 w-4 text-amber-500" /> Seus alertas
            </CardTitle>
            <CardDescription>
              Normas que afetam os seus clientes — crie a tarefa de adequação em 2 cliques.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {alerts.map((alert) => (
              <div key={alert.id} className={cn("rounded-xl border p-3", alert.readAt ? "border-border" : "border-amber-300 bg-amber-50/50")}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-foreground">
                      {alert.event.typeLabel}: {alert.event.law.number}
                    </p>
                    <p className="text-xs text-muted-foreground mt-0.5">{alert.event.summary}</p>
                    <p className="text-xs text-muted-foreground mt-1">
                      {alert.affectedClientsCount} cliente(s) afetado(s)
                      {alert.affectedChecklistsCount > 0 ? ` · ${alert.affectedChecklistsCount} checklist(s)` : ""}
                      {alert.event.effectiveDate ? ` · vale a partir de ${fmtDate(alert.event.effectiveDate)}` : ""}
                    </p>
                  </div>
                  <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => toggleDetails(alert.id)}>
                    <Building2 className="h-3.5 w-3.5 mr-1" /> Ver clientes afetados
                  </Button>
                </div>

                {expanded === alert.id && (
                  <div className="mt-3 space-y-2 border-t border-border pt-3">
                    {!details && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
                    {details && details.clients.length === 0 && details.checklists.length === 0 && (
                      <p className="text-xs text-muted-foreground">Nenhum cliente ou checklist afetado.</p>
                    )}
                    {details?.clients.map((client) => (
                      <div key={client.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted/40 px-3 py-2">
                        <span className="text-sm font-medium text-foreground flex items-center gap-2">
                          <Building2 className="h-3.5 w-3.5 text-muted-foreground" />
                          {client.name}
                          {client.city && <span className="text-xs text-muted-foreground">· {client.city}/{client.state ?? "—"}</span>}
                        </span>
                        <Button
                          variant="gradient"
                          size="sm"
                          className="h-7 px-2.5 text-xs"
                          loading={creating === alert.id + client.id}
                          onClick={() => createTask(alert.id, client.id)}
                        >
                          <Plus className="h-3 w-3 mr-1" /> Criar tarefa de adequação
                        </Button>
                      </div>
                    ))}
                    {details?.checklists.map((checklist) => (
                      <div key={checklist.id} className="flex items-center gap-2 rounded-lg bg-muted/40 px-3 py-2">
                        <Scale className="h-3.5 w-3.5 text-muted-foreground" />
                        <span className="text-sm text-foreground">{checklist.name}</span>
                        <span className="text-xs text-muted-foreground ml-auto">cita esta norma</span>
                      </div>
                    ))}
                    {details && details.clients.length > 0 && (
                      <div className="pt-1">
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 px-2.5 text-xs"
                          loading={creating === alert.id + "all"}
                          onClick={() => createTask(alert.id)}
                        >
                          Criar para todos os clientes
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Tarefas de adequação */}
      {tasks.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <ListChecks className="h-4 w-4 text-primary" /> Tarefas de adequação
            </CardTitle>
            <CardDescription>Criadas a partir dos alertas — com prazo na data de vigência da norma.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {tasks.map((task) => {
              const st = task.status === "COMPLETED"
                ? { label: "Concluída", variant: "success" as any }
                : task.status === "IN_PROGRESS"
                  ? { label: "Em andamento", variant: "default" as any }
                  : { label: "Pendente", variant: "warning" as any };
              return (
                <div key={task.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted/30 px-3 py-2">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-foreground">{task.title}</p>
                    <p className="text-xs text-muted-foreground truncate">
                      {task.client?.name ?? "Todos os clientes"}
                      {task.law ? ` · ${task.law.number}` : ""}
                      {task.deadline ? ` · prazo: ${fmtDate(task.deadline)}` : ""}
                    </p>
                  </div>
                  <Badge variant={st.variant}>{st.label}</Badge>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      {/* Histórico de mudanças */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base flex items-center gap-2">
            <CalendarClock className="h-4 w-4 text-muted-foreground" /> Histórico de mudanças
          </CardTitle>
          <CardDescription>Todas as alterações da biblioteca de normas.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {loading && <p className="text-sm text-muted-foreground py-4 text-center">Carregando…</p>}
          {!loading && changes.length === 0 && (
            <p className="text-sm text-muted-foreground py-4 text-center">
              Nenhuma mudança registrada ainda.
            </p>
          )}
          {changes.map((change) => {
            const st = TYPE_STYLES[change.type] ?? TYPE_STYLES.UPDATED;
            return (
              <div key={change.id} className="rounded-lg border border-border px-3 py-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={st.variant}>{st.label}</Badge>
                  <span className="text-sm font-semibold text-foreground">{change.law.number}</span>
                  {change.law.state ? (
                    <span className="text-xs text-muted-foreground flex items-center gap-1">
                      <MapPin className="h-3 w-3" /> {change.law.state}
                    </span>
                  ) : (
                    <span className="text-xs text-muted-foreground">Federal</span>
                  )}
                  <span className="text-xs text-muted-foreground ml-auto">{fmtDate(change.createdAt)}</span>
                </div>
                <p className="text-xs text-muted-foreground mt-1">{change.summary}</p>
                {change.effectiveDate && (
                  <p className="text-xs text-amber-600 mt-0.5 flex items-center gap-1">
                    <AlertTriangle className="h-3 w-3" /> Vale a partir de {fmtDate(change.effectiveDate)}
                  </p>
                )}
              </div>
            );
          })}
        </CardContent>
      </Card>
    </motion.div>
  );
}
