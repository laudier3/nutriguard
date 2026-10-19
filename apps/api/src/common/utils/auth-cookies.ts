import { Response } from 'express';

/**
 * Cookie httpOnly do refresh token (7 dias, SameSite=Lax, path limitado às
 * rotas de auth — o cookie nunca trafega em outras chamadas). O access token
 * continua no frontend (Bearer), com vida curta de 15 min; o refresh fica
 * inacessível a qualquer JS na página (mitiga roubo permanente via XSS).
 */
export const REFRESH_COOKIE = 'refresh_token';
export const REFRESH_COOKIE_PATH = '/api/v1/auth';
const REFRESH_COOKIE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export function setRefreshTokenCookie(res: Response, token: string, secure: boolean): void {
  res.cookie(REFRESH_COOKIE, token, {
    httpOnly: true,
    secure,
    sameSite: 'lax',
    maxAge: REFRESH_COOKIE_MAX_AGE_MS,
    path: REFRESH_COOKIE_PATH,
  });
}

export function clearRefreshTokenCookie(res: Response): void {
  res.clearCookie(REFRESH_COOKIE, { path: REFRESH_COOKIE_PATH });
}
