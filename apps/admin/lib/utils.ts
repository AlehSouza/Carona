import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));
export const plural = (n: number, one: string, many: string) => `${n.toLocaleString('pt-BR')} ${n === 1 ? one : many}`;
/** Data de hoje, ou de n dias atrás, no fuso de São Paulo. */
export const spDay = (ago = 0) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date(Date.now() - ago * 86_400_000));
export const shortDate = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
export const parseMoney = (v: string) => { const n = Number(v.replace(/[^\d,]/g, '').replace(',', '.')); return v.trim() === '' || Number.isNaN(n) ? null : Math.round(n * 100); };
export const moneyInput = (cents: number) => (cents / 100).toFixed(2).replace('.', ',');
/** Primeiro erro de cada campo de uma validação zod. */
export function fieldErrors(error: { issues: { path: PropertyKey[]; message: string }[] }) {
  const out: Record<string, string> = {};
  for (const i of error.issues) out[String(i.path[0])] ??= i.message.startsWith('Invalid') ? 'Confira este valor.' : i.message;
  return out;
}
