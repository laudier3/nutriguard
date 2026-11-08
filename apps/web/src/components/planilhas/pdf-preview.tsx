'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Loader2, ZoomIn, ZoomOut, AlertTriangle } from 'lucide-react';

/**
 * Pré-visualização de PDF renderizada com pdf.js em <canvas>.
 *
 * Por que não <iframe src={blobUrl}>: o visualizador nativo do navegador
 * pode não renderizar PDFs via blob: dentro de iframes (depende do navegador
 * e da política do dispositivo) — o canvas do pdf.js funciona em qualquer
 * navegador, sem depender do plugin nativo.
 */
export function PdfPreview({ data }: { data: ArrayBuffer }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const docRef = useRef<any>(null);
  const renderTaskRef = useRef<any>(null);

  const [numPages, setNumPages] = useState(0);
  const [pageNum, setPageNum] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [erro, setErro] = useState<string | null>(null);

  const renderPagina = useCallback(
    async (doc: any, pagina: number, escala: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      renderTaskRef.current?.cancel();
      try {
        const page = await doc.getPage(pagina);
        const base = page.getViewport({ scale: 1 });
        const container = containerRef.current;
        const largura = container?.clientWidth ?? 700;
        // escala = ajuste à largura × zoom do usuário
        const fit = (largura / base.width) * escala;
        const viewport = page.getViewport({ scale: Math.max(0.1, fit) });
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        const task = page.render({ canvasContext: ctx, viewport });
        renderTaskRef.current = task;
        await task.promise;
        renderTaskRef.current = null;
      } catch (err: any) {
        if (err?.name === 'RenderingCancelledException') return;
        console.error('Falha ao renderizar a página do PDF:', err);
        setErro('Não foi possível renderizar a página.');
      }
    },
    [],
  );

  useEffect(() => {
    let ativo = true;
    (async () => {
      try {
        const pdfjs: any = await import('pdfjs-dist');
        pdfjs.GlobalWorkerOptions.workerSrc = new URL(
          'pdfjs-dist/build/pdf.worker.min.mjs',
          import.meta.url,
        ).toString();
        // Cópia do buffer: o pdf.js TRANSFERE o ArrayBuffer para o worker
        // (deixando o original "detached"). Com StrictMode em dev o efeito
        // roda 2x — a segunda execução receberia um buffer já desanexado
        // (DataCloneError) e a prévia não abriria.
        const buffer = data.slice(0);
        const doc = await pdfjs.getDocument({ data: buffer, isEvalSupported: false }).promise;
        if (!ativo) {
          doc.destroy();
          return;
        }
        docRef.current = doc;
        setNumPages(doc.numPages);
        setPageNum(1);
        setErro(null);
      } catch (err) {
        console.error('Falha ao abrir o PDF:', err);
        if (ativo) setErro('Não foi possível abrir o PDF.');
      }
    })();
    return () => {
      ativo = false;
      renderTaskRef.current?.cancel();
      docRef.current?.destroy();
      docRef.current = null;
    };
  }, [data]);

  useEffect(() => {
    if (docRef.current && numPages > 0) {
      renderPagina(docRef.current, pageNum, zoom);
    }
  }, [pageNum, zoom, numPages, renderPagina]);

  if (erro) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 p-8 text-sm text-gray-500">
        <AlertTriangle className="h-5 w-5" />
        <p>{erro}</p>
      </div>
    );
  }

  if (numPages === 0) {
    return (
      <div className="flex items-center justify-center p-8 text-sm text-gray-500">
        <Loader2 className="h-4 w-4 mr-2 animate-spin" /> A carregar o PDF...
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      {/* Barra de navegação */}
      <div className="flex items-center justify-center gap-2 px-3 py-2 border-b border-gray-200 bg-gray-50 rounded-b-xl rounded-t-none">
        <button
          type="button"
          onClick={() => setPageNum((p) => Math.max(1, p - 1))}
          disabled={pageNum <= 1}
          className="p-1.5 rounded-md hover:bg-gray-200 disabled:opacity-40 disabled:hover:bg-transparent transition"
          aria-label="Página anterior"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <span className="text-xs font-medium text-gray-700 tabular-nums">
          {pageNum} / {numPages}
        </span>
        <button
          type="button"
          onClick={() => setPageNum((p) => Math.min(numPages, p + 1))}
          disabled={pageNum >= numPages}
          className="p-1.5 rounded-md hover:bg-gray-200 disabled:opacity-40 disabled:hover:bg-transparent transition"
          aria-label="Próxima página"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
        <span className="w-px h-4 bg-gray-300 mx-1" />
        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(0.5, +(z - 0.25).toFixed(2)))}
          disabled={zoom <= 0.5}
          className="p-1.5 rounded-md hover:bg-gray-200 disabled:opacity-40 disabled:hover:bg-transparent transition"
          aria-label="Diminuir zoom"
        >
          <ZoomOut className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.min(3, +(z + 0.25).toFixed(2)))}
          disabled={zoom >= 3}
          className="p-1.5 rounded-md hover:bg-gray-200 disabled:opacity-40 disabled:hover:bg-transparent transition"
          aria-label="Aumentar zoom"
        >
          <ZoomIn className="h-4 w-4" />
        </button>
      </div>

      {/* Página renderizada */}
      <div ref={containerRef} className="flex-1 min-h-0 overflow-auto bg-gray-200 p-3">
        <canvas ref={canvasRef} className="mx-auto shadow-md rounded-sm bg-white max-w-full" />
      </div>
    </div>
  );
}
