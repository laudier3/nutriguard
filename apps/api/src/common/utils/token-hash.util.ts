import { createHash } from 'crypto';

/**
 * Tokens de sessão/refresh nunca são guardados em texto puro no banco —
 * apenas o SHA-256. Um vazamento de banco não permite sequestrar sessões.
 * (Comparações continuam exatas: quem apresenta o token tem o hash calculado
 * na hora e comparado com o valor armazenado.)
 */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
