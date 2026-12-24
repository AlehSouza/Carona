import { NextRequest, NextResponse } from 'next/server';
import { callApi, errorBody, sameOrigin, saveTokens, unavailable } from '@/lib/session';

/** Ponte para /admin da API: acrescenta a sessão no servidor e nunca alcança outras rotas. */
async function handler(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  if (req.method !== 'GET' && !sameOrigin(req)) return NextResponse.json(errorBody('FORBIDDEN', 'Origem não permitida.'), { status: 403 });
  const { path } = await ctx.params;
  if (path.some((p) => p === '.' || p === '..')) return NextResponse.json(errorBody('NOT_FOUND', 'Endereço inválido.'), { status: 404 });
  try {
    const { res, tokens } = await callApi(req, `/admin/${path.map(encodeURIComponent).join('/')}${req.nextUrl.search}`, {
      method: req.method, ...(req.method !== 'GET' && { body: await req.text(), headers: { 'Content-Type': 'application/json' } }),
    });
    const headers = new Headers({ 'Cache-Control': 'private, no-store' });
    for (const name of ['content-type', 'content-disposition']) { const v = res.headers.get(name); if (v) headers.set(name, v); }
    const out = new NextResponse(res.status === 204 ? null : res.body, { status: res.status, headers });
    if (tokens !== undefined) saveTokens(req, out, tokens);
    return out;
  } catch {
    return NextResponse.json(unavailable, { status: 502 });
  }
}
export { handler as GET, handler as POST, handler as PUT };
