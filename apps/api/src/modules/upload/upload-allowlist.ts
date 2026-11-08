import { BadRequestException } from '@nestjs/common';

// ===================================================================
// Allowlist de uploads (auditoria M3)
//
// Apenas formatos de dados/documento são aceitos. Formatos ATIVOS
// (svg, html, xml, js, wasm, executáveis…) são recusados: mesmo com o
// bucket privado, nunca queremos um arquivo controlado pelo atacante
// servido com content-type "inofensivo" para o navegador de uma vítima.
// ===================================================================

export const ALLOWED_MIME_TYPES = [
  // Imagens raster (sem svg)
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
  // Vídeos leves
  'video/mp4',
  'video/webm',
  'video/quicktime',
  // Documentos e planilhas
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  // Dados e compactação
  'text/csv',
  'text/plain',
  'application/zip',
  'application/x-zip-compressed',
] as const;

export const ALLOWED_EXTENSIONS = [
  'jpg', 'jpeg', 'png', 'webp', 'gif', 'avif',
  'mp4', 'webm', 'mov',
  'pdf', 'doc', 'docx', 'xls', 'xlsx', 'csv', 'txt', 'zip',
] as const;

/** Formatos exibidos inline no navegador; os demais são baixados (attachment). */
const INLINE_MIME_TYPES = new Set<string>([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'application/pdf',
]);

/**
 * Assinaturas mágicas dos formatos onde elas são confiáveis. Impede que um
 * arquivo HTML renomeado para `.png` (com mime `image/png` declarado pelo
 * cliente) seja armazenado como imagem.
 */
const SIGNATURES: Array<{ mime: string; match: (b: Buffer) => boolean }> = [
  {
    mime: 'image/png',
    match: (b) => b.length >= 8 && b[0] === 0x89 && b.toString('ascii', 1, 4) === 'PNG',
  },
  {
    mime: 'image/jpeg',
    match: (b) => b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  },
  {
    mime: 'image/gif',
    match: (b) => b.length >= 6 && b.toString('ascii', 0, 4) === 'GIF8',
  },
  {
    mime: 'image/webp',
    match: (b) =>
      b.length >= 12 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP',
  },
  {
    mime: 'application/pdf',
    match: (b) => b.length >= 5 && b.toString('ascii', 0, 4) === '%PDF',
  },
  {
    mime: 'application/msword',
    match: (b) => b.length >= 8 && b[0] === 0xd0 && b[1] === 0xcf && b[2] === 0x11 && b[3] === 0xe0,
  },
  {
    mime: 'application/zip',
    match: (b) =>
      b.length >= 4 &&
      b[0] === 0x50 &&
      b[1] === 0x4b &&
      (b[2] === 0x03 || b[2] === 0x05 || b[2] === 0x07),
  },
];

export function normalizeMimeType(mimeType?: string | null): string {
  if (!mimeType) return '';
  return mimeType.toLowerCase().split(';')[0].trim();
}

export function isAllowedMimeType(mimeType?: string | null): boolean {
  const base = normalizeMimeType(mimeType);
  return (ALLOWED_MIME_TYPES as readonly string[]).includes(base);
}

export function isAllowedExtension(ext?: string | null): boolean {
  if (!ext) return false;
  return (ALLOWED_EXTENSIONS as readonly string[]).includes(ext.toLowerCase());
}

/** Extrai a extensão (sem ponto, minúscula) do nome original do arquivo. */
export function extractExtension(filename?: string | null): string {
  if (!filename) return '';
  const base = filename.split(/[\\/]/).pop() ?? '';
  const dot = base.lastIndexOf('.');
  if (dot < 0) return '';
  return base.slice(dot + 1).toLowerCase();
}

export function contentDispositionFor(mimeType: string): string | null {
  return INLINE_MIME_TYPES.has(normalizeMimeType(mimeType)) ? 'inline' : 'attachment';
}

