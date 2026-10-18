import { NextRequest } from 'next/server';
import { jwtVerify } from 'jose';

import {
  gerarPlanilhaBuffer,
  gerarPlanilhaCsv,
  gerarPlanilhaPdf,
  type FormatoPlanilha,
} from '@/lib/excelGenerator';

export const runtime = 'nodejs';

const JWT_SECRET =
  process.env.JWT_SECRET || 'nutriguard-dev-jwt-secret-change-in-production';

const MAX_LOGO_BASE64 = 6 * 1024 * 1024; // ~4,5 MB de imagem
const MAX_NOME_EMPRESA = 200;

function json(body: unknown, status: number) {
  return Response.json(body, { status });
}

export async function POST(request: NextRequest) {
  // Autenticação: o token de acesso da API (HS256, mesmo segredo) vale aqui.
  const auth = request.headers.get('authorization') || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  if (!token) {
    return json({ error: 'Token de acesso ausente.' }, 401);
  }
  try {
    await jwtVerify(token, new TextEncoder().encode(JWT_SECRET));
  } catch {
    return json({ error: 'Token de acesso inválido ou expirado.' }, 401);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Corpo da requisição deve ser JSON.' }, 400);
  }

  const payload = (body ?? {}) as Record<string, unknown>;

  const MODELOS = [
    'controle_diario',
    'buffet_frio',
    'controle_temperaturas_preenchida',
    'buffet_frio_preenchido',
  ] as const;

  const FORMATOS: FormatoPlanilha[] = ['xlsx', 'csv', 'pdf'];

  const modeloEscolhedo = (
    payload.modeloEscolhedo === undefined ? 'controle_diario' : payload.modeloEscolhedo
  ) as (typeof MODELOS)[number];
  if (!MODELOS.includes(modeloEscolhedo)) {
    return json(
      {
        error:
          "modeloEscolhedo deve ser 'controle_diario', 'buffet_frio', 'controle_temperaturas_preenchida' ou 'buffet_frio_preenchido'.",
      },
      400
    );
  }

  const formato = (payload.formato === undefined ? 'xlsx' : payload.formato) as FormatoPlanilha;
  if (!FORMATOS.includes(formato)) {
    return json({ error: "formato deve ser 'xlsx', 'csv' ou 'pdf'." }, 400);
  }

  const nomeEmpresa =
    typeof payload.nomeEmpresa === 'string' ? payload.nomeEmpresa : '';
  if (nomeEmpresa.length > MAX_NOME_EMPRESA) {
    return json(
      { error: `nomeEmpresa deve ter no máximo ${MAX_NOME_EMPRESA} caracteres.` },
      400
    );
  }

  const logoBase64 =
    typeof payload.logoBase64 === 'string' ? payload.logoBase64 : undefined;
  if (logoBase64 !== undefined && logoBase64.length > MAX_LOGO_BASE64) {
    return json({ error: 'logoBase64 excede o tamanho máximo permitido.' }, 413);
  }

  const params = { modeloEscolhedo, nomeEmpresa, logoBase64 };
  const buffer =
    formato === 'xlsx'
      ? await gerarPlanilhaBuffer(params)
      : formato === 'csv'
        ? await gerarPlanilhaCsv(params)
        : await gerarPlanilhaPdf(params);

  const NOMES: Record<(typeof MODELOS)[number], string> = {
    controle_diario: 'controle-diario-temperaturas',
    buffet_frio: 'controle-buffet-frio',
    controle_temperaturas_preenchida: 'controle-de-temperaturas-preenchida',
    buffet_frio_preenchido: 'buffet-frio-preenchido',
  };

  const CONTENT_TYPES: Record<FormatoPlanilha, string> = {
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    csv: 'text/csv; charset=utf-8',
    pdf: 'application/pdf',
  };

  const filename = `${NOMES[modeloEscolhedo]}.${formato}`;

  return new Response(new Uint8Array(buffer), {
    status: 200,
    headers: {
      'Content-Type': CONTENT_TYPES[formato],
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
    },
  });
}
