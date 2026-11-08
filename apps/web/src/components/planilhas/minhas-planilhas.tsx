'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { PdfPreview } from './pdf-preview';

interface PlanilhaSalva {
  key: string;
  nome: string;
  modelo: string;
  formato: string;
  tamanho: number;
  criadaEm: string;
}

interface Grade {
  nome: string;
  linhas: number;
  colunas: number;
  valores: string[][]; // texto de cada célula ('' = vazia)
  bloqueadas: Set<string>; // células secundárias de mesclagens ('r,c')
}

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

// Converte referência tipo 'A1' em número de coluna (A=1, B=2, ...)
function colRefParaNumero(ref: string): number {
  let n = 0;
  for (const ch of ref.toUpperCase()) {
    if (ch < 'A' || ch > 'Z') break;
    n = n * 26 + (ch.charCodeAt(0) - 64);
  }
  return n;
}

function linhaDeRef(ref: string): number {
  const m = ref.match(/\d+/);
  return m ? Number(m[0]) : 1;
}

/** Converte um workbook exceljs em grades editáveis (mesclagens bloqueadas). */
function gradesDeWorkbook(workbook: any): Grade[] {
  return workbook.worksheets.map((ws: any) => {
    const dim = ws.dimensions ?? { top: 1, left: 1, bottom: 10, right: 8 };
    const linhas = Math.min(Math.max(dim.bottom, 1), 120);
    const colunas = Math.min(Math.max(dim.right, 1), 20);

    // Células secundárias de mesclagens ficam bloqueadas (só a célula-mestre é editável)
    const bloqueadas = new Set<string>();
    const merges: string[] = ws.model?.merges ?? [];
    merges.forEach((range: string) => {
      const [inicio, fim] = range.split(':');
      const c1 = colRefParaNumero(inicio);
      const r1 = linhaDeRef(inicio);
      const c2 = colRefParaNumero(fim);
      const r2 = linhaDeRef(fim);
      for (let r = r1; r <= r2; r++) {
        for (let c = c1; c <= c2; c++) {
          if (r === r1 && c === c1) continue; // célula-mestre editável
          bloqueadas.add(`${r - 1},${c - 1}`);
        }
      }
    });

    const valores: string[][] = [];
    for (let r = 1; r <= linhas; r++) {
      const linha: string[] = [];
      for (let c = 1; c <= colunas; c++) {
        linha.push(String(ws.getCell(r, c).text ?? ''));
      }
      valores.push(linha);
    }
    return { nome: ws.name, linhas, colunas, valores, bloqueadas };
  });
}

/** Converte o texto CSV salvo em uma grade somente leitura. */
function parsearCsv(texto: string): Grade {
  const linhasTexto = texto.replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim() !== '');
  const valores: string[][] = linhasTexto.map((linha) => {
    const celulas: string[] = [];
    let atual = '';
    let aspas = false;
    for (let i = 0; i < linha.length; i++) {
      const ch = linha[i];
      if (aspas) {
        if (ch === '"' && linha[i + 1] === '"') {
          atual += '"';
          i++;
        } else if (ch === '"') {
          aspas = false;
        } else {
          atual += ch;
        }
      } else if (ch === '"') {
        aspas = true;
      } else if (ch === ';') {
        celulas.push(atual);
        atual = '';
      } else {
        atual += ch;
      }
    }
    celulas.push(atual);
    return celulas;
  });

  const colunas = Math.min(Math.max(...valores.map((l) => l.length), 1), 20);
  const linhas = Math.min(valores.length, 120);
  const grade = valores.slice(0, linhas).map((l) => {
    while (l.length < colunas) l.push('');
    return l.slice(0, colunas);
  });

  return { nome: 'CSV', linhas, colunas, valores: grade, bloqueadas: new Set<string>() };
}

/**
 * Planilhas geradas em "Gerar Planilha Exemplo" e salvas no armazenamento:
 * lista, visualização (pdf/xlsx/csv), edição (xlsx e pdf) e exclusão.
 */
