import { NextRequest, NextResponse } from 'next/server';
import type { PublicConfigView } from '@carona/shared';
import { ACCESS, API_URL, callApi, saveTokens, unavailable } from '@/lib/session';

/** Dados que o navegador precisa para o tempo real e o mapa. O token dura 15 minutos e só vive em memória. */
export async function GET(req: NextRequest) {
  try {
    const [{ res, tokens }, config] = await Promise.all([callApi(req, '/me'), fetch(`${API_URL}/config`, { cache: 'no-store' }).then((r) => r.json() as Promise<PublicConfigView>)]);
    const out = res.ok
      ? NextResponse.json({ token: tokens?.accessToken ?? req.cookies.get(ACCESS)?.value, user: await res.json(), config }, { headers: { 'Cache-Control': 'no-store' } })
      : NextResponse.json(await res.json(), { status: res.status });
    if (tokens !== undefined) saveTokens(req, out, tokens);
    return out;
  } catch {
    return NextResponse.json(unavailable, { status: 502 });
  }
}
