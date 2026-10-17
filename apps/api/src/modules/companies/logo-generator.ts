import { deflateSync } from 'zlib';

// ===================================================================
// Gerador procedimental de logotipo — PNG 512×512, sem dependências.
//
// Contexto honesto: o assistente de IA do produto é somente texto
// (DeepSeek), não existe recurso de geração de imagem disponível na
// stack. Este gerador produz uma marca tipográfica procedimental —
// iniciais da empresa sobre um gradiente com motivo simples — e NÃO
// imita logotipos de terceiros.
// ===================================================================

const SIZE = 512;

// ---------------------------------------------------------------------------
// Codificador PNG mínimo (RGBA 8-bit, não entrelaçado)
// ---------------------------------------------------------------------------

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = CRC_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const typeBuf = Buffer.from(type, 'ascii');
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([length, typeBuf, data, crcBuf]);
}

function encodePng(pixels: Buffer, size: number): Buffer {
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); // largura
  ihdr.writeUInt32BE(size, 4); // altura
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type: RGBA
  ihdr[10] = 0; // compressão
  ihdr[11] = 0; // filtro
  ihdr[12] = 0; // interlace

  // Scanlines: 1 byte de filtro (0) + RGBA por pixel
  const stride = size * 4;
  const raw = Buffer.alloc((stride + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (stride + 1)] = 0;
    pixels.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }

  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------------------
// Desenho
// ---------------------------------------------------------------------------

type Rgb = [number, number, number];

/** Paletas do gradiente (topo → base). Selecionadas por hash do nome. */
const PALETTES: [string, string][] = [
  ['#1E6F50', '#0c3a2a'], // verde institucional
  ['#1D4ED8', '#0b1e4b'], // azul
  ['#7C3AED', '#2e1065'], // roxo
  ['#B45309', '#451a03'], // âmbar
  ['#0E7490', '#083344'], // ciano
  ['#BE185D', '#500724'], // rosa profundo
];

