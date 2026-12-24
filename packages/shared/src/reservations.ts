/** Uma reserva precisa de antecedência para achar motorista, e o preço garantido não vale para sempre. */
export const RESERVATION_MIN_AHEAD_MS = 30 * 60_000;
export const RESERVATION_MAX_AHEAD_MS = 30 * 24 * 3_600_000;
export const RESERVATION_STEP_MIN = 15;

/** Primeiro horário que dá para reservar, arredondado para cima no passo do seletor. */
export function firstReservationTime(now: number): number {
  const step = RESERVATION_STEP_MIN * 60_000;
  // Uma folga de um passo evita que o horário vença enquanto a pessoa escolhe a categoria.
  return Math.ceil((now + RESERVATION_MIN_AHEAD_MS) / step) * step + step;
}
export const canReserveAt = (at: number, now: number) => at >= now + RESERVATION_MIN_AHEAD_MS && at <= now + RESERVATION_MAX_AHEAD_MS;
