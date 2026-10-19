import {
  S3Client,
  PutObjectCommand,
  ListObjectsV2Command,
  GetObjectCommand,
  DeleteObjectCommand,
  HeadObjectCommand,
} from '@aws-sdk/client-s3';

// Mesmo armazenamento (MinIO) usado pela API — as planilhas ficam sob
// planilhas/<usuário>/<timestamp>-<arquivo> e a chave é validada antes
// de qualquer leitura/remoção para impedir path traversal.
const s3 = new S3Client({
  endpoint: process.env.S3_ENDPOINT || 'http://localhost:9000',
  region: process.env.S3_REGION || 'us-east-1',
  credentials: {
    accessKeyId: process.env.S3_ACCESS_KEY || 'minioadmin',
    secretAccessKey: process.env.S3_SECRET_KEY || 'minioadmin',
  },
  forcePathStyle: true, // compatibilidade MinIO
});

const BUCKET = process.env.S3_BUCKET || 'nutriguard';

const KEY_REGEX = /^planilhas\/[A-Za-z0-9_-]{1,64}\/[A-Za-z0-9._-]{1,200}$/;

// Fonte editável guardada junto de PDFs/CSVs: o xlsx com o mesmo conteúdo,
// usado pelo editor no app. Não aparece na listagem.
const FONTE_SUFIXO = '.fonte.xlsx';

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** Normaliza o id do usuário (sub do JWT) para uso seguro no prefixo da chave. */
export function sanitizarUsuario(raw: unknown): string {
  const s = String(raw ?? 'anonimo').replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 64);
  return s || 'anonimo';
}

/** Aceita apenas chaves no formato planilhas/<usuário>/<arquivo> com caracteres seguros. */
export function validarKey(key: string): boolean {
  return KEY_REGEX.test(key);
}

export interface PlanilhaSalva {
  key: string;
  nome: string;
  modelo: string;
  formato: string;
  tamanho: number;
  criadaEm: string;
}

/** Salva o buffer gerado e devolve a chave do objeto no MinIO. */
export async function salvarPlanilha(
  userId: string,
  buffer: Buffer,
  nome: string,
  mime: string,
  modelo: string,
): Promise<string> {
  const usuario = sanitizarUsuario(userId);
  const nomeSeguro = nome.replace(/[^A-Za-z0-9._-]/g, '_').slice(0, 150);
  const key = `planilhas/${usuario}/${Date.now()}-${nomeSeguro}`;

  await s3.send(
    new PutObjectCommand({
      Bucket: BUCKET,
      Key: key,
      Body: buffer,
      ContentType: mime,
      Metadata: {
        'original-name': encodeURIComponent(nome),
        modelo,
        'criada-em': new Date().toISOString(),
      },
    }),
  );

  return key;
}

/** Lista as planilhas salvas do usuário, da mais recente para a mais antiga. */
export async function listarPlanilhas(userId: string): Promise<PlanilhaSalva[]> {
  const usuario = sanitizarUsuario(userId);
  const result = await s3.send(
    new ListObjectsV2Command({
      Bucket: BUCKET,
      Prefix: `planilhas/${usuario}/`,
    }),
  );

  const objetos = (result.Contents ?? []).filter(
    (obj) =>
      obj.Key &&
      validarKey(obj.Key) &&
      !obj.Key.endsWith(FONTE_SUFIXO), // fontes editáveis ficam ocultas
  );

  // ListObjectsV2 não devolve metadados — busca o nome/modelo via HeadObject.
  const itens = await Promise.all(
    objetos.map(async (obj): Promise<PlanilhaSalva | null> => {
      try {
        const head = await s3.send(
          new HeadObjectCommand({ Bucket: BUCKET, Key: obj.Key! }),
        );
        const meta = head.Metadata ?? {};
        const nome = meta['original-name']
          ? decodeURIComponent(meta['original-name'])
          : (obj.Key!.split('/').pop() ?? 'planilha');
        return {
          key: obj.Key!,
          nome,
          modelo: meta.modelo ?? '',
          formato: nome.split('.').pop() ?? 'xlsx',
          tamanho: obj.Size ?? 0,
          criadaEm: meta['criada-em'] ?? '',
        };
      } catch {
        return null;
      }
    }),
  );

  return itens
    .filter((item): item is PlanilhaSalva => item !== null)
    .sort((a, b) => (a.criadaEm < b.criadaEm ? 1 : -1));
}

