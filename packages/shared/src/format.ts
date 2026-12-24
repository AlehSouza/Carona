const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
export const formatMoney = (cents: number) => brl.format(cents / 100).replace(/\u00a0/g, ' ');

export function formatDistance(meters: number): string {
  if (meters < 950) return `${Math.max(10, Math.round(meters / 10) * 10)} m`;
  return `${(meters / 1000).toFixed(1).replace('.', ',')} km`;
}
export function formatDuration(seconds: number): string {
  const min = Math.max(1, Math.round(seconds / 60));
  if (min < 60) return `${min} min`;
  const rest = min % 60;
  return rest === 0 ? `${Math.floor(min / 60)} h` : `${Math.floor(min / 60)} h ${rest} min`;
}
export const formatRating = (avg: number | null) => (avg === null ? 'Novo' : avg.toFixed(2).replace('.', ','));
export const formatPlate = (plate: string) => `${plate.slice(0, 3)} ${plate.slice(3)}`;
export function formatPhone(phone: string): string {
  const d = phone.replace(/^\+55/, '');
  return d.length === 11 ? `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}` : phone;
}
export const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? name;
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? '') : '')).toUpperCase();
}
const dt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', ...o });
const time = dt({ hour: '2-digit', minute: '2-digit' });
const day = dt({ day: '2-digit', month: 'short' });
const full = dt({ day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
export const formatTime = (iso: string) => time.format(new Date(iso));
export const formatDay = (iso: string) => day.format(new Date(iso)).replace('.', '');
const isoDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' });
/** Dia no formato AAAA-MM-DD, no horário de Brasília. */
export const dayKey = (at: number) => isoDay.format(new Date(at));
const weekday = dt({ weekday: 'short', day: 'numeric', month: 'short' });
/** "Hoje", "Amanhã", "Ontem" ou o dia da semana com a data. */
export function formatDayName(at: number, now: number): string {
  const key = dayKey(at);
  return key === dayKey(now) ? 'Hoje' : key === dayKey(now + 86_400_000) ? 'Amanhã' : key === dayKey(now - 86_400_000) ? 'Ontem' : weekday.format(new Date(at)).replace(/^./, (c) => c.toUpperCase()).replaceAll('.', '');
}
export const formatSchedule = (iso: string, now: number) => `${formatDayName(Date.parse(iso), now)}, ${formatTime(iso)}`;
export const formatDateTime = (iso: string) => full.format(new Date(iso)).replace(',', ' às');