/** Nome seguro para o cabeçalho Content-Disposition (sem aspas/controles). */
export function safeOriginalName(filename?: string): string {
  const name = (filename ?? 'arquivo')
    .replace(/[\r\n"\\]/g, '_')
    .replace(/[^\x20-\x7eÀ-ÿ]/g, '_')
    .slice(0, 100);
  return name || 'arquivo';
}

// ===================================================================
// Chaves de objeto (S3/MinIO)
// ===================================================================

/** Rejeita chaves com path traversal, barra inicial/final ou controles. */
export function assertSafeObjectKey(key: string): void {
  if (
    !key ||
    key.length > 1024 ||
    key.includes('..') ||
    key.includes('\\') ||
    key.includes('\0') ||
    key.startsWith('/') ||
    key.endsWith('/') ||
    key.includes('//')
  ) {
    throw new BadRequestException('Chave de arquivo inválida');
  }
}

/** Pasta de upload: um único segmento seguro; o valor do cliente é sugestão. */
export function sanitizeFolder(folder?: string): string {
  const value = (folder ?? 'general').trim();
  if (!/^[a-z0-9][a-z0-9_-]{0,49}$/.test(value)) {
    throw new BadRequestException('Pasta de upload inválida');
  }
  return value;
}

// ===================================================================
// Validação combinada (mime + extensão + assinatura)
// ===================================================================

export function assertAllowedFile(mimeType: string, filename: string, buffer?: Buffer): void {
  if (!isAllowedMimeType(mimeType)) {
    throw new BadRequestException(
      `Tipo de arquivo não permitido: ${normalizeMimeType(mimeType) || 'desconhecido'}. ` +
        'Envie imagens (PNG/JPG/WEBP/GIF/AVIF), vídeos (MP4/WEBM/MOV), PDF, DOC(X), XLS(X), CSV, TXT ou ZIP.',
    );
  }

  const ext = extractExtension(filename);
  if (!isAllowedExtension(ext)) {
    throw new BadRequestException(
      `Extensão não permitida: ${ext ? `.${ext}` : '(sem extensão)'}. ` +
        'Envie imagens, vídeos, PDF, documentos, planilhas, CSV, TXT ou ZIP.',
    );
  }

  if (buffer) {
    const base = normalizeMimeType(mimeType);
    const signature = SIGNATURES.find((s) => s.mime === base);
    if (signature && !signature.match(buffer)) {
      throw new BadRequestException(
        `O conteúdo do arquivo não corresponde ao tipo declarado (${base}). Arquivo recusado.`,
      );
    }
  }
}

// ===================================================================
// Imagens de relatório (JPG/JPEG, PNG e WEBP apenas)
//
// A validação combina mime + extensão + assinatura mágica do conteúdo
// (nunca confiar só no navegador). SVG e outros formatos ativos ficam
// de fora mesmo com mime "image/..." declarado pelo cliente.
// ===================================================================

export const REPORT_IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

export function isAllowedReportImage(mimeType?: string | null): boolean {
  return (REPORT_IMAGE_MIME_TYPES as readonly string[]).includes(normalizeMimeType(mimeType));
}

export function assertAllowedReportImage(
  mimeType: string,
  filename: string,
  buffer?: Buffer,
): void {
  const base = normalizeMimeType(mimeType);
  if (!isAllowedReportImage(base)) {
    throw new BadRequestException(
      `Formato de imagem não permitido: ${base || 'desconhecido'}. ` +
        'Envie imagens JPG/JPEG, PNG ou WEBP.',
    );
  }

  const ext = extractExtension(filename);
  if (!['jpg', 'jpeg', 'png', 'webp'].includes(ext)) {
    throw new BadRequestException(
      `Extensão de imagem não permitida: ${ext ? `.${ext}` : '(sem extensão)'}. ` +
        'Envie imagens .jpg, .jpeg, .png ou .webp.',
    );
  }

  if (buffer) {
    const signature = SIGNATURES.find((s) => s.mime === base);
    if (!signature || !signature.match(buffer)) {
      throw new BadRequestException(
        `O conteúdo do arquivo não corresponde ao tipo declarado (${base}). Arquivo recusado.`,
      );
    }
  }
}
