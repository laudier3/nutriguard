"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Shield, FileText, ListChecks, TrendingUp, KeyRound, Loader2, LogOut, BookOpen,
} from "lucide-react";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from "recharts";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001";

interface PortalData {
  clientName: string;
  company: { name: string; logo: string | null };
  scoreEvolution: Array<{ date: string; title: string; score: number }>;
  reports: Array<{ id: string; title: string; signedAt: string; signedBy: string }>;
  tasks: Array<{ id: string; description: string; status: string; deadline: string; responsibleName: string | null }>;
  documents: Array<{ id: string; title: string; type: string; description: string | null; version: number }>;
}

const TASK_LABELS: Record<string, { label: string; variant: any }> = {
  PENDING: { label: "Pendente", variant: "warning" },
  IN_PROGRESS: { label: "Em andamento", variant: "default" },
  COMPLETED: { label: "Concluída", variant: "success" },
  OVERDUE: { label: "Atrasada", variant: "destructive" },
};

/**
 * Item 5 dos diferenciais: portal do cliente da consultora.
 * Acesso por código de 6 dígitos; mostra APENAS os dados deste cliente
 * com a marca da consultora (nome/logo).
 */
export default function ClientPortalPage() {
  const [code, setCode] = useState("");
  const [token, setToken] = useState<string | null>(null);
  const [data, setData] = useState<PortalData | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    try {
      const stored = sessionStorage.getItem("portal_token");
      if (stored) setToken(stored);
    } catch { /* sem sessionStorage */ }
  }, []);

  useEffect(() => {
    if (!token) return;
    setLoading(true);
    fetch(`${API_URL}/api/v1/portal/me`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(async (res) => {
        if (!res.ok) throw new Error();
        return res.json();
      })
      .then(setData)
      .catch(() => {
        sessionStorage.removeItem("portal_token");
        setToken(null);
        toast.error("Sessão expirada — insira o código novamente");
      })
      .finally(() => setLoading(false));
  }, [token]);

  const submitCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (code.trim().length < 4) {
      toast.error("Digite o código de acesso");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/api/v1/portal/access`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: code.trim() }),
      });
      if (!res.ok) throw new Error("invalid");
      const json = await res.json();
      sessionStorage.setItem("portal_token", json.token);
      setToken(json.token);
    } catch {
      toast.error("Código de acesso inválido");
    } finally {
      setLoading(false);
    }
  };

  const logout = () => {
    sessionStorage.removeItem("portal_token");
    setToken(null);
    setData(null);
    setCode("");
  };

  if (!token) {
    return (
      <main className="min-h-screen bg-slate-50 flex items-center justify-center p-4" style={{ fontFamily: "ui-sans-serif, system-ui, sans-serif" }}>
        <div className="w-full max-w-sm bg-white rounded-2xl shadow-lg border border-slate-200 overflow-hidden">
          <div className="bg-emerald-600 px-6 py-5 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center">
              <Shield className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="text-white font-bold text-lg leading-tight">Portal do Cliente</h1>
              <p className="text-emerald-100 text-xs">Acompanhamento da sua consultoria</p>
            </div>
          </div>
          <form onSubmit={submitCode} className="p-6 space-y-4">
            <p className="text-sm text-slate-500">
              Digite o código de acesso de 6 dígitos enviado pela sua consultora.
            </p>
            <Input
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              placeholder="000000"
              inputMode="numeric"
              className="text-center text-2xl tracking-[0.5em] font-mono"
              icon={<KeyRound className="h-4 w-4" />}
            />
            <Button variant="gradient" size="lg" type="submit" className="w-full" loading={loading}>
              Entrar no portal
            </Button>
          </form>
        </div>
      </main>
    );
  }

  if (loading && !data) {
    return (
      <main className="min-h-screen bg-slate-50 flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-emerald-600" />
      </main>
    );
  }

  if (!data) return null;

  const chartData = data.scoreEvolution.map((point) => ({
    label: new Date(point.date).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }),
    score: point.score,
  }));

  return (
    <main className="min-h-screen bg-slate-50" style={{ fontFamily: "ui-sans-serif, system-ui, sans-serif" }}>
      {/* Header com a marca da CONSULTORA */}
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-3xl mx-auto px-4 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {data.company.logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={data.company.logo} alt={data.company.name} className="w-9 h-9 rounded-lg object-cover" />
            ) : (
              <div className="w-9 h-9 rounded-lg bg-emerald-600 flex items-center justify-center">
                <Shield className="w-5 h-5 text-white" />
              </div>
            )}
            <div className="min-w-0">
              <p className="font-bold text-slate-800 truncate">{data.company.name}</p>
              <p className="text-xs text-slate-500">Portal de acompanhamento · {data.clientName}</p>
            </div>
          </div>
          <Button variant="ghost" size="sm" onClick={logout} className="flex-shrink-0">
            <LogOut className="h-4 w-4 mr-1" /> Sair
          </Button>
        </div>
      </header>

      <div className="max-w-3xl mx-auto px-4 py-6 space-y-6">
        {/* Evolução do score */}
        {chartData.length > 0 && (
          <section className="bg-white rounded-2xl border border-slate-200 p-5">
            <h2 className="flex items-center gap-2 font-semibold text-slate-800 mb-3">
              <TrendingUp className="h-4 w-4 text-emerald-600" /> Evolução da conformidade
            </h2>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="label" fontSize={11} />
                  <YAxis domain={[0, 100]} fontSize={11} />
                  <Tooltip
                    formatter={(value: any) => [`${value}%`, "Score"]}
                    contentStyle={{ borderRadius: 12, border: "1px solid #e2e8f0" }}
                  />
                  <Line type="monotone" dataKey="score" stroke="#059669" strokeWidth={2} dot={{ r: 4 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </section>
        )}

        {/* Relatórios */}
        <section className="bg-white rounded-2xl border border-slate-200 p-5">
          <h2 className="flex items-center gap-2 font-semibold text-slate-800 mb-3">
            <FileText className="h-4 w-4 text-emerald-600" /> Relatórios de inspeção
          </h2>
          {data.reports.length === 0 ? (
            <p className="text-sm text-slate-500 py-2">Nenhum relatório publicado ainda.</p>
          ) : (
            <div className="space-y-2">
              {data.reports.map((report) => (
                <Link
                  key={report.id}
                  href={`/validar/${report.id}`}
                  target="_blank"
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-4 py-3 hover:border-emerald-300 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-800 truncate">{report.title}</p>
                    <p className="text-xs text-slate-500">
                      Assinado por {report.signedBy ?? "—"} em{" "}
                      {report.signedAt ? new Date(report.signedAt).toLocaleDateString("pt-BR") : "—"}
                    </p>
                  </div>
                  <span className="text-xs text-emerald-600 font-medium flex-shrink-0">Validar ↗</span>
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* Tarefas */}
        <section className="bg-white rounded-2xl border border-slate-200 p-5">
          <h2 className="flex items-center gap-2 font-semibold text-slate-800 mb-3">
            <ListChecks className="h-4 w-4 text-emerald-600" /> Plano de ação
          </h2>
          {data.tasks.length === 0 ? (
            <p className="text-sm text-slate-500 py-2">Nenhuma tarefa em aberto.</p>
          ) : (
            <div className="space-y-2">
              {data.tasks.slice(0, 15).map((task) => {
                const st = TASK_LABELS[task.status] ?? { label: task.status, variant: "secondary" };
                return (
                  <div key={task.id} className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 px-4 py-3">
                    <div className="min-w-0">
                      <p className="text-sm text-slate-800">{task.description}</p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {task.responsibleName ? `Responsável: ${task.responsibleName} · ` : ""}
                        {task.deadline ? `Prazo: ${new Date(task.deadline).toLocaleDateString("pt-BR")}` : ""}
                      </p>
                    </div>
                    <Badge variant={st.variant} className="flex-shrink-0">{st.label}</Badge>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Documentos */}
        {data.documents.length > 0 && (
          <section className="bg-white rounded-2xl border border-slate-200 p-5">
            <h2 className="flex items-center gap-2 font-semibold text-slate-800 mb-3">
              <BookOpen className="h-4 w-4 text-emerald-600" /> Documentos e POPs
            </h2>
            <div className="space-y-2">
              {data.documents.slice(0, 10).map((doc) => (
                <div key={doc.id} className="rounded-xl border border-slate-200 px-4 py-3">
                  <p className="text-sm font-medium text-slate-800">{doc.title} <span className="text-xs text-slate-400">v{doc.version}</span></p>
                  {doc.description && (
                    <p className="text-xs text-slate-500 mt-1 line-clamp-2 whitespace-pre-line">{doc.description.slice(0, 300)}</p>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        <p className="text-xs text-slate-400 text-center pb-6">
          Portal gerado pela plataforma NutriGuards — segurança de alimentos para nutricionistas consultoras.
        </p>
      </div>
    </main>
  );
}
