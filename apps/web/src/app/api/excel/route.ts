import { NextRequest } from 'next/server';
import { jwtVerify } from 'jose';
import ExcelJS from 'exceljs';

import {
  montarWorkbook,
  csvDeWorkbook,
  gerarPdfDeWorkbook,
  type FormatoPlanilha,
} from '@/lib/excelGenerator';
import {
  salvarPlanilha,
  listarPlanilhas,
  baixarPlanilha,
  excluirPlanilha,
  sobrescreverPlanilha,
  salvarFontePlanilha,
  baixarFontePlanilha,
  obterModeloPlanilha,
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

// Verifica o token de acesso (HS256, mesmo segredo da API) e devolve o id do
// usuário + se o plano é pago (o plano da assinatura vem no JWT de acesso).
async function verificarToken(
  request: NextRequest,
): Promise<{ userId: string; planoPago: boolean } | { erro: Response }> {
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
    const role = typeof payload.role === 'string' ? payload.role : '';
    const planLevel = (payload.plan as { plan?: string } | null | undefined)?.plan;
    const planoPago =
      role === 'SUPER_ADMIN' || (typeof planLevel === 'string' && planLevel !== 'FREE');
    return { userId, planoPago };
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

  // Gerar Planilha Exemplo é exclusivo de planos pagos
  // (ver/editar planilhas já salvas continua disponível no GET/PUT).
  if (!auth.planoPago) {
    return json(
      { error: 'O Gerador de Planilha Exemplo está disponível apenas para planos pagos.' },
      403
    );
  }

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

  // Monta o workbook uma única vez e exporta no formato pedido — o mesmo
  // conteúdo em todos os formatos (xlsx, csv e pdf).
  let salvo = false;
  const filename = `${NOMES[modeloEscolhedo]}.${formato}`;
  let buffer: Buffer;
  try {
    const workbook = await montarWorkbook(params);
    if (formato === 'xlsx') {
      buffer = Buffer.from(await workbook.xlsx.writeBuffer());
    } else if (formato === 'csv') {
      buffer = await csvDeWorkbook(workbook);
    } else {
      buffer = await gerarPdfDeWorkbook(workbook);
    }

    // Salva automaticamente no MinIO para o usuário acessar depois.
    try {
      const key = await salvarPlanilha(userId, buffer, filename, CONTENT_TYPES[formato], modeloEscolhedo);
      // PDFs guardam também o xlsx-fonte (mesmo conteúdo) para edição no app.
      if (formato === 'pdf') {
        const fonte = Buffer.from(await workbook.xlsx.writeBuffer());
        await salvarFontePlanilha(userId, key, fonte).catch((err) =>
          console.error('Falha ao salvar a fonte editável da planilha:', err),
        );
      }
      salvo = true;
    } catch (err) {
      console.error('Falha ao salvar planilha no armazenamento:', err);
    }
  } catch (err) {
    console.error('Falha ao gerar a planilha:', err);
    return json({ error: 'Falha ao gerar a planilha.' }, 500);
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
// GET /api/excel?key=...&fonte=1 → baixa o xlsx-fonte editável (PDF/CSV)
export async function GET(request: NextRequest) {
  const auth = await verificarToken(request);
  if ('erro' in auth) return auth.erro;
  const { userId } = auth;

  const url = new URL(request.url);
  const key = url.searchParams.get('key');
  const fonte = url.searchParams.get('fonte') === '1';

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

  // Fonte editável: xlsx guardado junto do arquivo; se não existir
  // (planilhas antigas), regenera a partir do modelo salvo no metadado.
  if (fonte) {
    const salva = await baixarFontePlanilha(key);
    let fonteBuffer: Buffer | null = salva?.buffer ?? null;
    if (!fonteBuffer) {
      const modelo = await obterModeloPlanilha(key);
      if (modelo && MODELOS.includes(modelo as (typeof MODELOS)[number])) {
        try {
          const workbook = await montarWorkbook({
            modeloEscolhedo: modelo as (typeof MODELOS)[number],
          });
          fonteBuffer = Buffer.from(await workbook.xlsx.writeBuffer());
        } catch (err) {
          console.error('Falha ao regenerar a fonte editável:', err);
        }
      }
    }
    if (!fonteBuffer) {
      return json({ error: 'Fonte editável não encontrada.' }, 404);
    }
    return new Response(new Uint8Array(fonteBuffer), {
      status: 200,
      headers: {
        'Content-Type': XLSX_MIME,
        'Content-Disposition': `attachment; filename="${key.split('/').pop() ?? 'planilha'}.fonte.xlsx"`,
        'Cache-Control': 'no-store',
      },
    });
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
// PUT /api/excel?key=...&formato=pdf          → recebe o xlsx editado e regrava o PDF
export async function PUT(request: NextRequest) {
  const auth = await verificarToken(request);
  if ('erro' in auth) return auth.erro;
  const { userId } = auth;

  const url = new URL(request.url);
  const key = url.searchParams.get('key') ?? '';
  const nome = url.searchParams.get('nome') ?? 'planilha-editada.xlsx';
  const modelo = url.searchParams.get('modelo') ?? '';
  const formato = url.searchParams.get('formato') ?? 'xlsx';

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

  if (formato === 'pdf') {
    // Edição de PDF: o cliente envia o xlsx editado e o PDF é regerado aqui.
    let pdfBuffer: Buffer;
    try {
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(bytes as unknown as ExcelJS.Buffer);
      pdfBuffer = await gerarPdfDeWorkbook(workbook);
    } catch (err) {
      console.error('Falha ao converter a edição para PDF:', err);
      return json({ error: 'O arquivo enviado não é um xlsx válido.' }, 400);
    }
    const ok = await sobrescreverPlanilha(key, pdfBuffer, nome, CONTENT_TYPES.pdf, modelo);
    if (!ok) {
      return json({ error: 'Falha ao salvar as alterações.' }, 500);
    }
    // Mantém a fonte editável em dia para a próxima edição
    await salvarFontePlanilha(userId, key, bytes).catch(() => undefined);
    return json({ ok: true }, 200);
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
