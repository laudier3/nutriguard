import { BadRequestException } from '@nestjs/common';
import { parseReportContent } from './report-content';

describe('parseReportContent', () => {
  it('aceita lista vazia (relatório sem imagens)', () => {
    expect(parseReportContent([])).toEqual({ blocks: [], imageIds: [] });
  });

  it('aceita blocos de imagem válidos e normaliza caption', () => {
    const parsed = parseReportContent([
      { type: 'image', imageId: 'img-1', caption: '  Foto da cozinha  ', widthPct: 50 },
      { type: 'image', imageId: 'img-2', widthPct: 100 },
    ]);
    expect(parsed.blocks).toEqual([
      { type: 'image', imageId: 'img-1', caption: 'Foto da cozinha', widthPct: 50 },
      { type: 'image', imageId: 'img-2', caption: undefined, widthPct: 100 },
    ]);
    expect(parsed.imageIds).toEqual(['img-1', 'img-2']);
  });

  it('usa widthPct 100 como padrão', () => {
    const parsed = parseReportContent([{ type: 'image', imageId: 'img-1' }]);
    expect((parsed.blocks[0] as any).widthPct).toBe(100);
  });

  it('aceita blocos de texto livre e valida tamanho', () => {
    const parsed = parseReportContent([
      { type: 'text', text: '  Análise geral da inspeção  ' },
      { type: 'image', imageId: 'img-1' },
    ]);
    expect(parsed.blocks[0]).toEqual({ type: 'text', text: 'Análise geral da inspeção' });
    expect(parsed.blocks[1].type).toBe('image');
    expect(parsed.imageIds).toEqual(['img-1']);

    expect(() => parseReportContent([{ type: 'text', text: '   ' }]))
      .toThrow(BadRequestException);
    expect(() => parseReportContent([{ type: 'text', text: 'x'.repeat(8001) }]))
      .toThrow(BadRequestException);
  });

  it('rejeita conteúdo que não é array', () => {
    expect(() => parseReportContent({})).toThrow(BadRequestException);
    expect(() => parseReportContent('texto')).toThrow(BadRequestException);
  });

  it('rejeita tipo de bloco desconhecido', () => {
    expect(() =>
      parseReportContent([{ type: 'video', url: 'https://...' }]),
    ).toThrow(BadRequestException);
  });

  it('rejeita bloco sem imageId', () => {
    expect(() => parseReportContent([{ type: 'image', widthPct: 100 }])).toThrow(
      BadRequestException,
    );
  });

  it('rejeita imageId duplicado', () => {
    expect(() =>
      parseReportContent([
        { type: 'image', imageId: 'img-1' },
        { type: 'image', imageId: 'img-1' },
      ]),
    ).toThrow(BadRequestException);
  });

  it('rejeita largura fora de {25,50,75,100}', () => {
    expect(() =>
      parseReportContent([{ type: 'image', imageId: 'img-1', widthPct: 30 }]),
    ).toThrow(BadRequestException);
    expect(() =>
      parseReportContent([{ type: 'image', imageId: 'img-1', widthPct: '30' }]),
    ).toThrow(BadRequestException);
    expect(() =>
      parseReportContent([{ type: 'image', imageId: 'img-1', widthPct: 'abc' }]),
    ).toThrow(BadRequestException);
  });

  it('rejeita mais de 50 blocos', () => {
    const content = Array.from({ length: 51 }, (_, i) => ({
      type: 'image',
      imageId: `img-${i}`,
    }));
    expect(() => parseReportContent(content)).toThrow(BadRequestException);
  });

  it('trunca caption no limite de 280 caracteres', () => {
    const parsed = parseReportContent([
      { type: 'image', imageId: 'img-1', caption: 'x'.repeat(500) },
    ]);
    expect((parsed.blocks[0] as any).caption).toHaveLength(280);
  });

  it('rejeita caption não-textual silenciosamente (vira undefined)', () => {
    const parsed = parseReportContent([
      { type: 'image', imageId: 'img-1', caption: { html: '<script>' } },
    ]);
    expect((parsed.blocks[0] as any).caption).toBeUndefined();
  });
});
