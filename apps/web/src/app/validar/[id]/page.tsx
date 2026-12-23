"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ShieldCheck, ShieldX, Building2, CalendarDays, User, BadgeCheck, FileText, Hash, Loader2 } from "lucide-react";

interface ValidationData {
  valid: boolean;
  verificationCode?: string;
  report?: {
    id: string;
    title: string;
    inspectionTitle?: string;
    client?: string;
    inspector?: string;
    score?: number | null;
    date?: string;
    signedBy?: string;
    signerDocument?: string;
    signatureType?: string;
    signatureMeta?: Record<string, any> | null;
    signedAt?: string;
    status: string;
    nonConformities?: Array<{
      description: string;
      severity: string;
      notes?: string | null;
      photos?: string[];
      status: string;
    }>;
  };
}

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001";

const fmtDate = (value?: string) =>
  value
    ? new Date(value).toLocaleString("pt-BR", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "—";

/**
 * Página PÚBLICA de validação de relatórios (/validar/<id>) — alvo do QR
 * Code impresso nos PDFs. Consulta o endpoint público da API e confirma a
 * autenticidade do documento sem exigir login.
 */
export default function ValidarRelatorioPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id;

  const [data, setData] = useState<ValidationData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    fetch(`${API_URL}/api/v1/reports/validate/${encodeURIComponent(id)}`)
      .then(async (res) => {
        if (!res.ok) throw new Error(res.status === 404 ? "Documento não encontrado" : "Falha ao validar");
        return res.json();
      })
      .then((json) => {
        if (!cancelled) setData(json);
      })
      .catch((err) => {
        if (!cancelled) setError(err?.message || "Falha ao validar o documento");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  const report = data?.report;

  return (
    <main className="min-h-screen bg-slate-50 flex items-center justify-center p-4" style={{ fontFamily: "ui-sans-serif, system-ui, sans-serif" }}>
      <div className="w-full max-w-lg bg-white rounded-2xl shadow-lg border border-slate-200 overflow-hidden">
        {/* Header */}
        <div className="bg-emerald-600 px-6 py-5 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center">
            <ShieldCheck className="w-6 h-6 text-white" />
          </div>
          <div>
            <h1 className="text-white font-bold text-lg leading-tight">NutriGuards</h1>
            <p className="text-emerald-100 text-xs">Validação de documento</p>
          </div>
        </div>

        <div className="p-6">
          {loading && (
            <div className="flex flex-col items-center gap-3 py-10 text-slate-500">
              <Loader2 className="w-8 h-8 animate-spin text-emerald-600" />
              <p className="text-sm">Validando documento…</p>
            </div>
          )}

          {!loading && error && (
            <div className="flex flex-col items-center gap-3 py-10 text-center">
              <ShieldX className="w-12 h-12 text-red-500" />
              <p className="font-semibold text-slate-800">Não foi possível validar</p>
              <p className="text-sm text-slate-500">{error}</p>
              <p className="text-xs text-slate-400">
                Se você recebeu este relatório de um consultor NutriGuards, confira o código e tente novamente.
              </p>
            </div>
          )}

          {!loading && !error && data && (
            <>
              <div className="flex items-center gap-3 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 mb-5">
                <BadgeCheck className="w-6 h-6 text-emerald-600 flex-shrink-0" />
                <div>
                  <p className="font-bold text-emerald-800">Documento válido</p>
                  <p className="text-xs text-emerald-700">
                    Este relatório foi gerado e registrado pela plataforma NutriGuards.
                  </p>
                </div>
              </div>

              <dl className="space-y-3 text-sm">
                <div className="flex items-start gap-3">
                  <FileText className="w-4 h-4 text-slate-400 mt-0.5 flex-shrink-0" />
                  <div>
                    <dt className="text-xs text-slate-500">Documento</dt>
                    <dd className="text-slate-800 font-medium">{report?.title || "Relatório de Inspeção"}</dd>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Building2 className="w-4 h-4 text-slate-400 mt-0.5 flex-shrink-0" />
                  <div>
                    <dt className="text-xs text-slate-500">Estabelecimento</dt>
                    <dd className="text-slate-800 font-medium">{report?.client || "—"}</dd>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <CalendarDays className="w-4 h-4 text-slate-400 mt-0.5 flex-shrink-0" />
                  <div>
                    <dt className="text-xs text-slate-500">Data da inspeção</dt>
                    <dd className="text-slate-800 font-medium">{fmtDate(report?.date)}</dd>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <User className="w-4 h-4 text-slate-400 mt-0.5 flex-shrink-0" />
                  <div>
                    <dt className="text-xs text-slate-500">Inspetor responsável</dt>
                    <dd className="text-slate-800 font-medium">{report?.inspector || "—"}</dd>
                  </div>
                </div>
                {report?.score != null && (
                  <div className="flex items-start gap-3">
                    <BadgeCheck className="w-4 h-4 text-slate-400 mt-0.5 flex-shrink-0" />
                    <div>
                      <dt className="text-xs text-slate-500">Score de conformidade</dt>
                      <dd className="text-slate-800 font-bold text-emerald-700">{Math.round(report.score)}%</dd>
                    </div>
                  </div>
                )}
                {/* Reteste 23/12 (item 5): a página pública lista as MESMAS
                    não conformidades do relatório — bate com o score */}
                {report && (report.nonConformities?.length ?? 0) > 0 && (
                  <div className="pt-2 border-t border-slate-100">
                    <dt className="text-xs text-slate-500 mb-2">Não conformidades ({report.nonConformities?.length})</dt>
                    <dd className="space-y-2">
                      {report.nonConformities?.map((nc: any, i: number) => (
                        <div key={i} className="rounded-lg bg-red-50 border border-red-100 px-3 py-2">
                          <p className="text-slate-800 text-sm font-medium">
                            {i + 1}. {nc.description}
                          </p>
                          {nc.notes?.trim() && (
                            <p className="text-xs text-slate-600 mt-0.5">Observação: {nc.notes}</p>
                          )}
                          {(nc.photos?.length ?? 0) > 0 && (
                            <div className="flex flex-wrap gap-1.5 mt-1.5">
                              {nc.photos.map((photo: string, pi: number) => (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img key={pi} src={photo} alt={`Foto ${pi + 1} da não conformidade`} className="h-14 w-14 rounded border border-red-200 object-cover" />
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </dd>
                  </div>
                )}
                {report?.signedBy && (
                  <>
                    <div className="flex items-start gap-3">
                      <User className="w-4 h-4 text-slate-400 mt-0.5 flex-shrink-0" />
                      <div>
                        <dt className="text-xs text-slate-500">Assinado por</dt>
                        <dd className="text-slate-800 font-medium">
                          {report.signedBy}
                          {report.signerDocument ? ` — ${report.signerDocument}` : ""}
                        </dd>
                      </div>
                    </div>
                    <div className="flex items-start gap-3">
                      <ShieldCheck className="w-4 h-4 text-slate-400 mt-0.5 flex-shrink-0" />
                      <div>
                        <dt className="text-xs text-slate-500">Tipo de assinatura</dt>
                        <dd className="text-slate-800 font-medium">
                          {report.signatureType === "ICPB"
                            ? "Assinatura eletrônica com certificado ICP-Brasil"
                            : report.signatureType === "GOVBR"
                              ? "Assinatura eletrônica gov.br (avançada)"
                              : "Assinatura digital (desenhada) com carimbo de data e hora"}
                          {report.signatureType === "ICPB" && (
                            <span className="block text-xs text-slate-400 font-normal">
                              Certificado carregado pelo assinante — verificação criptográfica da cadeia ICP em integração.
                            </span>
                          )}
                        </dd>
                      </div>
                    </div>
                    <div className="flex items-start gap-3">
                      <CalendarDays className="w-4 h-4 text-slate-400 mt-0.5 flex-shrink-0" />
                      <div>
                        <dt className="text-xs text-slate-500">Assinado em</dt>
                        <dd className="text-slate-800 font-medium">{fmtDate(report.signedAt)}</dd>
                      </div>
                    </div>
                  </>
                )}
                {data.verificationCode && (
                  <div className="flex items-start gap-3">
                    <Hash className="w-4 h-4 text-slate-400 mt-0.5 flex-shrink-0" />
                    <div>
                      <dt className="text-xs text-slate-500">Código de verificação</dt>
                      <dd className="text-slate-800 font-mono text-base tracking-wider">{data.verificationCode}</dd>
                    </div>
                  </div>
                )}
              </dl>

              <p className="mt-6 text-xs text-slate-400 text-center">
                Documento gerado pela plataforma{" "}
                <Link href="/" className="text-emerald-600 hover:underline">
                  NutriGuards
                </Link>{" "}
                — segurança de alimentos para nutricionistas consultoras.
              </p>
            </>
          )}
        </div>
      </div>
    </main>
  );
}