export function MinhasPlanilhas() {
  const [salvas, setSalvas] = useState<PlanilhaSalva[]>([]);
  const [carregandoSalvas, setCarregandoSalvas] = useState(false);

  // ── Editor (xlsx e pdf — o pdf edita pelo xlsx-fonte e é regerado) ──
  const [editor, setEditor] = useState<{ key: string; nome: string; modelo: string; formato: string } | null>(null);
  const [grades, setGrades] = useState<Grade[]>([]);
  const [abaAtiva, setAbaAtiva] = useState(0);
  const [carregandoEditor, setCarregandoEditor] = useState(false);
  const [salvandoEditor, setSalvandoEditor] = useState(false);
  const workbookRef = useRef<any>(null);

  // ── Visualização ──
  const [visualizando, setVisualizando] = useState<{ key: string; nome: string; formato: string } | null>(null);
  const [urlPreview, setUrlPreview] = useState<string | null>(null);
  const [pdfBuffer, setPdfBuffer] = useState<ArrayBuffer | null>(null);
  const [gradePreview, setGradePreview] = useState<Grade[]>([]);
  const [abaPreview, setAbaPreview] = useState(0);
  const [carregandoPreview, setCarregandoPreview] = useState(false);

  // Renova o token de acesso (mesmo fluxo do interceptor da API): o refresh
  // token viaja em cookie httpOnly; o corpo envia o valor legado do localStorage
  // apenas como fallback para contas antigas.
  const renovarToken = async (): Promise<string | null> => {
    const refreshToken = localStorage.getItem('refresh_token');
    const base = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
    try {
      const res = await fetch(`${base}/api/v1/auth/refresh-token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: refreshToken ? JSON.stringify({ refreshToken }) : '{}',
      });
      if (!res.ok) return null;
      const data = await res.json();
      if (typeof data?.accessToken === 'string') {
        localStorage.setItem('access_token', data.accessToken);
        if (data?.user) {
          localStorage.setItem('user_data', JSON.stringify(data.user));
          window.dispatchEvent(new CustomEvent('auth:user-refreshed', { detail: data.user }));
        }
        return data.accessToken;
      }
    } catch {
      // segue sem renovar
    }
    return null;
  };

  // fetch autenticado com renovação automática em 401
  const fetchComAuth = async (url: string, init: RequestInit): Promise<Response> => {
    let response = await fetch(url, init);
    if (response.status === 401) {
      const novoToken = await renovarToken();
      if (novoToken) {
        const headers = new Headers(init.headers);
        headers.set('Authorization', `Bearer ${novoToken}`);
        response = await fetch(url, { ...init, headers });
      }
    }
    return response;
  };

  const dicaDeErro = (status: number): string =>
    status === 401
      ? 'Sessão expirada — entre novamente na sua conta.'
      : status === 413
        ? 'O arquivo é grande demais.'
        : `Falha na operação (HTTP ${status}).`;

  const carregarSalvas = useCallback(async () => {
    setCarregandoSalvas(true);
    try {
      const response = await fetchComAuth('/api/excel', {
        headers: { Authorization: `Bearer ${localStorage.getItem('access_token') || ''}` },
      });
      if (!response.ok) {
        console.error('Falha ao listar planilhas salvas:', response.status);
        return;
      }
      const data = await response.json();
      setSalvas(Array.isArray(data?.planilhas) ? data.planilhas : []);
    } catch (err) {
      console.error('Falha ao listar planilhas salvas:', err);
    } finally {
      setCarregandoSalvas(false);
    }
  }, []);

  useEffect(() => {
    carregarSalvas();
  }, [carregarSalvas]);

  const baixarBlob = (blob: Blob, nome: string) => {
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = nome;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  };

  const baixarSalva = async (item: PlanilhaSalva) => {
    try {
      const response = await fetchComAuth(`/api/excel?key=${encodeURIComponent(item.key)}`, {
        headers: { Authorization: `Bearer ${localStorage.getItem('access_token') || ''}` },
      });
      if (!response.ok) {
        alert(`Erro ao baixar a planilha. ${dicaDeErro(response.status)}`);
        return;
      }
      const blob = await response.blob();
      baixarBlob(blob, item.nome);
    } catch (err) {
      console.error(err);
      alert('Erro ao baixar a planilha.');
    }
  };

  const excluirSalva = async (item: PlanilhaSalva) => {
    if (!confirm(`Remover a planilha "${item.nome}"?`)) return;
    try {
      const response = await fetchComAuth(`/api/excel?key=${encodeURIComponent(item.key)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${localStorage.getItem('access_token') || ''}` },
      });
      if (!response.ok) {
        alert(`Erro ao remover a planilha. ${dicaDeErro(response.status)}`);
        return;
      }
      carregarSalvas();
    } catch (err) {
      console.error(err);
      alert('Erro ao remover a planilha.');
    }
  };

  // ── Visualização (abrir e ver como está) ──

  const abrirVisualizacao = async (item: PlanilhaSalva) => {
    setVisualizando({ key: item.key, nome: item.nome, formato: item.formato });
    setCarregandoPreview(true);
    setPdfBuffer(null);
    try {
      const response = await fetchComAuth(`/api/excel?key=${encodeURIComponent(item.key)}`, {
        headers: { Authorization: `Bearer ${localStorage.getItem('access_token') || ''}` },
      });
      if (!response.ok) {
        alert(`Erro ao abrir a planilha. ${dicaDeErro(response.status)}`);
        setVisualizando(null);
        return;
      }

      if (item.formato === 'pdf') {
        const blob = await response.blob();
        // O canvas (pdf.js) é a prévia confiável; o blob fica para o
        // botão "Abrir em nova aba".
        setUrlPreview(window.URL.createObjectURL(blob));
        setPdfBuffer(await blob.arrayBuffer());
      } else if (item.formato === 'xlsx') {
        const arrayBuffer = await response.arrayBuffer();
        const mod: any = await import('exceljs');
        const ExcelJS = mod.default ?? mod;
        const workbook = new ExcelJS.Workbook();
        await workbook.xlsx.load(arrayBuffer);
        setGradePreview(gradesDeWorkbook(workbook));
      } else {
        const texto = await response.text();
        setGradePreview([parsearCsv(texto)]);
      }
      setAbaPreview(0);
    } catch (err) {
      console.error(err);
      alert('Erro ao abrir a planilha.');
      setVisualizando(null);
    } finally {
      setCarregandoPreview(false);
    }
  };

  const fecharVisualizacao = () => {
    if (urlPreview) window.URL.revokeObjectURL(urlPreview);
    setVisualizando(null);
    setUrlPreview(null);
    setPdfBuffer(null);
    setGradePreview([]);
    setAbaPreview(0);
  };

  // ── Editor no app (xlsx direto; pdf via xlsx-fonte, preserva formatação) ──

  const abrirEditor = async (item: PlanilhaSalva) => {
    setEditor({ key: item.key, nome: item.nome, modelo: item.modelo, formato: item.formato });
    setCarregandoEditor(true);
    try {
      // Para PDF o servidor devolve o xlsx-fonte (mesmo conteúdo), que é
      // regerado como PDF ao salvar. Para XLSX o próprio arquivo é a fonte.
      const url =
        item.formato === 'pdf'
          ? `/api/excel?key=${encodeURIComponent(item.key)}&fonte=1`
          : `/api/excel?key=${encodeURIComponent(item.key)}`;
      const response = await fetchComAuth(url, {
        headers: { Authorization: `Bearer ${localStorage.getItem('access_token') || ''}` },
      });
      if (!response.ok) {
        alert(`Erro ao abrir a planilha. ${dicaDeErro(response.status)}`);
        setEditor(null);
        return;
      }
      const arrayBuffer = await response.arrayBuffer();

      const mod: any = await import('exceljs');
      const ExcelJS = mod.default ?? mod;
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(arrayBuffer);
      workbookRef.current = workbook;

      setGrades(gradesDeWorkbook(workbook));
      setAbaAtiva(0);
    } catch (err) {
      console.error(err);
      alert('Erro ao abrir a planilha para edição.');
      setEditor(null);
    } finally {
      setCarregandoEditor(false);
    }
  };

  const fecharEditor = () => {
    setEditor(null);
    setGrades([]);
    setAbaAtiva(0);
    workbookRef.current = null;
  };

  const alterarCelula = (r: number, c: number, valor: string) => {
    setGrades((prev) =>
      prev.map((grade, gi) => {
        if (gi !== abaAtiva) return grade;
        const valores = grade.valores.map((linha, ri) =>
          ri === r ? linha.map((v, ci) => (ci === c ? valor : v)) : linha
        );
        return { ...grade, valores };
      })
    );
  };

  const salvarEditor = async () => {
    if (!editor || !workbookRef.current) return;
    setSalvandoEditor(true);
    try {
      const workbook = workbookRef.current;

      grades.forEach((grade, gi) => {
        const ws = workbook.worksheets[gi];
        if (!ws) return;
        for (let r = 0; r < grade.linhas; r++) {
          for (let c = 0; c < grade.colunas; c++) {
            if (grade.bloqueadas.has(`${r},${c}`)) continue;
            const valor = grade.valores[r][c];
            ws.getCell(r + 1, c + 1).value = valor === '' ? null : valor;
          }
        }
      });

      const saida = await workbook.xlsx.writeBuffer();
      // PDF: envia o xlsx editado e o servidor regera o PDF com o mesmo conteúdo.
      const sufixo = editor.formato === 'pdf' ? '&formato=pdf' : '';
      const response = await fetchComAuth(
        `/api/excel?key=${encodeURIComponent(editor.key)}&nome=${encodeURIComponent(editor.nome)}&modelo=${encodeURIComponent(editor.modelo)}${sufixo}`,
        {
          method: 'PUT',
          headers: {
            'Content-Type': XLSX_MIME,
            Authorization: `Bearer ${localStorage.getItem('access_token') || ''}`,
          },
          body: new Blob([saida as BlobPart]),
        },
      );

      if (!response.ok) {
        alert(`Erro ao salvar as alterações. ${dicaDeErro(response.status)}`);
        return;
      }

      fecharEditor();
      carregarSalvas();
      alert(
        editor.formato === 'pdf'
          ? 'Alterações salvas — o PDF foi atualizado.'
          : 'Alterações salvas com sucesso.',
      );
    } catch (err) {
      console.error(err);
      alert('Erro ao salvar as alterações.');
    } finally {
      setSalvandoEditor(false);
    }
  };

  const formatarData = (iso: string) => {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
  };

  const formatarTamanho = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    return `${(bytes / 1024).toFixed(1)} KB`;
  };

  const iconeFormato = (formato: string) =>
    formato === 'pdf' ? '📄' : formato === 'csv' ? '📋' : '📊';

  return (
    <Card>
      <CardContent className="p-4 space-y-3">
        <h2 className="text-lg font-semibold text-foreground">Minhas Planilhas Salvas</h2>
        <p className="text-sm text-muted-foreground">
          Toda planilha gerada em “Gerar Planilha Exemplo” fica guardada aqui — abra para
          ver como está, edite (Excel e PDF) ou baixe quando quiser.
        </p>

        {carregandoSalvas ? (
          <div className="space-y-2">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        ) : salvas.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Nenhuma planilha salva ainda. Gere uma planilha em “Gerar Planilha Exemplo” e ela aparecerá aqui.
          </p>
        ) : (
          <ul className="space-y-2">
            {salvas.map((item) => (
              <li
                key={item.key}
                className="flex flex-col gap-2 border border-border rounded-lg p-3 sm:flex-row sm:items-center"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-foreground break-all">
                    {iconeFormato(item.formato)} {item.nome}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {item.formato.toUpperCase()} · {formatarTamanho(item.tamanho)} ·{' '}
                    {formatarData(item.criadaEm)}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="flex-1 sm:flex-none"
                    onClick={() => baixarSalva(item)}
                  >
                    📥 Baixar
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="flex-1 sm:flex-none"
                    onClick={() => abrirVisualizacao(item)}
                  >
                    👁️ Ver
                  </Button>
                  {(item.formato === 'xlsx' || item.formato === 'pdf') && (
                    <Button
                      variant="secondary"
                      size="sm"
                      className="flex-1 sm:flex-none"
                      onClick={() => abrirEditor(item)}
                    >
                      ✏️ Editar
                    </Button>
                  )}
                  <Button
                    variant="destructive"
                    size="sm"
                    className="flex-1 sm:flex-none"
                    onClick={() => excluirSalva(item)}
                  >
                    🗑️ Excluir
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>

      {/* ── Visualização da planilha salva ─────────────────────────── */}
      {visualizando && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-2 sm:p-4">
          <div className="bg-white text-gray-900 rounded-xl shadow-2xl w-full max-w-5xl max-h-[92vh] sm:max-h-[90vh] flex flex-col">
            <div className="flex flex-wrap items-center gap-2 p-3 sm:p-4 border-b border-gray-200">
              <h3 className="text-base sm:text-lg font-bold text-gray-800 flex-1 break-all min-w-0">
                👁️ {visualizando.nome}
              </h3>
              {urlPreview && (
                <Button size="sm" onClick={() => window.open(urlPreview, '_blank')}>
                  Abrir em nova aba
                </Button>
              )}
              <button
                onClick={fecharVisualizacao}
                className="bg-gray-200 text-gray-800 py-2 px-4 rounded-md text-sm font-medium hover:bg-gray-300 transition"
              >
                Fechar
              </button>
            </div>

            {carregandoPreview ? (
              <p className="p-6 text-sm text-gray-500">A carregar a planilha...</p>
            ) : pdfBuffer ? (
              <div className="h-[min(62vh,calc(92vh_-_90px))] flex flex-col rounded-b-xl overflow-hidden">
                <PdfPreview data={pdfBuffer} />
              </div>
            ) : (
              <div className="flex-1 overflow-auto p-3 sm:p-4">
                {gradePreview.length > 1 && (
                  <div className="flex gap-2 pb-3 flex-wrap">
                    {gradePreview.map((grade, gi) => (
                      <button
                        key={grade.nome}
                        onClick={() => setAbaPreview(gi)}
                        className={`px-3 py-1.5 rounded-t-md text-sm font-medium transition ${
                          gi === abaPreview
                            ? 'bg-emerald-800 text-white'
                            : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                        }`}
                      >
                        {grade.nome}
                      </button>
                    ))}
                  </div>
                )}
                {gradePreview[abaPreview] && (
                  <div className="overflow-auto">
                    <table className="border-collapse">
                      <tbody>
                        {gradePreview[abaPreview].valores.map((linha, r) => (
                          <tr key={r}>
                            {linha.map((valor, c) => (
                              <td
                                key={c}
                                className={cn(
                                  'border border-gray-300 px-1.5 py-0.5 text-xs text-gray-900 min-w-20 max-w-56 whitespace-pre-wrap',
                                  gradePreview[abaPreview].bloqueadas.has(`${r},${c}`) && 'bg-gray-100',
                                )}
                              >
                                {valor}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Editor da planilha salva ───────────────────────────────── */}
      {editor && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-2 sm:p-4">
          <div className="bg-white text-gray-900 rounded-xl shadow-2xl w-full max-w-5xl max-h-[92vh] sm:max-h-[90vh] flex flex-col">
            <div className="flex flex-wrap items-center gap-2 p-3 sm:p-4 border-b border-gray-200">
              <h3 className="text-base sm:text-lg font-bold text-gray-800 flex-1 break-all min-w-0">
                ✏️ Editando: {editor.nome}
              </h3>
              <Button size="sm" onClick={salvarEditor} loading={salvandoEditor}>
                💾 Salvar alterações
              </Button>
              <button
                onClick={fecharEditor}
                disabled={salvandoEditor}
                className="bg-gray-200 text-gray-800 py-2 px-4 rounded-md text-sm font-medium hover:bg-gray-300 transition disabled:opacity-50"
              >
                Cancelar
              </button>
            </div>

            {editor.formato === 'pdf' && (
              <p className="px-3 sm:px-4 pt-2 text-xs text-gray-500">
                Ao salvar, o PDF é regerado com o conteúdo editado (uma página por aba).
              </p>
            )}

            {carregandoEditor ? (
              <p className="p-6 text-sm text-gray-500">A carregar a planilha...</p>
            ) : (
              <>
                {grades.length > 1 && (
                  <div className="flex gap-2 px-3 sm:px-4 pt-3 flex-wrap">
                    {grades.map((grade, gi) => (
                      <button
                        key={grade.nome}
                        onClick={() => setAbaAtiva(gi)}
                        className={`px-3 py-1.5 rounded-t-md text-sm font-medium transition ${
                          gi === abaAtiva
                            ? 'bg-emerald-800 text-white'
                            : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                        }`}
                      >
                        {grade.nome}
                      </button>
                    ))}
                  </div>
                )}

                <div className="overflow-auto p-3 sm:p-4">
                  {grades[abaAtiva] && (
                    <table className="border-collapse">
                      <tbody>
                        {grades[abaAtiva].valores.map((linha, r) => (
                          <tr key={r}>
                            {linha.map((valor, c) => {
                              const bloqueada = grades[abaAtiva].bloqueadas.has(`${r},${c}`);
                              return (
                                <td key={c} className="p-0 border border-gray-300">
                                  {bloqueada ? (
                                    <div className="w-28 h-7 bg-gray-100" />
                                  ) : (
                                    <input
                                      type="text"
                                      value={valor}
                                      onChange={(e) => alterarCelula(r, c, e.target.value)}
                                      className="w-28 h-7 px-1 text-xs text-gray-900 bg-white border-0 focus:outline-none focus:ring-2 focus:ring-inset focus:ring-emerald-700"
                                    />
                                  )}
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </Card>
  );
}
