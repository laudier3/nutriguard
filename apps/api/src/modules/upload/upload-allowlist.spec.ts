import { BadRequestException } from '@nestjs/common';
import {
  assertAllowedFile,
  assertSafeObjectKey,
  contentDispositionFor,
  extractExtension,
  isAllowedExtension,
  isAllowedMimeType,
  safeOriginalName,
  sanitizeFolder,
} from './upload-allowlist';

describe('upload-allowlist', () => {
  describe('isAllowedMimeType', () => {
    it('aceita imagens raster, vídeos, pdf, office, csv, txt, zip', () => {
      for (const mime of [
        'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif',
        'video/mp4', 'video/webm', 'video/quicktime',
        'application/pdf',
        'application/msword',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/vnd.ms-excel',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'text/csv', 'text/plain', 'application/zip',
      ]) {
        expect(isAllowedMimeType(mime)).toBe(true);
      }
    });

    it('recusa formatos ativos e desconhecidos', () => {
      for (const mime of [
        'image/svg+xml', 'text/html', 'application/javascript', 'application/xml',
        'application/x-msdownload', 'application/octet-stream', '', null, undefined,
      ]) {
        expect(isAllowedMimeType(mime as any)).toBe(false);
      }
    });

    it('normaliza parâmetros (charset etc.)', () => {
      expect(isAllowedMimeType('IMAGE/PNG; charset=binary')).toBe(true);
    });
  });

  describe('isAllowedExtension / extractExtension', () => {
    it('aceita extensões da lista', () => {
      expect(isAllowedExtension('PNG')).toBe(true);
      expect(isAllowedExtension('xlsx')).toBe(true);
      expect(isAllowedExtension('svg')).toBe(false);
      expect(isAllowedExtension('html')).toBe(false);
      expect(isAllowedExtension('exe')).toBe(false);
    });

    it('extrai a extensão de nomes com caminho', () => {
      expect(extractExtension('C:\\fakepath\\foto.JPG')).toBe('jpg');
      expect(extractExtension('relatório.final.PDF')).toBe('pdf');
      expect(extractExtension('sem-extensao')).toBe('');
    });
  });

  describe('contentDispositionFor / safeOriginalName', () => {
    it('imagens, vídeos e pdf são inline; o resto é attachment', () => {
      expect(contentDispositionFor('image/png')).toBe('inline');
      expect(contentDispositionFor('video/mp4')).toBe('inline');
      expect(contentDispositionFor('application/pdf')).toBe('inline');
      expect(contentDispositionFor('application/zip')).toBe('attachment');
      expect(contentDispositionFor('text/csv')).toBe('attachment');
    });

    it('sanitiza o nome para o cabeçalho', () => {
      expect(safeOriginalName('a"b\\c\nd')).toBe('a_b_c_d');
      expect(safeOriginalName('')).toBe('arquivo');
    });
  });

  describe('assertSafeObjectKey / sanitizeFolder', () => {
    it('aceita chaves normais', () => {
      expect(() => assertSafeObjectKey('company-1/logos/x.png')).not.toThrow();
    });

    it('rejeita traversal e formas inválidas', () => {
      for (const key of ['../x', 'a/../b', 'a\\b', '/absoluta', 'a//b', 'a/', '', 'x\0y']) {
        expect(() => assertSafeObjectKey(key)).toThrow(BadRequestException);
      }
    });

    it('sanitiza a pasta para um único segmento seguro', () => {
      expect(sanitizeFolder('logos')).toBe('logos');
      expect(sanitizeFolder(undefined)).toBe('general');
      expect(() => sanitizeFolder('../etc')).toThrow(BadRequestException);
      expect(() => sanitizeFolder('a/b')).toThrow(BadRequestException);
      expect(() => sanitizeFolder('PASTA GRANDE')).toThrow(BadRequestException);
    });
  });

  describe('assertAllowedFile', () => {
    const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.alloc(16)]);

    it('aceita png legítimo (mime + extensão + assinatura)', () => {
      expect(() => assertAllowedFile('image/png', 'foto.png', PNG)).not.toThrow();
    });

    it('recusa assinatura divergente (html como png)', () => {
      expect(() =>
        assertAllowedFile('image/png', 'foto.png', Buffer.from('<html></html>')),
      ).toThrow(BadRequestException);
    });

    it('recusa extensão incompatível com o mime', () => {
      expect(() => assertAllowedFile('image/png', 'foto.html', PNG)).toThrow(BadRequestException);
    });
  });
});
