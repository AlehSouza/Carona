/** O dia de operação segue São Paulo, que não tem horário de verão desde 2019 (UTC-3 fixo). */
const OFFSET_MS = 3 * 3600_000;
export const spDate = (d: Date) => new Date(d.getTime() - OFFSET_MS).toISOString().slice(0, 10);
export const spDayStart = (date: string) => new Date(Date.parse(`${date}T00:00:00Z`) + OFFSET_MS);
