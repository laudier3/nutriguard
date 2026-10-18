'use client';

import { useState } from 'react';

export default function GeradorPlanilhas() {
  const [nomeEmpresa, setNomeEmpresa] = useState('');
  const [logoBase64, setLogoBase64] = useState<string | undefined>(undefined);
  const [loading, setLoading] = useState(false);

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

  // Função para baixar a planilha escolhida
  const baixarPlanilha = async (
    modelo: 'controle_diario' | 'buffet_frio' | 'controle_temperaturas_fratelli' | 'buffet_frio_preenchido'
  ) => {
    setLoading(true);
    try {
      const response = await fetch('/api/excel', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('access_token') || ''}`,
        },
        body: JSON.stringify({
          modeloEscolhedo: modelo,
          nomeEmpresa,
          logoBase64,
        }),
      });

      if (!response.ok) throw new Error('Falha ao gerar planilha');

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${modelo}_${nomeEmpresa.trim() || 'padrao'}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (err) {
      console.error(err);
      alert('Erro ao gerar a planilha.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="p-6 max-w-2xl mx-auto bg-white shadow-md rounded-xl space-y-6">
      <h1 className="text-2xl font-bold text-gray-800">Gerador de Planilhas Excel</h1>

      {/* Opções de Personalização */}
      <div className="space-y-4 border-b pb-4">
        <div>
          <label className="block text-sm font-medium text-gray-700">
            Nome da Empresa (Opcional)
          </label>
          <input
            type="text"
            placeholder="Ex: Fratelli"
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

      {/* Botões para Escolher e Gerar o Modelo Desejado */}
      <div className="space-y-3">
        <h2 className="text-lg font-semibold text-gray-700">Escolha o Modelo de Planilha:</h2>

        <div className="flex flex-col sm:flex-row gap-4">
          <button
            onClick={() => baixarPlanilha('controle_diario')}
            disabled={loading}
            className="flex-1 bg-blue-900 text-white py-3 px-4 rounded-lg font-medium hover:bg-blue-800 transition shadow disabled:opacity-50"
          >
            {loading ? 'A Gerar...' : '📊 Gerar Modelo: Controle Diário de Equipamentos'}
          </button>

          <button
            onClick={() => baixarPlanilha('buffet_frio')}
            disabled={loading}
            className="flex-1 bg-teal-800 text-white py-3 px-4 rounded-lg font-medium hover:bg-teal-700 transition shadow disabled:opacity-50"
          >
            {loading ? 'A Gerar...' : '🥗 Gerar Modelo: Buffet Frio'}
          </button>
        </div>
      </div>

      {/* Planilhas Preenchidas (Fratelli) — arquivos de referência exatos */}
      <div className="space-y-3">
        <h2 className="text-lg font-semibold text-gray-700">Planilhas Preenchidas (Fratelli):</h2>

        <div className="flex flex-col sm:flex-row gap-4">
          <button
            onClick={() => baixarPlanilha('controle_temperaturas_fratelli')}
            disabled={loading}
            className="flex-1 bg-emerald-900 text-white py-3 px-4 rounded-lg font-medium hover:bg-emerald-800 transition shadow disabled:opacity-50"
          >
            {loading ? 'A Gerar...' : '📊 Controle de Temperaturas - Fratelli (Preenchida)'}
          </button>

          <button
            onClick={() => baixarPlanilha('buffet_frio_preenchido')}
            disabled={loading}
            className="flex-1 bg-rose-900 text-white py-3 px-4 rounded-lg font-medium hover:bg-rose-800 transition shadow disabled:opacity-50"
          >
            {loading ? 'A Gerar...' : '🥗 Buffet Frio - Fratelli (Preenchido)'}
          </button>
        </div>
      </div>
    </div>
  );
}
