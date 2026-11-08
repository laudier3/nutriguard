import { probeImageSize } from './image-size';

// PNG 1x1 real (base64)
const PNG_1x1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

// PNG 2x3 sintético (IHDR com dimensões 2x3)
const PNG_2x3 = (() => {
  const b = Buffer.alloc(33);
  b.write('\x89PNG\r\n\x1a\n', 0, 'binary');
  b.writeUInt32BE(13, 8); // tamanho do chunk IHDR
  b.write('IHDR', 12, 'ascii');
  b.writeUInt32BE(2, 16); // width
  b.writeUInt32BE(3, 20); // height
  return b;
})();

// JPEG sintético com SOF0 (0xC0) declarando 640x480
const JPEG_640x480 = (() => {
  const b = Buffer.alloc(20);
  b[0] = 0xff;
  b[1] = 0xd8; // SOI
  b[2] = 0xff;
  b[3] = 0xc0; // SOF0
  b.writeUInt16BE(17, 4); // length
  b[6] = 8; // precision
  b.writeUInt16BE(480, 7); // height
  b.writeUInt16BE(640, 9); // width
  b.writeUInt16BE(3, 11); // components
  return b;
})();

// WEBP VP8X sintético com 100x50
const WEBP_100x50 = (() => {
  const b = Buffer.alloc(30);
  b.write('RIFF', 0, 'ascii');
  b.writeUInt32LE(22, 4);
  b.write('WEBP', 8, 'ascii');
  b.write('VP8X', 12, 'ascii');
  b.writeUIntLE(99, 24, 3); // width - 1
  b.writeUIntLE(49, 27, 3); // height - 1
  return b;
})();

// WEBP VP8L sintético com 4x6
const WEBPL_4x6 = (() => {
  const b = Buffer.alloc(30);
  b.write('RIFF', 0, 'ascii');
  b.writeUInt32LE(22, 4);
  b.write('WEBP', 8, 'ascii');
  b.write('VP8L', 12, 'ascii');
  b.writeUInt32LE(20, 16); // chunk size
  b[20] = 0x2f; // assinatura VP8L
  const bits = ((4 - 1) & 0x3fff) | (((6 - 1) & 0x3fff) << 14);
  b.writeUInt32LE(bits, 21);
  return b;
})();

describe('probeImageSize', () => {
  it('lê dimensões de PNG real (1x1)', () => {
    expect(probeImageSize(PNG_1x1)).toEqual({ width: 1, height: 1 });
  });

  it('lê dimensões de PNG com IHDR sintético (2x3)', () => {
    expect(probeImageSize(PNG_2x3)).toEqual({ width: 2, height: 3 });
  });

  it('lê dimensões de JPEG (SOF0 640x480)', () => {
    expect(probeImageSize(JPEG_640x480)).toEqual({ width: 640, height: 480 });
  });

  it('lê dimensões de WEBP VP8X (100x50)', () => {
    expect(probeImageSize(WEBP_100x50)).toEqual({ width: 100, height: 50 });
  });

  it('lê dimensões de WEBP VP8L (4x6)', () => {
    expect(probeImageSize(WEBPL_4x6)).toEqual({ width: 4, height: 6 });
  });

  it('retorna null para formatos desconhecidos', () => {
    expect(probeImageSize(Buffer.from('GIF89a......'))).toBeNull();
    expect(probeImageSize(Buffer.from('nada aqui'))).toBeNull();
    expect(probeImageSize(Buffer.alloc(0))).toBeNull();
  });

  it('nunca lança exceção', () => {
    expect(() => probeImageSize(Buffer.from([0xff, 0xd8, 0x00]))).not.toThrow();
    expect(() => probeImageSize(Buffer.alloc(2))).not.toThrow();
  });
});
