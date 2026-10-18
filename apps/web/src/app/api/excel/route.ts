import { NextRequest } from 'next/server';
import { jwtVerify } from 'jose';

import {
  gerarPlanilhaBuffer,
  gerarPlanilhaCsv,
  gerarPlanilhaPdf,
  type FormatoPlanilha,
} from '@/lib/excelGenerator';
import {
  salvarPlanilha,
  listarPlanilhas,
  baixarPlanilha,
  excluirPlanilha,
  sobrescreverPlanilha,
  sanitizarUsuario,
} from '@/lib/planilhasStorage';

export const runtime = 'nodejs';

const JWT_SECRET =
  process.env.JWT_SECRET || 'nutriguard-dev-jwt-secret-change-in-production';

const MAX_LOGO_BASE64 = 6 * 1024 * 1024; // ~4,5 MB de imagem
const MAX_NOME_EMPRESA = 200;
const MAX_EDICAO_BYTES = 10 * 1024 * 1024; // xlsx editado até 10 MB

function json(body: unknown, status: number) {
  return Response.json(body, { status });
}

// Verifica o token de acesso (HS256, mesmo segredo da API) e devolve o id do usuário.
async function verificarToken(
  request: NextRequest,
): Promise<{ userId: string } | { erro: Response }> {
  const auth = request.headers.get('authorization') || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  if (!token) {
    return { erro: json({ error: 'Token de acesso ausente.' }, 401) };
  }
  try {
    const { payload } = await jwtVerify(token, new TextEncoder().encode(JWT_SECRET));
    const userId = typeof payload.sub === 'string' && payload.sub ? payload.sub : '';
    if (!userId) {
      return { erro: json({ error: 'Token de acesso inválido.' }, 401) };
    }
    return { userId };
  } catch {
    return { erro: json({ error: 'Token de acesso inválido ou expirado.' }, 401) };
  }
}

const MODELOS = [
  'controle_diario',
  'buffet_frio',
  'controle_temperaturas_preenchida',
  'buffet_frio_preenchido',
] as const;

const FORMATOS: FormatoPlanilha[] = ['xlsx', 'csv', 'pdf'];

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

const XLSX_MIME = CONTENT_TYPES.xlsx;

// Gera a planilha e salva no armazenamento do usuário (MinIO).
export async function POST(request: NextRequest) {
  const auth = await verificarToken(request);
  if ('erro' in auth) return auth.erro;
  const { userId } = auth;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Corpo da requisição deve ser JSON.' }, 400);
  }

  const payload = (body ?? {}) as Record<string, unknown>;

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

  const filename = `${NOMES[modeloEscolhedo]}.${formato}`;

  // Salva automaticamente no MinIO para o usuário acessar depois.
  let salvo = false;
  try {
    await salvarPlanilha(userId, buffer, filename, CONTENT_TYPES[formato], modeloEscolhedo);
    salvo = true;
  } catch (err) {
    console.error('Falha ao salvar planilha no armazenamento:', err);
  }

  return new Response(new Uint8Array(buffer), {
    status: 200,
    headers: {
      'Content-Type': CONTENT_TYPES[formato],
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
      'X-Planilha-Salva': salvo ? 'true' : 'false',
    },
  });
}

// GET /api/excel            → lista as planilhas salvas do usuário
// GET /api/excel?key=...    → baixa a planilha salva
export async function GET(request: NextRequest) {
  const auth = await verificarToken(request);
  if ('erro' in auth) return auth.erro;
  const { userId } = auth;

  const url = new URL(request.url);
  const key = url.searchParams.get('key');

  if (key === null || key === '') {
    try {
      const salvas = await listarPlanilhas(userId);
      return json({ planilhas: salvas }, 200);
    } catch (err) {
      console.error('Falha ao listar planilhas:', err);
      return json({ error: 'Falha ao listar as planilhas salvas.' }, 500);
    }
  }

  if (!key.startsWith(`planilhas/${sanitizarUsuario(userId)}/`)) {
    return json({ error: 'Planilha não encontrada.' }, 404);
  }

  const arquivo = await baixarPlanilha(key);
  if (!arquivo) {
    return json({ error: 'Planilha não encontrada.' }, 404);
  }

  return new Response(new Uint8Array(arquivo.buffer), {
    status: 200,
    headers: {
      'Content-Type': arquivo.mime,
      'Content-Disposition': `attachment; filename="${arquivo.nome}"`,
      'Cache-Control': 'no-store',
    },
  });
}

// PUT /api/excel?key=...&nome=...&modelo=...  → sobrescreve a planilha salva (edição no app)
export async function PUT(request: NextRequest) {
  const auth = await verificarToken(request);
  if ('erro' in auth) return auth.erro;
  const { userId } = auth;

  const url = new URL(request.url);
  const key = url.searchParams.get('key') ?? '';
  const nome = url.searchParams.get('nome') ?? 'planilha-editada.xlsx';
  const modelo = url.searchParams.get('modelo') ?? '';

  if (!key.startsWith(`planilhas/${sanitizarUsuario(userId)}/`)) {
    return json({ error: 'Planilha não encontrada.' }, 404);
  }

  const bytes = Buffer.from(await request.arrayBuffer());
  if (bytes.length === 0) {
    return json({ error: 'Conteúdo da planilha vazio.' }, 400);
  }
  if (bytes.length > MAX_EDICAO_BYTES) {
    return json({ error: 'Planilha editada excede o tamanho máximo.' }, 413);
  }

  const ok = await sobrescreverPlanilha(key, bytes, nome, XLSX_MIME, modelo);
  if (!ok) {
    return json({ error: 'Falha ao salvar as alterações.' }, 500);
  }

  return json({ ok: true }, 200);
}

// DELETE /api/excel?key=...  → remove a planilha salva
export async function DELETE(request: NextRequest) {
  const auth = await verificarToken(request);
  if ('erro' in auth) return auth.erro;
  const { userId } = auth;

  const url = new URL(request.url);
  const key = url.searchParams.get('key') ?? '';

  if (!key.startsWith(`planilhas/${sanitizarUsuario(userId)}/`)) {
    return json({ error: 'Planilha não encontrada.' }, 404);
  }

  const ok = await excluirPlanilha(key);
  if (!ok) {
    return json({ error: 'Falha ao remover a planilha.' }, 500);
  }

  return json({ ok: true }, 200);
}
