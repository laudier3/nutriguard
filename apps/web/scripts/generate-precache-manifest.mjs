// Gera public/precache-manifest.json com TODOS os assets estáticos do build
// (chunks JS/CSS versionados do Next). O service worker lê esse manifest no
// install e pré-cacheia tudo — a "estrutura do app" inteira fica no aparelho
// e as telas abrem offline desde a primeira visita com internet.
//
// Roda automaticamente após `next build` (ver scripts do package.json).
import { readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const staticDir = join(process.cwd(), '.next', 'static');
const urls = [];

function walk(dir, prefix) {
  let entries;
  try {
    entries = readdirSync(dir);
  } catch {
    return; // .next ausente — nada a fazer
  }
  for (const entry of entries) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      walk(full, `${prefix}${entry}/`);
    } else {
      urls.push(`${prefix}${entry}`);
    }
  }
}

walk(staticDir, '/_next/static/');

// Ícones e assets públicos fixos também entram no pré-cache
urls.push('/icons/icon-192.png');

const manifest = {
  // timestamp força o SW novo a revalidar o manifest a cada build
  version: Date.now(),
  urls,
};

writeFileSync(
  join(process.cwd(), 'public', 'precache-manifest.json'),
  JSON.stringify(manifest),
);

console.log(`[precache-manifest] ${urls.length} assets listados para pré-cache.`);
