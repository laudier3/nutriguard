'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';

type Modelo = 'controle_diario' | 'buffet_frio' | 'controle_temperaturas_preenchida' | 'buffet_frio_preenchido';
type Formato = 'xlsx' | 'pdf' | 'csv';

const NOMES_ARQUIVO: Record<Modelo, string> = {
  controle_diario: 'controle-diario-temperaturas',
  buffet_frio: 'controle-buffet-frio',
  controle_temperaturas_preenchida: 'controle-de-temperaturas-preenchida',
  buffet_frio_preenchido: 'buffet-frio-preenchido',
};

const CONTENT_TYPES: Record<Formato, string> = {
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pdf: 'application/pdf',
  csv: 'text/csv; charset=utf-8',
};

interface ModeloInfo {
  id: Modelo;
  nome: string;
}

interface ArquivoGerado {
  formato: Formato;
  nome: string;
  blob: Blob;
  mime: string;
}

const MODELOS_BASE: ModeloInfo[] = [
  { id: 'controle_diario', nome: 'Controle Diário de Equipamentos' },
  { id: 'buffet_frio', nome: 'Buffet Frio' },
];

const MODELOS_PREENCHIDOS: ModeloInfo[] = [
  { id: 'controle_temperaturas_preenchida', nome: 'Controle de Temperaturas (Preenchida)' },
  { id: 'buffet_frio_preenchido', nome: 'Buffet Frio (Preenchido)' },
];

