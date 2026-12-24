import type { ApiErrorBody, SessionView } from '@carona/shared';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

/**
 * EXPO_PUBLIC_API_URL quando definido. No desenvolvimento, usa a porta 3333 da mesma máquina
 * que serve o app, para funcionar no celular e em outro computador da rede.
 */
function resolveApiUrl(): string {
  const configured = process.env.EXPO_PUBLIC_API_URL;
  if (configured) return configured.replace(/\/$/, '');
  if (Platform.OS === 'web') return `http://${window.location.hostname}:3333`;
  const host = Constants.expoConfig?.hostUri?.split(':')[0];
  return `http://${host ?? 'localhost'}:3333`;
}
export const API_URL = resolveApiUrl();

export class ApiError extends Error {
  constructor(readonly code: string, message: string, readonly status: number, readonly fields?: Record<string, string>) {
    super(message);
  }
}

interface Tokens { accessToken: string; refreshToken: string }
let tokens: Tokens | null = null;
let onTokens: (session: SessionView | null) => void = () => undefined;
let refreshing: Promise<boolean> | null = null;

export const authTokens = {
  get: () => tokens,
  set: (t: Tokens | null) => { tokens = t; },
  subscribe: (fn: typeof onTokens) => { onTokens = fn; },
};

const TIMEOUT_MS = 20_000;
async function send(path: string, init: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    return await fetch(API_URL + path, { ...init, signal: controller.signal });
  } catch {
    throw new ApiError('NETWORK', 'Sem conexão com o servidor. Confira sua internet.', 0);
  } finally {
    clearTimeout(timer);
  }
}

/** Uma renovação por vez: chamadas simultâneas esperam a mesma resposta. */
export function refreshSession(): Promise<boolean> {
  refreshing ??= (async () => {
    if (!tokens) return false;
    const res = await send('/auth/refresh', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refreshToken: tokens.refreshToken }) });
    if (res.ok) {
      const session = (await res.json()) as SessionView;
      tokens = session;
      onTokens(session);
      return true;
    }
    // Só encerra a sessão quando o servidor a recusa; queda de rede ou erro 5xx não desloga ninguém.
    if (res.status === 401 || res.status === 403) {
      tokens = null;
      onTokens(null);
    }
    return false;
  })().finally(() => { refreshing = null; });
  return refreshing;
}

export interface RequestOptions { body?: unknown; form?: FormData; headers?: Record<string, string>; anonymous?: boolean }

export async function api<T>(method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', path: string, options: RequestOptions = {}): Promise<T> {
  const request = () => send(path, {
    method,
    headers: {
      ...(options.body !== undefined && { 'Content-Type': 'application/json' }), ...(tokens && !options.anonymous && { Authorization: `Bearer ${tokens.accessToken}` }), ...options.headers,
    },
    body: options.form ?? (options.body === undefined ? undefined : JSON.stringify(options.body)),
  });
  let res = await request();
  if (res.status === 401 && !options.anonymous && tokens && (await refreshSession())) res = await request();
  if (res.status === 204) return undefined as T;
  const data: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const error = (data as ApiErrorBody | null)?.error;
    throw new ApiError(error?.code ?? 'UNKNOWN', error?.message ?? 'Algo deu errado. Tente de novo.', res.status, error?.fields);
  }
  return data as T;
}
