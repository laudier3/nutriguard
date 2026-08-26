'use client';

// ============================================================
// Tabela nutricional novo formato (RDC 429/2020 + IN 75/2020)
// e rotulagem frontal (lupa "ALTO EM") — RDC 429/2020 Anexo XVII
// ============================================================

import { Search } from 'lucide-react';

// Valores diários de referência (RDC 429/2020 Anexo II)
export const VD_REFERENCE: Record<string, { value: number; unit: string }> = {
  calories:    { value: 2000, unit: 'kcal' },
  carbs:       { value: 300,  unit: 'g' },
  protein:     { value: 50,   unit: 'g' },
  totalFat:    { value: 65,   unit: 'g' },
  saturatedFat:{ value: 20,   unit: 'g' },
  transFat:    { value: 2,    unit: 'g' },
  fiber:       { value: 25,   unit: 'g' },
  addedSugar:  { value: 50,   unit: 'g' },
  sodium:      { value: 2000, unit: 'mg' },
};

// Limiares da rotulagem frontal por 100 g (sólidos) / 100 ml (líquidos)
const LUPA_THRESHOLDS: Record<string, { solid: number; liquid: number }> = {
  addedSugar:   { solid: 15,  liquid: 7.5 },
  saturatedFat: { solid: 6,   liquid: 3 },
  sodium:       { solid: 600, liquid: 300 },
};

export type FrontalWarning = { key: string; label: string };

export function isLiquidLabel(netUnit?: string | null): boolean {
  return !!netUnit && ['ml', 'L'].includes(netUnit);
}

export function getFrontalWarnings(info: any, isLiquid: boolean): FrontalWarning[] {
  if (!info) return [];
  const warnings: FrontalWarning[] = [];
  for (const [key, cfg] of Object.entries({
    addedSugar: 'AÇÚCAR ADICIONADO',
    saturatedFat: 'GORDURA SATURADA',
    sodium: 'SÓDIO',
  })) {
    const value = Number(info[key]);
    if (value == null || isNaN(value)) continue;
    const limit = isLiquid ? LUPA_THRESHOLDS[key].liquid : LUPA_THRESHOLDS[key].solid;
    if (value >= limit) warnings.push({ key, label: cfg });
  }
  return warnings;
}

// Formatação de valores (IN 75): g com 1 casa, mg/kcal inteiros
function fmt(value: any, unit: 'g' | 'mg' | 'kcal' | 'kJ'): string {
  const n = Number(value);
  if (value == null || isNaN(n)) return '—';
  if (unit === 'mg' || unit === 'kcal' || unit === 'kJ') return String(Math.round(n));
  return String(Math.round(n * 10) / 10);
}

function pctVD(value: any, vd: number): string {
  const n = Number(value);
  if (value == null || isNaN(n)) return '—';
  const pct = (n / vd) * 100;
  if (pct < 1) return '<1';
  return String(Math.round(pct));
}

// Todas as linhas de nutrientes com valor zero/nulo → frase da IN 75
function isInsignificant(info: any): boolean {
  const fields = ['calories', 'carbs', 'sugar', 'addedSugar', 'protein', 'totalFat', 'saturatedFat', 'transFat', 'fiber', 'sodium'];
  return fields.every((f) => Number(info[f]) === 0 || info[f] == null);
}

