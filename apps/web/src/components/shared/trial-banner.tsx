"use client";

import { useAuth } from "@/stores/auth-store";
import { Button } from "@/components/ui/button";
import { Sparkles, AlertTriangle } from "lucide-react";
import { useRouter } from "next/navigation";

/**
 * Banner permanente do trial de 14 dias:
 *  - trial ativo: "Teste grátis: faltam X dias" + botão "Assinar agora";
 *  - trial encerrado: aviso com CTA de assinatura (sem cobrança automática).
 * Escondido para SUPER_ADMIN (que não participa de trial) e contas de revisão.
 */
export function TrialBanner() {
  const { user, isAuthenticated } = useAuth();
  const router = useRouter();

  if (!isAuthenticated || !user) return null;
  if (user.role === "SUPER_ADMIN") return null;

  const trialEndsAt = user.plan?.trialEndsAt ? new Date(user.plan.trialEndsAt) : null;

  if (trialEndsAt && trialEndsAt.getTime() > Date.now()) {
    const msLeft = trialEndsAt.getTime() - Date.now();
    const daysLeft = Math.ceil(msLeft / 86400000);
    const lastDay = daysLeft <= 1;
    return (
      <div className="bg-emerald-50 border-b border-emerald-200 text-emerald-900 px-4 py-2 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-sm">
        <span className="flex items-center gap-2">
          <Sparkles className="h-4 w-4" />
          <strong>Teste grátis:</strong>{" "}
          {lastDay
            ? msLeft < 86400000
              ? "seu teste termina hoje"
              : "termina amanhã"
            : `faltam ${daysLeft} dias`}{" "}
          · todas as abas liberadas
        </span>
        <Button
          size="sm"
          className="h-7 px-3 text-xs"
          onClick={() => router.push("/subscriptions/plans")}
        >
          Assinar agora
        </Button>
      </div>
    );
  }

  if (user.trialExpired) {
    return (
      <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-sm">
        <span className="flex items-center gap-2">
          <AlertTriangle className="h-4 w-4" />
          <strong>Seu teste grátis terminou.</strong> Seus dados continuam disponíveis para leitura — assine para continuar criando inspeções e relatórios.
        </span>
        <Button
          size="sm"
          className="h-7 px-3 text-xs"
          onClick={() => router.push("/subscriptions/plans")}
        >
          Assinar agora
        </Button>
      </div>
    );
  }

  return null;
}