/** Baixa o conteúdo de uma planilha salva (ou null se a chave for inválida/inexistente). */
export async function baixarPlanilha(
  key: string,
): Promise<{ buffer: Buffer; nome: string; mime: string } | null> {
  if (!validarKey(key)) return null;
  try {
    const result = await s3.send(new GetObjectCommand({ Bucket: BUCKET, Key: key }));
    const body = await result.Body!.transformToByteArray();
    const meta = result.Metadata ?? {};
    const nome = meta['original-name']
      ? decodeURIComponent(meta['original-name'])
      : (key.split('/').pop() ?? 'planilha');
    return {
      buffer: Buffer.from(body),
      nome,
      mime: result.ContentType ?? 'application/octet-stream',
    };
  } catch {
    return null;
  }
}

/** Remove uma planilha salva. Devolve true se a chave era válida e a remoção ocorreu. */
export async function excluirPlanilha(key: string): Promise<boolean> {
  if (!validarKey(key)) return false;
  try {
    await s3.send(new DeleteObjectCommand({ Bucket: BUCKET, Key: key }));
    // Remove também a fonte editável associada, se existir
    await s3
      .send(new DeleteObjectCommand({ Bucket: BUCKET, Key: `${key}${FONTE_SUFIXO}` }))
      .catch(() => undefined);
    return true;
  } catch {
    return false;
  }
}

/** Guarda o xlsx-fonte de um arquivo gerado (PDF/CSV) para edição no app. */
export async function salvarFontePlanilha(
  userId: string,
  key: string,
  buffer: Buffer,
): Promise<void> {
  const fonteKey = `${key}${FONTE_SUFIXO}`;
  if (!validarKey(fonteKey)) return;
  await s3.send(
    new PutObjectCommand({
      Bucket: BUCKET,
      Key: fonteKey,
      Body: buffer,
      ContentType: XLSX_MIME,
      Metadata: { 'criada-em': new Date().toISOString() },
    }),
  );
}

/** Baixa o xlsx-fonte de um arquivo salvo (ou null se não existir). */
export async function baixarFontePlanilha(
  key: string,
): Promise<{ buffer: Buffer } | null> {
  const fonteKey = `${key}${FONTE_SUFIXO}`;
  if (!validarKey(fonteKey)) return null;
  try {
    const result = await s3.send(new GetObjectCommand({ Bucket: BUCKET, Key: fonteKey }));
    const body = await result.Body!.transformToByteArray();
    return { buffer: Buffer.from(body) };
  } catch {
    return null;
  }
}

/** Devolve o modelo (metadado) de uma planilha salva. */
export async function obterModeloPlanilha(
  key: string,
): Promise<string | null> {
  if (!validarKey(key)) return null;
  try {
    const head = await s3.send(new HeadObjectCommand({ Bucket: BUCKET, Key: key }));
    return head.Metadata?.modelo ?? null;
  } catch {
    return null;
  }
}

/** Sobrescreve o conteúdo de uma planilha salva (edição feita no app). */
export async function sobrescreverPlanilha(
  key: string,
  buffer: Buffer,
  nome: string,
  mime: string,
  modelo: string,
): Promise<boolean> {
  if (!validarKey(key)) return false;
  try {
    await s3.send(
      new PutObjectCommand({
        Bucket: BUCKET,
        Key: key,
        Body: buffer,
        ContentType: mime,
        Metadata: {
          'original-name': encodeURIComponent(nome),
          modelo,
          'criada-em': new Date().toISOString(),
        },
      }),
    );
    return true;
  } catch {
    return false;
  }
}
