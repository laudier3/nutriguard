// ===================================================================
// Probe de dimensões de imagem (PNG / JPEG / WEBP) sem decodificar o
// arquivo inteiro — lê apenas os cabeçalhos. Usado para guardar as
// dimensões reais no banco e manter as proporções no PDF e na UI.
// ===================================================================

export interface ImageSize {
  width: number;
  height: number;
}

/**
 * Retorna { width, height } a partir dos cabeçalhos do arquivo, ou null
 * se o formato não for suportado/legível. Nunca lança exceção.
 */
export function probeImageSize(buffer: Buffer): ImageSize | null {
  try {
    return probe(buffer);
  } catch {
    return null;
  }
}

function probe(buffer: Buffer): ImageSize | null {
  if (buffer.length < 4) return null;

  // ── PNG: assinatura 89 50 4E 47 + chunk IHDR ──────────────────────
  if (
    buffer.length >= 24 &&
    buffer[0] === 0x89 &&
    buffer.toString('ascii', 1, 4) === 'PNG' &&
    buffer.toString('ascii', 12, 16) === 'IHDR'
  ) {
    return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
  }

  // ── JPEG: procura um segmento SOF (0xC0–0xCF, exceto DHT/JPG/DAC) ─
  if (buffer[0] === 0xff && buffer[1] === 0xd8) {
    let offset = 2;
    while (offset + 9 < buffer.length) {
      if (buffer[offset] !== 0xff) {
        offset++;
        continue;
      }
      const marker = buffer[offset + 1];
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return {
          height: buffer.readUInt16BE(offset + 5),
          width: buffer.readUInt16BE(offset + 7),
        };
      }
      const length = buffer.readUInt16BE(offset + 2);
      if (length < 2) return null;
      offset += 2 + length;
    }
    return null;
  }

  // ── WEBP: RIFF....WEBP + chunk VP8 / VP8L / VP8X ──────────────────
  if (
    buffer.length >= 30 &&
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP'
  ) {
    const chunk = buffer.toString('ascii', 12, 16);
    if (chunk === 'VP8X') {
      // largura-1 e altura-1 em little-endian de 24 bits
      return {
        width: 1 + buffer.readUIntLE(24, 3),
        height: 1 + buffer.readUIntLE(27, 3),
      };
    }
    if (chunk === 'VP8 ') {
      // frame tag 9D 01 2A seguida de largura/altura (14 bits cada, LE)
      if (buffer[23] === 0x9d && buffer[24] === 0x01 && buffer[25] === 0x2a) {
        return {
          width: buffer.readUInt16LE(26) & 0x3fff,
          height: buffer.readUInt16LE(28) & 0x3fff,
        };
      }
      return null;
    }
    if (chunk === 'VP8L') {
      // assinatura 0x2F seguida de largura-1 e altura-1 (14 bits cada)
      if (buffer[20] === 0x2f) {
        const bits = buffer[21] | (buffer[22] << 8) | (buffer[23] << 16) | (buffer[24] << 24);
        return {
          width: (bits & 0x3fff) + 1,
          height: ((bits >> 14) & 0x3fff) + 1,
        };
      }
      return null;
    }
    return null;
  }

  return null;
}
