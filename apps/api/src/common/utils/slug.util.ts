import * as crypto from 'crypto';

/**
 * Gera um slug único a partir do nome da empresa,
 * com sufixo aleatório para evitar colisões.
 */
export function generateSlug(name: string): string {
  return (
    name
      .toLowerCase()
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '') + '-' + crypto.randomBytes(4).toString('hex')
  );
}
