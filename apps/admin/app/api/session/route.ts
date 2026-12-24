import { NextRequest, NextResponse } from 'next/server';
import type { SessionView } from '@carona/shared';
import { API_URL, callApi, errorBody, sameOrigin, saveTokens, unavailable } from '@/lib/session';

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return NextResponse.json(errorBody('FORBIDDEN', 'Origem não permitida.'), { status: 403 });
  try {
    const res = await fetch(`${API_URL}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: await req.text(), cache: 'no-store' });
    const body: unknown = await res.json();
    if (!res.ok) return NextResponse.json(body, { status: res.status });
    const session = body as SessionView;
    if (!session.user.roles.includes('ADMIN')) return NextResponse.json(errorBody('NOT_ADMIN', 'Esta conta não tem acesso à administração.'), { status: 403 });
    const out = NextResponse.json({ user: session.user });
    saveTokens(req, out, session);
    return out;
  } catch {
    return NextResponse.json(unavailable, { status: 502 });
  }
}

export async function DELETE(req: NextRequest) {
  if (!sameOrigin(req)) return NextResponse.json(errorBody('FORBIDDEN', 'Origem não permitida.'), { status: 403 });
  await callApi(req, '/auth/logout', { method: 'POST' }).catch(() => undefined);
  const out = new NextResponse(null, { status: 204 });
  saveTokens(req, out, null);
  return out;
}