export default function GeradorPlanilhas() {
  const router = useRouter();
  const logoInputRef = useRef<HTMLInputElement>(null);
  const [nomeEmpresa, setNomeEmpresa] = useState('');
  const [logoBase64, setLogoBase64] = useState<string | undefined>(undefined);
  const [gerando, setGerando] = useState<string | null>(null);
  const [gerados, setGerados] = useState<Record<string, ArquivoGerado>>({});

  // Converte imagem do logo em Base64
  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setLogoBase64(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const removerLogo = () => {
    setLogoBase64(undefined);
    if (logoInputRef.current) logoInputRef.current.value = '';
  };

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
        : `Falha na geração (HTTP ${status}).`;

  // Gera a planilha no formato pedido e devolve o arquivo pronto
  const gerarArquivo = async (modelo: Modelo, formato: Formato): Promise<ArquivoGerado | null> => {
    setGerando(`${modelo}-${formato}`);
    try {
      const response = await fetchComAuth('/api/excel', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('access_token') || ''}`,
        },
        body: JSON.stringify({
          modeloEscolhedo: modelo,
          formato,
          nomeEmpresa,
          logoBase64,
        }),
      });

      if (!response.ok) {
        alert(`Erro ao gerar a planilha. ${dicaDeErro(response.status)}`);
        return null;
      }

      const blob = await response.blob();
      return { formato, nome: nomeArquivo(modelo, formato), blob, mime: CONTENT_TYPES[formato] };
    } catch (err) {
      console.error(err);
      alert('Erro ao gerar a planilha.');
      return null;
    } finally {
      setGerando(null);
    }
  };

  // Nome do download com data e hora — cada geração baixa um arquivo
  // diferente, sem risco de confundir com um PDF antigo de mesmo nome.
  const nomeArquivo = (modelo: Modelo, formato: Formato) => {
    const agora = new Date();
    const dois = (n: number) => String(n).padStart(2, '0');
    const carimbo = `${agora.getFullYear()}${dois(agora.getMonth() + 1)}${dois(agora.getDate())}-${dois(agora.getHours())}${dois(agora.getMinutes())}`;
    return `${NOMES_ARQUIVO[modelo]}-${carimbo}.${formato}`;
  };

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

  // Baixa a planilha no formato escolhido (e guarda para permitir compartilhar)
  const baixar = async (modelo: Modelo, formato: Formato) => {
    const arquivo = await gerarArquivo(modelo, formato);
    if (!arquivo) return;

    baixarBlob(arquivo.blob, arquivo.nome);
    setGerados((prev) => ({ ...prev, [modelo]: arquivo }));
  };

  // Compartilha a planilha JÁ GERADA (WhatsApp/e-mail/etc.) via Web Share API
  const compartilhar = async (modelo: Modelo) => {
    const arquivo = gerados[modelo];
    if (!arquivo) return;

    const file = new File([arquivo.blob], arquivo.nome, { type: arquivo.mime });

    if (typeof navigator.share === 'function' && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: arquivo.nome });
        return;
      } catch (err) {
        if ((err as DOMException)?.name === 'AbortError') return; // usuário cancelou
        console.error(err);
      }
    }

    // Fallback: baixa o arquivo para o usuário compartilhar manualmente
    baixarBlob(arquivo.blob, arquivo.nome);
    alert('Este navegador não suporta compartilhamento direto — o arquivo foi baixado. Envie-o manualmente.');
  };

  const temGeradas = Object.keys(gerados).length > 0;

  const renderModelo = (modelo: ModeloInfo) => {
    const ocupado = gerando !== null;
    const arquivo = gerados[modelo.id];
    return (
      <div
        key={modelo.id}
        className="border border-gray-200 rounded-lg p-4 bg-gray-50 space-y-3"
      >
        <p className="font-semibold text-gray-800">{modelo.nome}</p>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => baixar(modelo.id, 'xlsx')}
            disabled={ocupado}
            className="flex-1 min-w-[90px] bg-emerald-800 text-white py-2 px-3 rounded-md text-sm font-medium hover:bg-emerald-700 transition disabled:opacity-50"
          >
            {gerando === `${modelo.id}-xlsx` ? 'A Gerar...' : '📊 Excel'}
          </button>
          <button
            onClick={() => baixar(modelo.id, 'pdf')}
            disabled={ocupado}
            className="flex-1 min-w-[90px] bg-rose-800 text-white py-2 px-3 rounded-md text-sm font-medium hover:bg-rose-700 transition disabled:opacity-50"
          >
            {gerando === `${modelo.id}-pdf` ? 'A Gerar...' : '📄 PDF'}
          </button>
          <button
            onClick={() => baixar(modelo.id, 'csv')}
            disabled={ocupado}
            className="flex-1 min-w-[90px] bg-sky-800 text-white py-2 px-3 rounded-md text-sm font-medium hover:bg-sky-700 transition disabled:opacity-50"
          >
            {gerando === `${modelo.id}-csv` ? 'A Gerar...' : '📋 CSV'}
          </button>
        </div>

        {/* Compartilhar — só aparece depois que a planilha foi gerada */}
        {arquivo && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-xs text-gray-600 break-all">
              ✔ Gerada: <span className="font-medium">{arquivo.nome}</span>
            </span>
            <button
              onClick={() => compartilhar(modelo.id)}
              disabled={ocupado}
              className="ml-auto bg-blue-900 text-white py-1.5 px-3 rounded-md text-sm font-medium hover:bg-blue-800 transition disabled:opacity-50"
            >
              🔗 Compartilhar
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="p-4 sm:p-6 max-w-3xl mx-auto bg-white text-gray-900 shadow-md rounded-xl space-y-6">
      <h1 className="text-2xl font-bold text-gray-800">Gerar Planilha Exemplo</h1>

      {/* Opções de Personalização */}
      <div className="space-y-4 border-b pb-4">
        <p className="text-sm text-gray-500">
          O logótipo aparece no canto superior direito e o nome da empresa no título de
          todas as planilhas — modelos em branco e preenchidos, em todos os formatos
          (Excel, PDF e CSV).
        </p>
        <div>
          <label className="block text-sm font-medium text-gray-700">
            Nome da Empresa (Opcional)
          </label>
          <input
            type="text"
            placeholder="Nome da sua empresa"
            value={nomeEmpresa}
            onChange={(e) => setNomeEmpresa(e.target.value)}
            className="mt-1 block w-full rounded-md border border-gray-300 bg-white text-gray-900 placeholder:text-gray-400 shadow-sm p-2 focus:outline-none focus:ring-2 focus:ring-emerald-700"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700">
            Logótipo da Empresa (Opcional)
          </label>
          <input
            ref={logoInputRef}
            type="file"
            accept="image/*"
            onChange={handleLogoUpload}
            className="mt-1 block w-full text-sm text-gray-600"
          />
          {logoBase64 && (
            <div className="mt-2 flex items-center gap-3">
              <img
                src={logoBase64}
                alt="Prévia do logótipo"
                className="h-12 w-auto max-w-[180px] object-contain border border-gray-200 rounded-md bg-white p-1"
              />
              <button
                type="button"
                onClick={removerLogo}
                className="text-xs text-red-700 hover:underline"
              >
                Remover logo
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Modelos em branco */}
      <div className="space-y-3">
        <h2 className="text-lg font-semibold text-gray-700">Modelos de Planilha:</h2>
        {MODELOS_BASE.map(renderModelo)}
      </div>

      {/* Planilhas Preenchidas */}
      <div className="space-y-3">
        <h2 className="text-lg font-semibold text-gray-700">Planilhas Preenchidas:</h2>
        {MODELOS_PREENCHIDOS.map(renderModelo)}
      </div>

      {/* Ver Minhas Planilhas — só aparece depois que alguma planilha foi gerada */}
      {temGeradas && (
        <div className="border-t pt-4">
          <button
            onClick={() => router.push('/sheets')}
            className="w-full bg-gray-900 text-white py-3 px-4 rounded-md text-sm font-medium hover:bg-gray-800 transition"
          >
            📂 Ver Minhas Planilhas
          </button>
        </div>
      )}
    </div>
  );
}
