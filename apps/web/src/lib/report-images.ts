// ===================================================================
// Validação de imagens de relatório NO CLIENTE (a validação real,
// incluindo assinatura mágica do conteúdo, acontece no backend —
// aqui é só a primeira barreira, com mensagens claras).
// ===================================================================

export const REPORT_IMAGE_MAX_SIZE_MB = (() => {
  const raw = Number(process.env.NEXT_PUBLIC_REPORT_IMAGE_MAX_SIZE_MB);
  return Number.isFinite(raw) && raw > 0 ? raw : 10;
})();

export const REPORT_IMAGE_MAX_SIZE_BYTES = REPORT_IMAGE_MAX_SIZE_MB * 1024 * 1024;

export const REPORT_IMAGE_ACCEPT = 'image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp';

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp']);

export interface ImageValidationError {
  file: string; // nome do arquivo
  message: string;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function extensionOf(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? '';
  const dot = base.lastIndexOf('.');
  return dot < 0 ? '' : base.slice(dot + 1).toLowerCase();
}

/**
 * Valida um arquivo selecionado pelo usuário. Retorna null quando ok,
 * ou um objeto com o nome e a mensagem de erro amigável.
 */
export function validateReportImageFile(file: File): ImageValidationError | null {
  const ext = extensionOf(file.name);

  if (!ALLOWED_TYPES.has(file.type) || !ALLOWED_EXTENSIONS.has(ext)) {
    return {
      file: file.name,
      message: `Formato não permitido (${ext ? `.${ext}` : 'sem extensão'}). Envie imagens JPG/JPEG, PNG ou WEBP.`,
    };
  }

  if (file.size <= 0) {
    return { file: file.name, message: 'O arquivo está vazio.' };
  }

  if (file.size > REPORT_IMAGE_MAX_SIZE_BYTES) {
    return {
      file: file.name,
      message: `O arquivo tem ${formatBytes(file.size)} — o limite por imagem é ${REPORT_IMAGE_MAX_SIZE_MB}MB.`,
    };
  }

  return null;
}

/** Valida uma lista de arquivos; retorna os válidos e os erros de cada um. */
export function splitValidReportImageFiles(
  files: File[],
): { valid: File[]; errors: ImageValidationError[] } {
  const valid: File[] = [];
  const errors: ImageValidationError[] = [];
  for (const file of files) {
    const error = validateReportImageFile(file);
    if (error) errors.push(error);
    else valid.push(file);
  }
  return { valid, errors };
}

// ── Blocos de conteúdo (formato compartilhado com o backend) ───────

export const REPORT_CONTENT_WIDTHS = [25, 50, 75, 100] as const;
export type ReportContentWidth = (typeof REPORT_CONTENT_WIDTHS)[number];

export interface ReportImageBlock {
  type: 'image';
  imageId: string;
  caption?: string;
  widthPct: ReportContentWidth;
}

export interface ReportTextBlock {
  type: 'text';
  text: string;
}

export type ReportContentBlock = ReportImageBlock | ReportTextBlock;

/** Blocos gravados por versões anteriores/outros clientes → normaliza. */
export function normalizeContentBlocks(content: unknown): ReportContentBlock[] {
  if (!Array.isArray(content)) return [];
  const blocks: ReportContentBlock[] = [];
  for (const raw of content) {
    if (!raw || typeof raw !== 'object') continue;
    const block = raw as Record<string, unknown>;
    if (block.type === 'text') {
      if (typeof block.text !== 'string' || !block.text.trim()) continue;
      blocks.push({ type: 'text', text: block.text });
      continue;
    }
    if (block.type !== 'image' || typeof block.imageId !== 'string' || !block.imageId) {
      continue;
    }
    const widthPct = Number(block.widthPct ?? 100);
    if (!(REPORT_CONTENT_WIDTHS as readonly number[]).includes(widthPct)) continue;
    blocks.push({
      type: 'image',
      imageId: block.imageId,
      caption: typeof block.caption === 'string' ? block.caption : undefined,
      widthPct: widthPct as ReportContentWidth,
    });
  }
  return blocks;
}
