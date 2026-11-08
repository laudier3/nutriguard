import { describe, it, expect } from 'vitest';
import {
  validateReportImageFile,
  splitValidReportImageFiles,
  normalizeContentBlocks,
  REPORT_IMAGE_MAX_SIZE_BYTES,
} from '../report-images';

function fakeFile(name: string, type: string, size: number): File {
  return new File([new Uint8Array(size)], name, { type });
}

describe('validateReportImageFile', () => {
  it('aceita JPG/JPEG/PNG/WEBP dentro do limite', () => {
    expect(validateReportImageFile(fakeFile('foto.jpg', 'image/jpeg', 1000))).toBeNull();
    expect(validateReportImageFile(fakeFile('foto.jpeg', 'image/jpeg', 1000))).toBeNull();
    expect(validateReportImageFile(fakeFile('foto.png', 'image/png', 1000))).toBeNull();
    expect(validateReportImageFile(fakeFile('foto.webp', 'image/webp', 1000))).toBeNull();
  });

  it('rejeita formatos não permitidos (mesmo com mime de imagem)', () => {
    const gif = validateReportImageFile(fakeFile('anim.gif', 'image/gif', 1000));
    expect(gif?.message).toContain('Formato não permitido');

    const svg = validateReportImageFile(fakeFile('vetor.svg', 'image/svg+xml', 1000));
    expect(svg?.message).toContain('Formato não permitido');

    // renomeado para .png mas com mime divergente
    const fake = validateReportImageFile(fakeFile('evil.png', 'text/html', 1000));
    expect(fake?.message).toContain('Formato não permitido');
  });

  it('rejeita arquivo vazio', () => {
    const err = validateReportImageFile(fakeFile('vazio.png', 'image/png', 0));
    expect(err?.message).toContain('vazio');
  });

  it('rejeita arquivo acima do limite com mensagem clara', () => {
    const err = validateReportImageFile(
      fakeFile('grande.jpg', 'image/jpeg', REPORT_IMAGE_MAX_SIZE_BYTES + 1),
    );
    expect(err?.message).toContain('limite por imagem');
  });
});

describe('splitValidReportImageFiles', () => {
  it('separa válidos de inválidos', () => {
    const { valid, errors } = splitValidReportImageFiles([
      fakeFile('ok1.png', 'image/png', 500),
      fakeFile('ruim.gif', 'image/gif', 500),
      fakeFile('ok2.webp', 'image/webp', 500),
      fakeFile('grande.jpg', 'image/jpeg', REPORT_IMAGE_MAX_SIZE_BYTES + 10),
    ]);
    expect(valid.map((f) => f.name)).toEqual(['ok1.png', 'ok2.webp']);
    expect(errors.map((e) => e.file)).toEqual(['ruim.gif', 'grande.jpg']);
  });
});

describe('normalizeContentBlocks', () => {
  it('retorna [] para conteúdo ausente/inválido', () => {
    expect(normalizeContentBlocks(null)).toEqual([]);
    expect(normalizeContentBlocks('texto')).toEqual([]);
    expect(normalizeContentBlocks({})).toEqual([]);
  });

  it('mantém apenas blocos de imagem válidos, na ordem', () => {
    const blocks = normalizeContentBlocks([
      { type: 'image', imageId: 'a', widthPct: 50, caption: 'Foto 1' },
      { type: 'video', url: 'x' },
      { type: 'image', imageId: 'b' },
      { type: 'image', imageId: '', widthPct: 100 },
      { type: 'image', imageId: 'c', widthPct: 33 },
      'lixo',
      null,
    ]);
    expect(blocks).toEqual([
      { type: 'image', imageId: 'a', widthPct: 50, caption: 'Foto 1' },
      { type: 'image', imageId: 'b', widthPct: 100, caption: undefined },
    ]);
  });
});
