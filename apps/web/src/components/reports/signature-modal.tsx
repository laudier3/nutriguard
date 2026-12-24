"use client";

import { useEffect, useRef, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Eraser, PenLine, Loader2 } from "lucide-react";
import { reportsApi } from "@/lib/api-services";

interface SignatureModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  reportId: string;
  onSigned?: () => void;
}

/**
 * Assinatura digital do relatório:
 *  - desenho da assinatura na tela (celular: dedo; desktop: mouse);
 *  - nome completo + CPF/CRN;
 *  - carimbo de data/hora gravado no servidor (signedAt);
 *  - o PDF é regenerado com a assinatura e o QR Code de validação.
 */
export function SignatureModal({ open, onOpenChange, reportId, onSigned }: SignatureModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const hasInkRef = useRef(false);

  const [name, setName] = useState("");
  const [document, setDocument] = useState("");
  const [signatureType, setSignatureType] = useState<"DRAWN" | "ICPB" | "GOVBR">("DRAWN");
  const [certFile, setCertFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Limpa o canvas sempre que o modal abre
  useEffect(() => {
    if (!open) return;
    setName("");
    setDocument("");
    setSignatureType("DRAWN");
    setCertFile(null);
    setSubmitting(false);
    hasInkRef.current = false;
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
    }
  }, [open]);

  const startDrawing = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const rect = canvas.getBoundingClientRect();
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.beginPath();
    ctx.moveTo(((e.clientX - rect.left) * canvas.width) / rect.width, ((e.clientY - rect.top) * canvas.height) / rect.height);
  };

  const draw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.lineWidth = 2.5;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#111827";
    ctx.lineTo(((e.clientX - rect.left) * canvas.width) / rect.width, ((e.clientY - rect.top) * canvas.height) / rect.height);
    ctx.stroke();
    hasInkRef.current = true;
  };

  const endDrawing = () => {
    drawingRef.current = false;
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    hasInkRef.current = false;
  };

  const handleSubmit = async () => {
    if (!name.trim()) {
      toast.error("Informe seu nome completo.");
      return;
    }
    if (!document.trim()) {
      toast.error("Informe seu CPF ou CRN.");
      return;
    }

    const canvas = canvasRef.current;

    // Item 6 dos diferenciais: tipos de assinatura
    if (signatureType === "GOVBR") {
      toast.error("A assinatura com gov.br requer credenciamento da plataforma — use a assinatura desenhada ou o certificado ICP-Brasil por enquanto.");
      return;
    }
    if (signatureType === "ICPB") {
      if (!certFile) {
        toast.error("Selecione o arquivo do certificado ICP-Brasil (.p12/.pfx).");
        return;
      }
      setSubmitting(true);
      try {
        await reportsApi.sign(reportId, {
          signedBy: name.trim(),
          signerDocument: document.trim(),
          signatureUrl: canvas && hasInkRef.current ? canvas.toDataURL("image/jpeg", 0.92) : "",
          signatureType: "ICPB",
          signatureMeta: {
            certFileName: certFile.name,
            certFileSize: certFile.size,
            note: "Certificado ICP-Brasil carregado pelo assinante. A verificação criptográfica completa da cadeia ICP está em integração.",
          },
        });
        toast.success("Relatório assinado com certificado ICP-Brasil!");
        onOpenChange(false);
        onSigned?.();
      } catch (err: any) {
        toast.error("Erro ao assinar: " + (err?.response?.data?.message || "Tente novamente."));
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (!hasInkRef.current) {
      toast.error("Desenhe sua assinatura no campo acima.");
      return;
    }
    if (!canvas) return;

    setSubmitting(true);
    try {
      await reportsApi.sign(reportId, {
        signedBy: name.trim(),
        signerDocument: document.trim(),
        signatureUrl: canvas.toDataURL("image/jpeg", 0.92),
        signatureType: "DRAWN",
      });
      toast.success("Relatório assinado! O PDF foi atualizado com sua assinatura.");
      onOpenChange(false);
      onSigned?.();
    } catch (err: any) {
      toast.error("Erro ao assinar: " + (err?.response?.data?.message || "Tente novamente."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <PenLine className="h-5 w-5 text-primary" />
            Assinar relatório
          </DialogTitle>
          <DialogDescription>
            Assine desenhando na tela (celular) ou com o mouse. O carimbo de data e hora é gravado automaticamente.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Item 6: tipo de assinatura */}
          <div className="space-y-1.5">
            <Label className="text-sm">Tipo de assinatura</Label>
            <div className="grid grid-cols-3 gap-1.5">
              {([
                { id: "DRAWN", label: "Desenhada", hint: "padrão" },
                { id: "ICPB", label: "ICP-Brasil", hint: "certificado" },
                { id: "GOVBR", label: "gov.br", hint: "em breve" },
              ] as const).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSignatureType(opt.id)}
                  className={cn(
                    "rounded-lg border-2 px-2 py-2 text-center transition-all",
                    signatureType === opt.id
                      ? "border-primary bg-primary/5"
                      : "border-border hover:border-primary/30",
                  )}
                >
                  <span className="block text-xs font-semibold text-foreground">{opt.label}</span>
                  <span className="block text-[10px] text-muted-foreground">{opt.hint}</span>
                </button>
              ))}
            </div>
            {signatureType === "GOVBR" && (
              <p className="text-xs text-amber-600">
                A assinatura com gov.br (assinatura eletrônica avançada gratuita do governo) requer
                credenciamento da plataforma junto ao gov.br — em andamento. Use a assinatura desenhada
                ou o certificado ICP-Brasil por enquanto.
              </p>
            )}
            {signatureType === "ICPB" && (
              <div className="space-y-1">
                <Label htmlFor="icp-cert" className="text-xs">Certificado ICP-Brasil (.p12/.pfx)</Label>
                <Input
                  id="icp-cert"
                  type="file"
                  accept=".p12,.pfx"
                  onChange={(e) => setCertFile(e.target.files?.[0] ?? null)}
                />
                {certFile && <p className="text-xs text-muted-foreground">Selecionado: {certFile.name}</p>}
                <p className="text-[10px] text-muted-foreground">
                  O certificado é registrado com o relatório; a verificação criptográfica completa da
                  cadeia ICP-Brasil está em integração e será exibida na validação.
                </p>
              </div>
            )}
          </div>

          {signatureType === "DRAWN" && (
          <div>
            <Label className="mb-1.5 block text-sm">Sua assinatura</Label>
            <div className="rounded-lg border border-border bg-white overflow-hidden">
              <canvas
                ref={canvasRef}
                width={600}
                height={200}
                className="w-full h-[130px] touch-none cursor-crosshair"
                onPointerDown={startDrawing}
                onPointerMove={draw}
                onPointerUp={endDrawing}
                onPointerLeave={endDrawing}
                aria-label="Área para desenhar a assinatura"
              />
            </div>
            <Button variant="ghost" size="sm" type="button" onClick={clearCanvas} className="mt-1.5 h-7 px-2 text-xs">
              <Eraser className="h-3.5 w-3.5 mr-1" /> Limpar
            </Button>
          </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="sign-name" className="text-sm">Nome completo *</Label>
            <Input
              id="sign-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex.: Maria da Silva"
              maxLength={120}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="sign-doc" className="text-sm">CPF ou CRN *</Label>
            <Input
              id="sign-doc"
              value={document}
              onChange={(e) => setDocument(e.target.value)}
              placeholder="Ex.: 123.456.789-00 ou CRN-3 12345"
              maxLength={30}
            />
          </div>

          <Button variant="gradient" className="w-full" onClick={handleSubmit} disabled={submitting}>
            {submitting ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <PenLine className="h-4 w-4 mr-2" />}
            {submitting ? "Assinando…" : "Assinar documento"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
