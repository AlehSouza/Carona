import { describe, expect, it } from 'vitest';
import {
  calculateDiscount, calculateFare, canTransition, decodePolyline, distanceMeters, encodePolyline, isValidCardNumber, isValidCpf,
  normalizePhone, pointAlong, RIDE_STATUSES, RIDE_TRANSITIONS, routeProgress, splitFare, vehicleSchema,
} from '../src/index.js';

const tariff = { baseFareCents: 400, perKmCents: 180, perMinuteCents: 30, minimumFareCents: 800, commissionBps: 2000 };

describe('tarifa', () => {
  it('soma base, distância e tempo', () => expect(calculateFare(tariff, 10_000, 1200)).toBe(400 + 1800 + 600));
  it('respeita a tarifa mínima', () => expect(calculateFare(tariff, 300, 60)).toBe(800));
  it('limita o desconto percentual ao teto', () =>
    expect(calculateDiscount({ type: 'PERCENT', value: 50, maxDiscountCents: 1000, minFareCents: 0 }, 5000)).toBe(1000));
  it('nunca desconta mais que a corrida', () =>
    expect(calculateDiscount({ type: 'FIXED', value: 5000, maxDiscountCents: null, minFareCents: 0 }, 1200)).toBe(1200));
  it('ignora o cupom abaixo do valor mínimo', () =>
    expect(calculateDiscount({ type: 'FIXED', value: 500, maxDiscountCents: null, minFareCents: 2000 }, 1999)).toBe(0));
  it('o cupom não reduz o ganho do motorista', () => {
    const s = splitFare(3000, 1000, 2000);
    expect(s).toEqual({ chargeCents: 2000, commissionCents: 600, driverEarningCents: 2400 });
  });
});

describe('estados da corrida', () => {
  it('não permite sair de um estado final', () => {
    for (const status of ['COMPLETED', 'CANCELLED', 'NO_DRIVERS'] as const)
      for (const t of Object.values(RIDE_TRANSITIONS)) expect(t.from).not.toContain(status);
  });
  it('só inicia depois da chegada', () => {
    for (const s of RIDE_STATUSES) expect(canTransition(s, 'START', 'DRIVER')).toBe(s === 'ARRIVED');
  });
  it('passageiro não cancela em viagem nem finaliza', () => {
    expect(canTransition('IN_PROGRESS', 'CANCEL', 'PASSENGER')).toBe(false);
    expect(canTransition('IN_PROGRESS', 'COMPLETE', 'PASSENGER')).toBe(false);
  });
});

describe('geografia', () => {
  const route = [{ lat: -23.55, lng: -46.65 }, { lat: -23.55, lng: -46.64 }, { lat: -23.56, lng: -46.64 }];
  it('codifica e decodifica polilinhas', () => {
    expect(encodePolyline([{ lat: 38.5, lng: -120.2 }, { lat: 40.7, lng: -120.95 }, { lat: 43.252, lng: -126.453 }])).toBe('_p~iF~ps|U_ulLnnqC_mqNvxq`@');
    decodePolyline(encodePolyline(route)).forEach((p, i) => expect(distanceMeters(p, route[i]!)).toBeLessThan(2));
  });
  it('calcula o que falta da rota', () => {
    const p = routeProgress(route, { lat: -23.5501, lng: -46.645 });
    expect(p.offRouteM).toBeLessThan(20);
    expect(p.remainingM).toBeGreaterThan(1500);
    expect(p.remainingM).toBeLessThan(1700);
  });
  it('caminha pela rota até o fim', () => expect(pointAlong(route, 1e6)).toEqual(route[2]));
});

describe('validação brasileira', () => {
  it('CPF', () => { expect(isValidCpf('529.982.247-25')).toBe(true); expect(isValidCpf('111.111.111-11')).toBe(false); expect(isValidCpf('52998224724')).toBe(false); });
  it('celular', () => { expect(normalizePhone('(11) 91234-5678')).toBe('+5511912345678'); expect(normalizePhone('1132345678')).toBeNull(); });
  it('cartão', () => { expect(isValidCardNumber('4242 4242 4242 4242')).toBe(true); expect(isValidCardNumber('4242424242424241')).toBe(false); });
  it('placa Mercosul e antiga', () => {
    const v = { type: 'CAR', make: 'Fiat', model: 'Argo', year: 2022, color: 'Prata' };
    expect(vehicleSchema.parse({ ...v, plate: 'abc-1d23' }).plate).toBe('ABC1D23');
    expect(vehicleSchema.safeParse({ ...v, plate: 'AB12345' }).success).toBe(false);
  });
});
