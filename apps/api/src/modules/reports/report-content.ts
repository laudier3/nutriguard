import { BadRequestException } from '@nestjs/common';

// ===================================================================
// Formato do conteúdo de relatório (Report.content)
//
// `content` é uma lista ORDENADA de blocos — a ordem define a posição
// de cada bloco no relatório (visualização, impressão e PDF).
//
// Hoje o único tipo é "image":
//   { type: 'image', imageId: string, caption?: string, widthPct: number }
//
// `type` mantém o formato extensível (futuros blocos de texto etc.)
// sem migração. widthPct ∈ {25, 50, 75, 100} — a altura acompanha a
// proporção original da imagem (nunca distorce).
// ===================================================================

export const REPORT_CONTENT_WIDTHS = [25, 50, 75, 100] as const;
export type ReportContentWidth = (typeof REPORT_CONTENT_WIDTHS)[number];

export const MAX_REPORT_CONTENT_BLOCKS = 50;
export const MAX_IMAGE_CAPTION_LENGTH = 280;

export interface ReportImageBlock {
  type: 'image';
  imageId: string;
  caption?: string;
  widthPct: ReportContentWidth;
}

export type ReportContentBlock = ReportImageBlock;

export interface ParsedContent {
  blocks: ReportContentBlock[];
  imageIds: string[];
}

/**
 * Valida e normaliza o conteúdo recebido do cliente. Lança 400 com
 * mensagem clara quando a estrutura é inválida. Nunca confia no input.
 */
export function parseReportContent(content: unknown): ParsedContent {
  if (!Array.isArray(content)) {
    throw new BadRequestException('Conteúdo do relatório inválido: esperado um array de blocos.');
  }
  if (content.length > MAX_REPORT_CONTENT_BLOCKS) {
    throw new BadRequestException(
      `Máximo de ${MAX_REPORT_CONTENT_BLOCKS} blocos por relatório.`,
    );
  }

  const blocks: ReportContentBlock[] = [];
  const imageIds: string[] = [];

  for (const raw of content) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      throw new BadRequestException('Conteúdo do relatório inválido: bloco malformado.');
    }
    const block = raw as Record<string, unknown>;

    if (block.type !== 'image') {
      throw new BadRequestException(
        `Tipo de bloco inválido: ${String(block.type ?? '(vazio)')}.`,
      );
    }

    const imageId = typeof block.imageId === 'string' ? block.imageId.trim() : '';
    if (!imageId) {
      throw new BadRequestException('Bloco de imagem sem imageId.');
    }
    if (imageIds.includes(imageId)) {
      throw new BadRequestException('A mesma imagem aparece mais de uma vez no conteúdo.');
    }

    const widthPct = Number(block.widthPct ?? 100);
    if (!(REPORT_CONTENT_WIDTHS as readonly number[]).includes(widthPct)) {
      throw new BadRequestException(
        `Largura de imagem inválida: ${widthPct}. Use 25, 50, 75 ou 100.`,
      );
    }

    const caption =
      block.caption == null || block.caption === ''
        ? undefined
        : typeof block.caption === 'string'
          ? block.caption.trim().slice(0, MAX_IMAGE_CAPTION_LENGTH)
          : undefined;

    blocks.push({ type: 'image', imageId, caption, widthPct: widthPct as ReportContentWidth });
    imageIds.push(imageId);
  }

  return { blocks, imageIds };
}