function hexToRgb(hex: string): Rgb {
  const value = parseInt(hex.slice(1), 16);
  return [(value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff];
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** FNV-1a — semente determinística por nome (mesmo nome = mesmo logo). */
function hashSeed(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

/** Fonte bitmap 5×7 (apenas letras e dígitos — iniciais da empresa). */
const GLYPHS: Record<string, string[]> = {
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  B: ['####.', '#...#', '#...#', '####.', '#...#', '#...#', '####.'],
  C: ['.####', '#....', '#....', '#....', '#....', '#....', '.####'],
  D: ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  F: ['#####', '#....', '#....', '####.', '#....', '#....', '#....'],
  G: ['.####', '#....', '#....', '#.###', '#...#', '#...#', '.####'],
  H: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  I: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '#####'],
  J: ['..###', '...#.', '...#.', '...#.', '...#.', '#..#.', '.##..'],
  K: ['#...#', '#..#.', '#.#..', '##...', '#.#..', '#..#.', '#...#'],
  L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
  M: ['#...#', '##.##', '#.#.#', '#.#.#', '#...#', '#...#', '#...#'],
  N: ['#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#', '#...#'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  P: ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'],
  Q: ['.###.', '#...#', '#...#', '#...#', '#.#.#', '#..#.', '.##.#'],
  R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
  S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  U: ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  V: ['#...#', '#...#', '#...#', '#...#', '#...#', '.#.#.', '..#..'],
  W: ['#...#', '#...#', '#...#', '#.#.#', '#.#.#', '##.##', '#...#'],
  X: ['#...#', '#...#', '.#.#.', '..#..', '.#.#.', '#...#', '#...#'],
  Y: ['#...#', '#...#', '.#.#.', '..#..', '..#..', '..#..', '..#..'],
  Z: ['#####', '....#', '...#.', '..#..', '.#...', '#....', '#####'],
  '0': ['.###.', '#...#', '#..##', '#.#.#', '##..#', '#...#', '.###.'],
  '1': ['..#..', '.##..', '..#..', '..#..', '..#..', '..#..', '#####'],
  '2': ['.###.', '#...#', '....#', '..##.', '.#...', '#....', '#####'],
  '3': ['#####', '....#', '...#.', '..##.', '....#', '#...#', '.###.'],
  '4': ['...#.', '..##.', '.#.#.', '#..#.', '#####', '...#.', '...#.'],
  '5': ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.'],
  '6': ['.###.', '#....', '####.', '#...#', '#...#', '#...#', '.###.'],
  '7': ['#####', '....#', '...#.', '..#..', '.#...', '.#...', '.#...'],
  '8': ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'],
  '9': ['.###.', '#...#', '#...#', '.####', '....#', '....#', '.###.'],
};

/** Iniciais a partir do nome: primeiras letras das duas primeiras palavras. */
function initialsOf(text: string): string {
  const words = text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .split(/\s+/)
    .filter((word) => /[a-zA-Z0-9]/.test(word));
  if (words.length === 0) return 'N';
  const letters = words.slice(0, 2).map((word) => word[0]);
  if (letters.length === 1 && words[0].length > 1) {
    letters.push(words[0][1]);
  }
  return letters.join('').toUpperCase().slice(0, 2);
}

/**
 * Gera um logotipo procedimental em PNG: gradiente arredondado, dois
 * círculos decorativos translúcidos e as iniciais da empresa em fonte
 * bitmap. Determinístico para o mesmo texto.
 */
export function generateLogoPng(text: string): Buffer {
  const initials = initialsOf(text || 'N');
  const seed = hashSeed((text || 'N').toLowerCase());
  const [topHex, bottomHex] = PALETTES[seed % PALETTES.length];
  const top = hexToRgb(topHex);
  const bottom = hexToRgb(bottomHex);

  const pixels = Buffer.alloc(SIZE * SIZE * 4);
  const radius = 88;
  const margin = 16;

  // Círculos decorativos (translúcidos, em branco)
  const circles: { cx: number; cy: number; r: number; alpha: number }[] = [
    { cx: SIZE - 60, cy: 40, r: 190, alpha: 0.07 },
    { cx: 10, cy: SIZE - 20, r: 230, alpha: 0.06 },
  ];

  // Área útil das iniciais
  const cell = 26;
  const glyphW = 5 * cell;
  const glyphH = 7 * cell;
  const gap = 2 * cell;
  const totalW = glyphW * initials.length + gap * (initials.length - 1);
  const startX = Math.floor((SIZE - totalW) / 2);
  const startY = Math.floor((SIZE - glyphH) / 2);

  for (let y = 0; y < SIZE; y++) {
    const t = y / (SIZE - 1);
    let r = lerp(top[0], bottom[0], t);
    let g = lerp(top[1], bottom[1], t);
    let b = lerp(top[2], bottom[2], t);

    for (let x = 0; x < SIZE; x++) {
      const idx = (y * SIZE + x) * 4;

      // Máscara do quadrado arredondado (com margem)
      let shape = 1;
      if (x < margin || x >= SIZE - margin || y < margin || y >= SIZE - margin) shape = 0;
      if (x < margin + radius && y < margin + radius) {
        const dx = margin + radius - x;
        const dy = margin + radius - y;
        if (dx * dx + dy * dy > radius * radius) shape = 0;
      }
      if (x >= SIZE - margin - radius && y < margin + radius) {
        const dx = x - (SIZE - margin - radius);
        const dy = margin + radius - y;
        if (dx * dx + dy * dy > radius * radius) shape = 0;
      }
      if (x < margin + radius && y >= SIZE - margin - radius) {
        const dx = margin + radius - x;
        const dy = y - (SIZE - margin - radius);
        if (dx * dx + dy * dy > radius * radius) shape = 0;
      }
      if (x >= SIZE - margin - radius && y >= SIZE - margin - radius) {
        const dx = x - (SIZE - margin - radius);
        const dy = y - (SIZE - margin - radius);
        if (dx * dx + dy * dy > radius * radius) shape = 0;
      }
      if (shape === 0) continue; // transparente

      // Círculos decorativos
      for (const circle of circles) {
        const dx = x - circle.cx;
        const dy = y - circle.cy;
        if (dx * dx + dy * dy <= circle.r * circle.r) {
          r = r + (255 - r) * circle.alpha;
          g = g + (255 - g) * circle.alpha;
          b = b + (255 - b) * circle.alpha;
          break;
        }
      }

      // Iniciais em branco
      let white = 0;
      for (let li = 0; li < initials.length && white === 0; li++) {
        const glyph = GLYPHS[initials[li]];
        if (!glyph) continue;
        const gx0 = startX + li * (glyphW + gap);
        const gy0 = startY;
        if (x < gx0 || x >= gx0 + glyphW || y < gy0 || y >= gy0 + glyphH) continue;
        const col = Math.floor((x - gx0) / cell);
        const row = Math.floor((y - gy0) / cell);
        if (glyph[row][col] === '#') white = 1;
      }

      if (white) {
        // leve sombra para destacar do gradiente
        r = 255; g = 255; b = 255;
      }

      pixels[idx] = Math.round(r);
      pixels[idx + 1] = Math.round(g);
      pixels[idx + 2] = Math.round(b);
      pixels[idx + 3] = 255;
    }
  }

  return encodePng(pixels, SIZE);
}
