"use client";

import { useEffect, useState } from "react";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Globe, KeyRound, Loader2, ShieldOff, Mail } from "lucide-react";
import { clientsApi } from "@/lib/api-services";

interface PortalStatus {
  exists: boolean;
  enabled?: boolean;
  revokedAt?: string | null;
  lastAccessAt?: string | null;
  showReports?: boolean;
  showTasks?: boolean;
  showDocs?: boolean;
  portalUrl?: string;
}

/**
 * Item 5 dos diferenciais — controle do portal do cliente (lado da
 * consultora): gerar código (exibido uma vez), enviar por e-mail,
 * escolher o que aparece e revogar o acesso.
 */
export function ClientPortalCard({ clientId, clientEmail }: { clientId: string; clientEmail?: string | null }) {
  const [status, setStatus] = useState<PortalStatus | null>(null);
  const [code, setCode] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = async () => {
    try {
      const { data } = await clientsApi.getPortal(clientId);
      setStatus(data);
    } catch {
      setStatus({ exists: false });
    }
  };

  useEffect(() => { load(); }, [clientId]);

  const generate = async (sendEmail?: boolean) => {
    setBusy("generate");
    try {
      const { data } = await clientsApi.generatePortal(clientId, sendEmail);
      setCode(data.code);
      toast.success(sendEmail ? "Código enviado por e-mail ao cliente!" : "Código gerado — compartilhe com o cliente.");
      await load();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Erro ao gerar o acesso");
    } finally {
      setBusy(null);
    }
  };

  const toggle = async (key: "showReports" | "showTasks" | "showDocs") => {
    if (!status) return;
    setBusy(key);
    try {
      const { data } = await clientsApi.updatePortalSettings(clientId, { [key]: !status[key] });
      setStatus(data);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Erro ao atualizar");
    } finally {
      setBusy(null);
    }
  };

  const revoke = async () => {
    setBusy("revoke");
    try {
      await clientsApi.revokePortal(clientId);
      setCode(null);
      toast.success("Acesso revogado");
      await load();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Erro ao revogar");
    } finally {
      setBusy(null);
    }
  };

  const active = status?.exists && status?.enabled;

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base flex items-center gap-2">
          <Globe className="h-4 w-4 text-primary" /> Portal do cliente
        </CardTitle>
        <CardDescription>
          Link seguro com código de acesso — o cliente vê relatórios assinados, evolução do score e tarefas, com a marca da sua empresa.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {code && (
          <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-center">
            <p className="text-xs text-emerald-700">Código de acesso (exibido uma única vez):</p>
            <p className="text-2xl font-mono font-bold tracking-[0.4em] text-emerald-800">{code}</p>
            {status?.portalUrl && <p className="text-xs text-emerald-700 mt-1 break-all">{status.portalUrl}</p>}
          </div>
        )}

        {active ? (
          <>
            <Badge variant="success" className="text-xs">Ativo</Badge>
            {status?.lastAccessAt && (
              <p className="text-xs text-muted-foreground">
                Último acesso: {new Date(status.lastAccessAt).toLocaleString("pt-BR")}
              </p>
            )}
            <div className="space-y-1.5 text-sm">
              {(["showReports", "showTasks", "showDocs"] as const).map((key) => (
                <label key={key} className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={!!status?.[key]}
                    disabled={busy === key}
                    onChange={() => toggle(key)}
                    className="h-4 w-4 accent-emerald-600"
                  />
                  <span className="text-muted-foreground">
                    {key === "showReports" ? "Mostrar relatórios assinados" : key === "showTasks" ? "Mostrar plano de ação/tarefas" : "Mostrar documentos e POPs"}
                  </span>
                </label>
              ))}
            </div>
            <div className="flex gap-2 flex-wrap">
              <Button variant="outline" size="sm" className="h-8 text-xs" loading={busy === "generate"} onClick={() => generate()}>
                <KeyRound className="h-3.5 w-3.5 mr-1" /> Gerar novo código
              </Button>
              {clientEmail && (
                <Button variant="outline" size="sm" className="h-8 text-xs" loading={busy === "generate"} onClick={() => generate(true)}>
                  <Mail className="h-3.5 w-3.5 mr-1" /> Enviar por e-mail
                </Button>
              )}
              <Button variant="outline" size="sm" className="h-8 text-xs text-destructive hover:bg-destructive/10" loading={busy === "revoke"} onClick={revoke}>
                <ShieldOff className="h-3.5 w-3.5 mr-1" /> Revogar acesso
              </Button>
            </div>
          </>
        ) : (
          <div className="space-y-2">
            <p className="text-sm text-muted-foreground">
              {status?.exists ? "Acesso revogado — gere um novo código para reativar." : "O cliente ainda não tem acesso ao portal."}
            </p>
            <div className="flex gap-2 flex-wrap">
              <Button variant="gradient" size="sm" className="h-8 text-xs" loading={busy === "generate"} onClick={() => generate()}>
                <KeyRound className="h-3.5 w-3.5 mr-1" /> Gerar acesso
              </Button>
              {clientEmail && (
                <Button variant="outline" size="sm" className="h-8 text-xs" loading={busy === "generate"} onClick={() => generate(true)}>
                  <Mail className="h-3.5 w-3.5 mr-1" /> Gerar e enviar por e-mail
                </Button>
              )}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