export function NutritionalTable({ info, portionWeight, netWeight, netUnit }: {
  info: any;
  portionWeight?: number | null;
  netWeight?: number | null;
  netUnit?: string | null;
}) {
  if (!info) return null;

  // Sem quantidades significativas (IN 75): frase no lugar da tabela
  if (isInsignificant(info)) {
    return (
      <div className="border-2 border-black bg-white p-3 text-left" style={{ fontFamily: 'Helvetica, Arial, sans-serif' }}>
        <p className="text-xs font-extrabold text-black uppercase tracking-wide">Informação Nutricional</p>
        <p className="text-[11px] text-black mt-1">
          Não contém quantidade significativa de valor energético, carboidratos, açúcares totais, açúcares adicionados, proteínas, gorduras totais, gorduras saturadas, gorduras trans, fibra alimentar e sódio.
        </p>
      </div>
    );
  }

  const serving = portionWeight || 100; // g por porção
  const servingsPerPackage = netWeight != null && serving > 0 ? Math.max(1, Math.round(netWeight / serving)) : null;

  const rows: { label: string; key: string; unit: 'g' | 'mg' | 'kcal' | 'kJ'; indent?: boolean; noVD?: boolean }[] = [
    { label: 'Valor energético (kcal)', key: 'calories', unit: 'kcal' },
    { label: 'Valor energético (kJ)', key: 'calories', unit: 'kJ' },
    { label: 'Carboidratos', key: 'carbs', unit: 'g' },
    { label: 'Açúcares totais', key: 'sugar', unit: 'g', indent: true, noVD: true },
    { label: 'Açúcares adicionados', key: 'addedSugar', unit: 'g', indent: true },
    { label: 'Proteínas', key: 'protein', unit: 'g' },
    { label: 'Gorduras totais', key: 'totalFat', unit: 'g' },
    { label: 'Gorduras saturadas', key: 'saturatedFat', unit: 'g', indent: true },
    { label: 'Gorduras trans', key: 'transFat', unit: 'g', indent: true },
    { label: 'Fibra alimentar', key: 'fiber', unit: 'g' },
    { label: 'Sódio', key: 'sodium', unit: 'mg' },
  ];

  const per100 = (row: any) => row.unit === 'kJ' ? Number(info.calories || 0) * 4.184 : Number(info[row.key]);
  const perServing = (row: any) => (per100(row) * serving) / 100;
  const vdFor = (row: any) => (row.noVD || row.unit === 'kJ' ? null : VD_REFERENCE[row.key]);

  const td = 'border-black text-black px-1.5 py-0.5';
  const th = 'border-black text-black font-bold px-1.5 py-0.5 text-[10px] uppercase';

  return (
    <div className="bg-white p-1" style={{ fontFamily: 'Helvetica, Arial, sans-serif' }}>
      <p className="text-[11px] font-extrabold text-black text-left">INFORMAÇÃO NUTRICIONAL</p>
      <p className="text-[9px] text-black text-left mb-1">
        {servingsPerPackage != null && <>Porções por embalagem: {servingsPerPackage} &nbsp;·&nbsp; </>}
        Porção: {serving} {netUnit && isLiquidLabel(netUnit) ? 'ml' : 'g'}
      </p>
      <table className="w-full border-collapse">
        <thead>
          <tr>
            <th className={th} style={{ textAlign: 'left', width: '50%' }} />
            <th className={th} style={{ textAlign: 'center' }}>100 {netUnit && isLiquidLabel(netUnit) ? 'ml' : 'g'}</th>
            <th className={th} style={{ textAlign: 'center' }}>{serving} {netUnit && isLiquidLabel(netUnit) ? 'ml' : 'g'}</th>
            <th className={th} style={{ textAlign: 'center' }}>% VD*</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const vd = vdFor(row);
            return (
              <tr key={row.label}>
                <td className={td} style={{ textAlign: 'left', fontSize: 10, paddingLeft: row.indent ? 14 : 6, borderTop: '1px solid black', fontWeight: row.indent ? 400 : 700 }}>
                  {row.label}
                </td>
                <td className={td} style={{ textAlign: 'center', fontSize: 10, borderTop: '1px solid black' }}>{fmt(per100(row), row.unit)}</td>
                <td className={td} style={{ textAlign: 'center', fontSize: 10, borderTop: '1px solid black' }}>{fmt(perServing(row), row.unit)}</td>
                <td className={td} style={{ textAlign: 'center', fontSize: 10, borderTop: '1px solid black' }}>
                  {vd ? pctVD(perServing(row), vd.value) : '—'}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="text-[7.5px] text-black text-left mt-1 leading-tight">
        *% VD: Valores diários de referência com base em uma dieta de 2.000 kcal ou 8.400 kJ. Seus valores diários podem ser maiores ou menores dependendo de suas necessidades energéticas.
      </p>
    </div>
  );
}

// Rotulagem frontal — lupa preta e branca (RDC 429/2020 Anexo XVII)
export function LupaAltoEm({ warnings }: { warnings: FrontalWarning[] }) {
  if (!warnings.length) return null;
  return (
    <div className="space-y-1.5">
      {warnings.map((w) => (
        <div
          key={w.key}
          className="flex items-center gap-2 bg-white border-2 border-black rounded-md px-3 py-1.5"
          style={{ fontFamily: 'Helvetica, Arial, sans-serif' }}
        >
          <Search className="h-5 w-5 text-black flex-shrink-0" strokeWidth={3} />
          <div className="leading-tight">
            <p className="text-[8px] font-bold uppercase tracking-widest text-black">Alto em</p>
            <p className="text-[12px] font-extrabold uppercase leading-none text-black">{w.label}</p>
          </div>
        </div>
      ))}
    </div>
  );
}
