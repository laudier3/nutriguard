'use client';

// File Handler (file_handlers no manifest): quando o usuário abre um PDF
// com o NutriGuards instalado, esta página pré-visualiza o arquivo
// LOCALMENTE (Blob em memória + objectURL). O arquivo NUNCA é enviado ao
// servidor — não existe upload automático neste fluxo.
//
// Também aceita seleção manual de PDF (input file) com a mesma política:
// visualização local apenas.

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { FileText, ShieldCheck, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  clearPendingLaunchFile,
  getPendingLaunchFile,
  type PendingLaunchFile,
} from '@/lib/pwa-advanced';

const MAX_PREVIEW_BYTES = 50 * 1024 * 1024;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function FileHandlerPage() {
  const router = useRouter();
  const [file, setFile] = useState<PendingLaunchFile | null>(null);
  const [manualTooBig, setManualTooBig] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  // Arquivo recebido do sistema operacional (Launch Queue)
  useEffect(() => {
    const pending = getPendingLaunchFile();
    if (pending) {
      setFile(pending);
      clearPendingLaunchFile();
    }
  }, []);

  // objectURL apenas para pré-visualização local; revogado ao sair
  const objectUrl = useMemo(
    () => (file ? URL.createObjectURL(file.blob) : null),
    [file],
  );
  useEffect(() => {
    return () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [objectUrl]);

  const handleManualPick = (event: React.ChangeEvent<HTMLInputElement>) => {
    const picked = event.target.files?.[0];
    setManualTooBig(false);
    if (!picked) return;
    const isPdf =
      picked.type === 'application/pdf' || picked.name.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      setManualTooBig(true);
      return;
    }
    if (picked.size > MAX_PREVIEW_BYTES) {
      setManualTooBig(true);
      return;
    }
    setFile({ name: picked.name, size: picked.size, type: picked.type, blob: picked });
    if (inputRef.current) inputRef.current.value = '';
  };

  return (
    <main className="flex min-h-screen flex-col bg-background">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3 md:px-6">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-primary/10">
            <FileText className="h-5 w-5 text-primary" />
          </div>
          <div className="min-w-0">
            <h1 className="text-base font-bold text-foreground truncate">
              {file ? file.name : 'Visualizador local de PDF'}
            </h1>
            <p className="text-xs text-muted-foreground">
              {file ? formatBytes(file.size) : 'Abra um PDF com o NutriGuards para visualizá-lo aqui'}
            </p>
          </div>
        </div>
        <Button
          variant="outline"
          size="sm"
          className="flex-shrink-0"
          onClick={() => router.push('/dashboard')}
        >
          <X className="mr-1.5 h-4 w-4" /> Fechar
        </Button>
      </div>

      {file && objectUrl ? (
        <div className="flex min-h-0 flex-1 flex-col">
          <iframe
            title={file.name}
            src={objectUrl}
            className="w-full flex-1 border-0 bg-muted/30"
            style={{ minHeight: '60vh' }}
          />
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3 md:px-6">
            <p className="flex items-center gap-2 text-xs text-muted-foreground">
              <ShieldCheck className="h-4 w-4 flex-shrink-0 text-success" />
              Visualização local — nada foi enviado ao servidor.
            </p>
            <Button
              variant="outline"
              size="sm"
              className="flex-shrink-0"
              onClick={() => router.push('/dashboard')}
            >
              Ir para o painel
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 py-16 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10">
            <FileText className="h-8 w-8 text-primary" />
          </div>
          <div className="max-w-sm space-y-2">
            <h2 className="text-lg font-bold text-foreground">Nenhum PDF em visualização</h2>
            <p className="text-sm text-muted-foreground">
              Instale o NutriGuards no computador e abra um PDF pelo sistema para
              pré-visualizá-lo aqui — ou escolha um arquivo manualmente. O arquivo
              permanece no seu dispositivo; nada é enviado automaticamente.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <Button variant="gradient" size="sm" onClick={() => inputRef.current?.click()}>
              Escolher PDF do dispositivo
            </Button>
            <Button variant="outline" size="sm" onClick={() => router.push('/dashboard')}>
              Ir para o painel
            </Button>
          </div>
          {manualTooBig && (
            <p className="text-xs text-destructive">
              Selecione um arquivo PDF de até 50 MB.
            </p>
          )}
          <input
            ref={inputRef}
            type="file"
            accept="application/pdf,.pdf"
            className="hidden"
            onChange={handleManualPick}
          />
        </div>
      )}
    </main>
  );
}
