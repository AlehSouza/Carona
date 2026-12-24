import 'server-only';
import type { NextRequest, NextResponse } from 'next/server';

export const API_URL = process.env.API_URL ?? 'http://localhost:3333';
export const ACCESS = 'carona_admin_access';
export const REFRESH = 'carona_admin_refresh';
export interface Tokens { accessToken: string; refreshToken: string }

/** Os tokens ficam em cookies que o JavaScript da página não lê. */
export function saveTokens(req: NextRequest, res: NextResponse, tokens: Tokens | null) {
  const secure = (req.headers.get('x-forwarded-proto') ?? req.nextUrl.protocol).startsWith('https');
  for (const [name, value] of [[ACCESS, tokens?.accessToken], [REFRESH, tokens?.refreshToken]] as const) {
    res.cookies.set(name, value ?? '', { httpOnly: true, sameSite: 'strict', secure, path: '/', maxAge: value ? 30 * 86_400 : 0 });
  }
}

/** Escritas só são aceitas quando partem das próprias páginas do painel. */
export function sameOrigin(req: NextRequest) {
  const origin = req.headers.get('origin');
  return origin !== null && URL.canParse(origin) && new URL(origin).host === req.headers.get('host');
}

export const errorBody = (code: string, message: string) => ({ error: { code, message } });
export const unavailable = errorBody('API_UNAVAILABLE', 'A API não respondeu. Confira se ela está no ar.');

async function refresh(refreshToken: string): Promise<Tokens | null> {
  const res = await fetch(`${API_URL}/auth/refresh`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refreshToken }), cache: 'no-store' });
  if (res.ok) return (await res.json()) as Tokens;
  if (res.status === 401 || res.status === 403) return null;
  throw new Error(`refresh ${res.status}`);
}

/** Chama a API com a sessão do cookie e renova o acesso uma vez quando ele expira. */
export async function callApi(req: NextRequest, path: string, init: RequestInit = {}): Promise<{ res: Response; tokens?: Tokens | null }> {
  const send = (token: string) => {
    const headers = new Headers(init.headers);
    headers.set('Authorization', `Bearer ${token}`);
    return fetch(`${API_URL}${path}`, { ...init, headers, cache: 'no-store' });
  };
  const access = req.cookies.get(ACCESS)?.value;
  const first = access ? await send(access) : null;
  if (first && first.status !== 401) return { res: first };
  const expired = () => Response.json(errorBody('SESSION_EXPIRED', 'Sua sessão expirou. Entre de novo.'), { status: 401 });
  const refreshToken = req.cookies.get(REFRESH)?.value;
  if (!refreshToken) return { res: expired(), tokens: null };
  const tokens = await refresh(refreshToken);
  return tokens ? { res: await send(tokens.accessToken), tokens } : { res: expired(), tokens: null };
}
