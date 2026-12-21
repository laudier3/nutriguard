'use client';

import { ReportContentBlock } from '@/lib/report-images';
import { ReportImageMeta } from './report-images-editor';

interface ReportImagesViewProps {
  blocks: ReportContentBlock[];
  imagesById: Record<string, ReportImageMeta>;
}

/**
 * Renderiza os blocos do conteúdo do relatório na ordem em que foram
 * inseridos: imagens (respeitando largura e proporções) e textos livres.
 * Usado na visualização, na impressão e na página de relatório da inspeção.
 */
export function ReportImagesView({ blocks, imagesById }: ReportImagesViewProps) {
  if (!blocks.length) return null;

  return (
    <div className="mb-8">
      <h3 className="text-sm font-bold text-foreground mb-3 pb-2 border-b">
        Conteúdo do Relatório
      </h3>
      <div className="space-y-4">
        {blocks.map((block, index) => {
          if (block.type === 'text') {
            return (
              <div
                key={`text-${index}`}
                className="text-sm text-foreground/90 leading-relaxed whitespace-pre-wrap"
                style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}
              >
                {block.text}
              </div>
            );
          }

          const image = imagesById[block.imageId];
          if (!image?.url) return null; // linha removida/URL expirada — não quebra a página
          return (
            <figure
              key={block.imageId}
              className="mx-auto"
              style={{
                width: `${block.widthPct}%`,
                minWidth: 120,
                breakInside: 'avoid',
                pageBreakInside: 'avoid',
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={image.url}
                alt={block.caption || `Imagem ${index + 1}`}
                className="w-full h-auto rounded-lg"
                loading="lazy"
              />
              {block.caption && (
                <figcaption className="text-center text-xs text-muted-foreground mt-1.5 leading-snug">
                  {block.caption}
                </figcaption>
              )}
            </figure>
          );
        })}
      </div>
    </div>
  );
}
