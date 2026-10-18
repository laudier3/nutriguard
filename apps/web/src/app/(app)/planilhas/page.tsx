'use client';

import { useState } from 'react';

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

const MODELOS_BASE: ModeloInfo[] = [
  { id: 'controle_diario', nome: 'Controle Diário de Equipamentos' },
  { id: 'buffet_frio', nome: 'Buffet Frio' },
];

const MODELOS_PREENCHIDOS: ModeloInfo[] = [
  { id: 'controle_temperaturas_preenchida', nome: 'Controle de Temperaturas (Preenchida)' },
  { id: 'buffet_frio_preenchido', nome: 'Buffet Frio (Preenchido)' },
];

export default function GeradorPlanilhas() {
  const [nomeEmpresa, setNomeEmpresa] = useState('');
  const [logoBase64, setLogoBase64] = useState<string | undefined>(undefined);
  const [gerando, setGerando] = useState<string | null>(null);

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

  // Gera a planilha no formato pedido e devolve o blob
  const gerarArquivo = async (modelo: Modelo, formato: Formato): Promise<Blob | null> => {
    setGerando(`${modelo}-${formato}`);
    try {
      const response = await fetch('/api/excel', {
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

      if (!response.ok) throw new Error(`Falha ao gerar planilha (${response.status})`);

      return await response.blob();
    } catch (err) {
      console.error(err);
      alert('Erro ao gerar a planilha.');
      return null;
    } finally {
      setGerando(null);
    }
  };

  const nomeArquivo = (modelo: Modelo, formato: Formato) =>
    `${NOMES_ARQUIVO[modelo]}.${formato}`;

  // Baixa a planilha no formato escolhido
  const baixar = async (modelo: Modelo, formato: Formato) => {
    const blob = await gerarArquivo(modelo, formato);
    if (!blob) return;

    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = nomeArquivo(modelo, formato);
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  };

  // Compartilha o arquivo (WhatsApp/e-mail/etc.) via Web Share API;
  // onde o navegador não suporta, baixa o arquivo para envio manual.
  const compartilhar = async (modelo: Modelo) => {
    const blob = await gerarArquivo(modelo, 'xlsx');
    if (!blob) return;

    const arquivo = new File([blob], nomeArquivo(modelo, 'xlsx'), {
      type: CONTENT_TYPES.xlsx,
    });

    if (typeof navigator.share === 'function' && navigator.canShare?.({ files: [arquivo] })) {
      try {
        await navigator.share({ files: [arquivo], title: NOMES_ARQUIVO[modelo] });
        return;
      } catch (err) {
        if ((err as DOMException)?.name === 'AbortError') return; // usuário cancelou
        console.error(err);
      }
    }

    // Fallback: baixa o arquivo para o usuário compartilhar manualmente
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = nomeArquivo(modelo, 'xlsx');
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
    alert('Este navegador não suporta compartilhamento direto — o arquivo foi baixado. Envie-o manualmente.');
  };

  const renderModelo = (modelo: ModeloInfo) => {
    const ocupado = gerando !== null;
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
          <button
            onClick={() => compartilhar(modelo.id)}
            disabled={ocupado}
            className="flex-1 min-w-[90px] bg-blue-900 text-white py-2 px-3 rounded-md text-sm font-medium hover:bg-blue-800 transition disabled:opacity-50"
          >
            {gerando === `${modelo.id}-xlsx` ? 'A Gerar...' : '🔗 Compartilhar'}
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="p-6 max-w-2xl mx-auto bg-white shadow-md rounded-xl space-y-6">
      <h1 className="text-2xl font-bold text-gray-800">Gerar Planilha Pronta</h1>

      {/* Opções de Personalização (modelos em branco) */}
      <div className="space-y-4 border-b pb-4">
        <p className="text-sm text-gray-500">
          O nome da empresa e o logótipo são aplicados apenas aos modelos em branco
          (Controle Diário e Buffet Frio). As planilhas preenchidas seguem o padrão fixo.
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
            className="mt-1 block w-full rounded-md border-gray-300 shadow-sm p-2 border"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700">
            Logótipo da Empresa (Opcional)
          </label>
          <input
            type="file"
            accept="image/*"
            onChange={handleLogoUpload}
            className="mt-1 block w-full text-sm text-gray-500"
          />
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
    </div>
  );
}
