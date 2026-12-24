import type { NestExpressApplication } from '@nestjs/platform-express';
import type { DriverMeView, OfferView, Page, PaymentMethodView, QuoteView, ReservationView, RideView, RoadAlertReportView, RoadAlertView, SessionView, SharedRideView } from '@carona/shared';
import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { io, type Socket } from 'socket.io-client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

let app: NestExpressApplication;
let base: string;
const sockets: Socket[] = [];

interface Reply<T> { status: number; body: T }
type Failure = { error: { code: string; fields?: Record<string, string> } };
async function call<T = Failure>(method: string, path: string, options: { token?: string; body?: unknown; form?: FormData; headers?: Record<string, string> } = {}): Promise<Reply<T>> {
  const res = await fetch(base + path, {
    method, headers: { ...(options.token && { Authorization: `Bearer ${options.token}` }), ...(options.body !== undefined && { 'Content-Type': 'application/json' }), ...options.headers },
    ...(options.form ? { body: options.form } : options.body !== undefined && { body: JSON.stringify(options.body) }),
  });
  const text = await res.text();
  return { status: res.status, body: (text ? JSON.parse(text) : null) as T };
}
const login = async (email: string) => (await call<SessionView>('POST', '/auth/login', { body: { email, password: 'carona123' } })).body;
async function until<T>(get: () => Promise<T | null | undefined | false>, what: string): Promise<T> {
  for (let i = 0; i < 100; i++) { const v = await get(); if (v) return v; await new Promise((r) => setTimeout(r, 100)); }
  throw new Error(`Tempo esgotado esperando: ${what}`);
}

const ORIGIN = { lat: -23.5614, lng: -46.6559, label: 'Av. Paulista' };
const DESTINATION = { lat: -23.5874, lng: -46.6576, label: 'Parque Ibirapuera' };
let passenger: SessionView; let driver: SessionView; let admin: SessionView;

const online = (token: string, value: boolean) => call<{ driver: DriverMeView }>('POST', '/driver/availability', { token, body: { online: value, ...(value && { location: ORIGIN }) } });
const quote = async () => (await call<QuoteView>('POST', '/rides/quote', { token: passenger.accessToken, body: { origin: ORIGIN, destination: DESTINATION } })).body;
async function requestRide(extra: object = {}, key = randomUUID()) {
  const q = await quote();
  const methods = (await call<PaymentMethodView[]>('GET', '/payment-methods', { token: passenger.accessToken })).body;
  const body = { quoteId: q.id, categoryCode: 'ECONOMICO', paymentMethodId: methods.find((m) => m.type === 'PIX')!.id, ...extra };
  return { key, body, reply: await call<RideView>('POST', '/rides', { token: passenger.accessToken, headers: { 'Idempotency-Key': key }, body }) };
}
const offerFor = (token: string, rideId: string) => until(async () => { const { offer } = (await call<{ offer: OfferView | null }>('GET', '/driver/current', { token })).body; return offer?.rideId === rideId && offer; }, 'oferta');
const step = (rideId: string, action: string, body: object = {}) => call<RideView>('POST', `/driver/rides/${rideId}/${action}`, { token: driver.accessToken, body });

beforeAll(async () => {
  const { createApp } = (await import('../dist/app.js' as string)) as { createApp: () => Promise<NestExpressApplication> };
  app = await createApp();
  await app.listen(0, '127.0.0.1');
  base = `http://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}`;
  [passenger, driver, admin] = await Promise.all([login('passageiro@demo.carona'), login('motorista@demo.carona'), login('admin@demo.carona')]);
});
afterAll(async () => { for (const s of sockets) s.disconnect(); await app?.close(); });

describe('conta e acesso', () => {
  it('cadastra, recusa e-mail repetido e senha fraca', async () => {
    const body = { name: 'Bia Teste', email: 'bia@teste.carona', password: 'segura123' };
    const created = await call<SessionView>('POST', '/auth/register', { body });
    expect(created.status).toBe(201);
    expect(created.body.user.roles).toEqual(['PASSENGER']);
    expect((await call('POST', '/auth/register', { body })).status).toBe(409);
    const weak = await call('POST', '/auth/register', { body: { ...body, email: 'x@teste.carona', password: '123' } });
    expect(weak.status).toBe(422);
    expect(weak.body.error.fields).toHaveProperty('password');
  });
  it('recupera a senha por código e invalida a antiga', async () => {
    const { devCode } = (await call<{ devCode: string }>('POST', '/auth/password/forgot', { body: { email: 'bia@teste.carona' } })).body;
    expect((await call('POST', '/auth/password/reset', { body: { email: 'bia@teste.carona', code: devCode, password: 'novasenha1' } })).status).toBeLessThan(300);
    expect((await call('POST', '/auth/login', { body: { email: 'bia@teste.carona', password: 'segura123' } })).status).toBe(401);
    expect((await call('POST', '/auth/login', { body: { email: 'bia@teste.carona', password: 'novasenha1' } })).status).toBe(200);
  });
  it('protege rotas por sessão e por papel', async () => {
    expect((await call('GET', '/rides')).status).toBe(401);
    expect((await call('GET', '/admin/overview', { token: passenger.accessToken })).status).toBe(403);
    expect((await call('GET', '/admin/overview', { token: driver.accessToken })).status).toBe(403);
    expect((await call('GET', '/admin/overview', { token: admin.accessToken })).status).toBe(200);
  });
});

describe('corrida', () => {
  it('vai do pedido à avaliação, com aviso em tempo real e pagamento', async () => {
    const statuses: string[] = [];
    const socket = io(base, { transports: ['websocket'], auth: { token: passenger.accessToken } });
    sockets.push(socket);
    socket.on('ride:updated', (r: RideView) => statuses.push(r.status));
    await new Promise<void>((resolve, reject) => { socket.on('connect', resolve); socket.on('connect_error', reject); });

    expect((await online(driver.accessToken, true)).body.driver.online).toBe(true);
    const { reply, key, body } = await requestRide();
    expect(reply.status).toBe(201);
    const ride = reply.body;
    expect(ride.status).toBe('SEARCHING');

    // Repetir o mesmo pedido devolve a mesma corrida; um pedido novo é recusado.
    const repeated = await call<RideView>('POST', '/rides', { token: passenger.accessToken, headers: { 'Idempotency-Key': key }, body });
    expect(repeated.body.id).toBe(ride.id);
    expect((await requestRide()).reply.status).toBe(409);

    const offer = await offerFor(driver.accessToken, ride.id);
    expect(offer.earningCents).toBeLessThan(offer.fareCents);
    const accepts = await Promise.all([1, 2].map(() => call('POST', `/driver/offers/${offer.id}/accept`, { token: driver.accessToken })));
    expect(accepts.some((a) => a.status === 200)).toBe(true);

    expect((await step(ride.id, 'start')).status).toBe(409);
    expect((await step(ride.id, 'arrive')).body.status).toBe('ARRIVED');
    expect((await step(ride.id, 'complete')).status).toBe(409);
    expect((await step(ride.id, 'start')).body.status).toBe('IN_PROGRESS');
    expect((await call('POST', `/rides/${ride.id}/cancel`, { token: passenger.accessToken, body: { reason: 'Mudei de ideia' } })).status).toBe(409);
    expect((await step(ride.id, 'complete')).body.status).toBe('COMPLETED');

    const done = await until(async () => { const r = (await call<RideView>('GET', `/rides/${ride.id}`, { token: passenger.accessToken })).body; return r.payment?.status === 'PAID' && r; }, 'pagamento');
    expect(done.payment).toMatchObject({ simulated: true, amountCents: ride.totalCents });
    expect(done.commissionCents).toBeUndefined();
    await until(async () => statuses.includes('COMPLETED'), 'aviso de corrida finalizada');
    expect(statuses).toEqual(expect.arrayContaining(['ACCEPTED', 'ARRIVED', 'IN_PROGRESS', 'COMPLETED']));

    const rate = () => call('POST', `/rides/${ride.id}/rating`, { token: passenger.accessToken, body: { stars: 5 } });
    expect((await rate()).status).toBeLessThan(300);
    expect((await rate()).status).toBe(409);
    const detail = (await call<{ ride: RideView; events: { to: string }[] }>('GET', `/admin/rides/${ride.id}`, { token: admin.accessToken })).body;
    expect(detail.events.map((e) => e.to)).toEqual(['SEARCHING', 'ACCEPTED', 'ARRIVED', 'IN_PROGRESS', 'COMPLETED']);
    expect(detail.ride.commissionCents! + detail.ride.driverEarningCents!).toBe(ride.fareCents);
  });

  it('esconde a corrida de quem não participa', async () => {
    const list = (await call<Page<RideView>>('GET', '/rides', { token: passenger.accessToken })).body;
    const outsider = await call<SessionView>('POST', '/auth/login', { body: { email: 'bia@teste.carona', password: 'novasenha1' } });
    expect([403, 404]).toContain((await call('GET', `/rides/${list.items[0]!.id}`, { token: outsider.body.accessToken })).status);
  });

  it('volta para a busca quando o motorista desiste e permite cancelar', async () => {
    const ride = (await requestRide()).reply.body;
    const offer = await offerFor(driver.accessToken, ride.id);
    await call('POST', `/driver/offers/${offer.id}/accept`, { token: driver.accessToken });
    expect((await step(ride.id, 'release', { reason: 'Problema no veículo' })).status).toBeLessThan(300);
    const state = async () => (await call<RideView>('GET', `/rides/${ride.id}`, { token: passenger.accessToken })).body;
    expect(await state()).toMatchObject({ status: 'SEARCHING', driver: null });
    expect((await call('POST', `/rides/${ride.id}/cancel`, { token: passenger.accessToken, body: { reason: 'Demorou' } })).status).toBe(200);
    expect((await state()).status).toBe('CANCELLED');
  });

  it('aplica o cupom e registra o subsídio', async () => {
    const { reply } = await requestRide({ couponCode: 'BEMVINDO' });
    expect(reply.body.discountCents).toBeGreaterThan(0);
    expect(reply.body.totalCents).toBe(reply.body.fareCents - reply.body.discountCents);
    await call('POST', `/rides/${reply.body.id}/cancel`, { token: passenger.accessToken, body: { reason: 'Só um teste' } });
    await online(driver.accessToken, false);
  });
});

describe('reservas e cartão', () => {
  const HOUR = 3_600_000;
  const service = async () => {
    const { ReservationsService } = (await import('../dist/rides/reservations.service.js' as string)) as { ReservationsService: new () => { startDue: () => Promise<void> } };
    const { PrismaService } = (await import('../dist/common/prisma.service.js' as string)) as { PrismaService: new () => { reservation: { update: (a: object) => Promise<unknown> } } };
    return { reservations: app.get(ReservationsService), prisma: app.get(PrismaService) };
  };
  async function reserve(ahead: number, key = randomUUID()) {
    const q = await quote();
    const method = (await call<PaymentMethodView[]>('GET', '/payment-methods', { token: passenger.accessToken })).body.find((m) => m.type === 'PIX')!;
    const body = { quoteId: q.id, categoryCode: 'ECONOMICO', paymentMethodId: method.id, scheduledFor: new Date(Date.now() + ahead).toISOString() };
    return { fare: q.options.find((o) => o.code === 'ECONOMICO')!.fareCents, body, key, reply: await call<ReservationView>('POST', '/reservations', { token: passenger.accessToken, headers: { 'Idempotency-Key': key }, body }) };
  }
  const list = async () => (await call<ReservationView[]>('GET', '/reservations', { token: passenger.accessToken })).body;

  it('valida o horário, não duplica e deixa cancelar', async () => {
    expect((await reserve(5 * 60_000)).reply.status).toBe(422);
    expect((await reserve(31 * 24 * HOUR)).reply.status).toBe(422);
    const { reply, body, key, fare } = await reserve(3 * HOUR);
    expect(reply.status).toBe(201);
    expect(reply.body).toMatchObject({ status: 'SCHEDULED', fareCents: fare, rideId: null });
    const again = await call<ReservationView>('POST', '/reservations', { token: passenger.accessToken, headers: { 'Idempotency-Key': key }, body });
    expect(again.body.id).toBe(reply.body.id);
    expect((await reserve(3 * HOUR + 60_000)).reply.status).toBe(409);
    expect((await call('POST', `/reservations/${reply.body.id}/cancel`, { token: driver.accessToken })).status).toBe(404);
    expect((await call<ReservationView>('POST', `/reservations/${reply.body.id}/cancel`, { token: passenger.accessToken })).body.status).toBe('CANCELLED');
    expect(await list()).toHaveLength(0);
  });
  it('vira uma corrida só perto do horário, com o preço combinado', async () => {
    const { reservations, prisma } = await service();
    const { reply, fare } = await reserve(2 * HOUR);
    await reservations.startDue();
    expect((await list())[0]?.status).toBe('SCHEDULED');
    const scheduledFor = new Date(Date.now() + 5 * 60_000);
    await prisma.reservation.update({ where: { id: reply.body.id }, data: { scheduledFor } });
    await Promise.all([reservations.startDue(), reservations.startDue()]);
    const ride = await until(async () => (await call<{ ride: RideView | null }>('GET', '/rides/active', { token: passenger.accessToken })).body.ride, 'corrida da reserva');
    expect(ride).toMatchObject({ status: 'SEARCHING', fareCents: fare, scheduledFor: scheduledFor.toISOString() });
    expect(await list()).toHaveLength(0);
    expect((await call('POST', `/reservations/${reply.body.id}/cancel`, { token: passenger.accessToken })).status).toBe(409);

    // Outra reserva na mesma hora espera a corrida atual e, passado o horário, falha dizendo o motivo.
    const second = await reserve(4 * HOUR);
    await prisma.reservation.update({ where: { id: second.reply.body.id }, data: { scheduledFor: new Date(Date.now() + 60_000) } });
    await reservations.startDue();
    expect((await list())[0]?.status).toBe('SCHEDULED');
    await prisma.reservation.update({ where: { id: second.reply.body.id }, data: { scheduledFor: new Date(Date.now() - 60_000) } });
    await reservations.startDue();
    expect((await list())[0]).toMatchObject({ status: 'FAILED', failureReason: 'Você estava em outra corrida no horário da reserva.' });
    await call('POST', `/rides/${ride.id}/cancel`, { token: passenger.accessToken, body: { reason: 'Mudei de ideia' } });
  });
  it('guarda o país do cartão e recusa país inexistente', async () => {
    const card = { type: 'CARD', token: `sim_${randomUUID()}`, brand: 'Visa', last4: '4242', expMonth: 12, expYear: 2030 };
    const add = (extra: object) => call<PaymentMethodView>('POST', '/payment-methods', { token: passenger.accessToken, body: { ...card, ...extra } });
    expect((await add({ country: 'ZZ' })).status).toBe(422);
    expect((await add({})).status).toBe(422);
    const { body } = await add({ country: 'PT' });
    expect(body).toMatchObject({ country: 'PT', last4: '4242' });
    await call('DELETE', `/payment-methods/${body.id}`, { token: passenger.accessToken });
  });
});

describe('segurança', () => {
  it('compartilha sem expor dados, confere o código de embarque e avisa a central', async () => {
    const p = passenger.accessToken;
    const d = driver.accessToken;
    expect((await call<{ boardingCode: boolean }>('PUT', '/me/safety', { token: p, body: { boardingCode: true } })).body.boardingCode).toBe(true);
    await online(d, true);
    const ride = (await requestRide()).reply.body;
    const offer = await offerFor(d, ride.id);
    await call('POST', `/driver/offers/${offer.id}/accept`, { token: d });
    const mine = (await call<RideView>('GET', `/rides/${ride.id}`, { token: p })).body;
    expect(mine.boardingCode).toMatch(/^\d{4}$/);
    expect((await call<RideView>('GET', `/driver/rides/${ride.id}`, { token: d })).body).toMatchObject({ boardingCode: null, needsBoardingCode: true });

    const share = () => call<{ token: string }>('POST', `/rides/${ride.id}/share`, { token: p });
    const { token } = (await share()).body;
    expect((await share()).body.token).toBe(token);
    const open = () => call<SharedRideView>('GET', `/shared/${token}`);
    const view = (await open()).body;
    expect(view).toMatchObject({ status: 'ACCEPTED', sharedBy: 'Lia', driver: { name: 'Marina' }, vehicle: { plate: 'DEM1A01' } });
    expect(JSON.stringify(view)).not.toMatch(/Cents|phone|Monteiro|Prado|boardingCode/);
    const outsider = (await login('admin@demo.carona')).accessToken;
    expect((await call('POST', `/rides/${ride.id}/share`, { token: outsider })).status).toBe(404);

    await step(ride.id, 'arrive');
    expect((await step(ride.id, 'start')).status).toBe(422);
    const wrong = mine.boardingCode === '0000' ? '1111' : '0000';
    expect((await step(ride.id, 'start', { code: wrong })).status).toBe(422);
    expect((await step(ride.id, 'start', { code: mine.boardingCode })).body.status).toBe('IN_PROGRESS');

    const sos = () => call<{ id: string; status: string }>('POST', '/emergencies', { token: p, body: { rideId: ride.id, location: { lat: ORIGIN.lat, lng: ORIGIN.lng } } });
    const [first, second] = await Promise.all([sos(), sos()]);
    expect(first.body.id).toBe(second.body.id);
    const list = (await call<Page<{ id: string; ride: { id: string }; person: { name: string } }>>('GET', '/admin/emergencies?status=OPEN', { token: admin.accessToken })).body;
    expect(list.items).toHaveLength(1);
    expect(list.items[0]).toMatchObject({ id: first.body.id, ride: { id: ride.id } });
    expect((await call('GET', '/admin/emergencies', { token: p })).status).toBe(403);
    const resolve = () => call('POST', `/admin/emergencies/${first.body.id}/resolve`, { token: admin.accessToken, body: { reason: 'Falamos com a passageira' } });
    expect((await resolve()).status).toBe(204);
    expect((await resolve()).status).toBe(409);

    await step(ride.id, 'complete');
    expect((await open()).body).toMatchObject({ status: 'COMPLETED', tracking: null, origin: null });
    await call('DELETE', `/rides/${ride.id}/share`, { token: p });
    expect((await open()).status).toBe(404);
    await call('PUT', '/me/safety', { token: p, body: { boardingCode: false } });
  });

  it('só um aparelho por vez move o carro', async () => {
    const connect = () => { const s = io(base, { transports: ['websocket'], auth: { token: driver.accessToken }, forceNew: true }); sockets.push(s); return new Promise<Socket>((resolve, reject) => { s.on('connect', () => resolve(s)); s.on('connect_error', reject); }); };
    const send = (s: Socket, lat: number) => s.timeout(3000).emitWithAck('driver:location', { lat, lng: ORIGIN.lng }) as Promise<{ ok: boolean; error?: string }>;
    const [a, b] = [await connect(), await connect()];
    expect(await send(a, ORIGIN.lat)).toEqual({ ok: true });
    expect(await send(b, ORIGIN.lat + 0.01)).toEqual({ ok: false, error: 'OTHER_DEVICE' });
    a.disconnect();
    await new Promise((r) => setTimeout(r, 900));
    expect(await send(b, ORIGIN.lat + 0.01)).toEqual({ ok: true });
    await online(driver.accessToken, false);
  });

  it('guarda até cinco contatos de confiança', async () => {
    const add = (n: number) => call<unknown[]>('POST', '/me/contacts', { token: passenger.accessToken, body: { name: `Contato ${n}`, phone: `(11) 91234-567${n}` } });
    for (let n = 1; n <= 5; n++) expect((await add(n)).body).toHaveLength(n);
    expect((await add(6)).status).toBe(409);
    expect((await call<unknown[]>('GET', '/me/contacts', { token: driver.accessToken })).body).toHaveLength(0);
  });
});

describe('alertas de trânsito', () => {
  const place = (token: string, lat = ORIGIN.lat) => call('POST', '/driver/availability', { token, body: { online: true, location: { lat, lng: ORIGIN.lng } } });
  const report = (token: string, type: string) => call<RoadAlertReportView>('POST', '/road-alerts', { token, body: { type } });
  const vote = (token: string, id: string, present: boolean) => call<RoadAlertView>('POST', `/road-alerts/${id}/vote`, { token, body: { present } });
  const near = async (token: string, lat = ORIGIN.lat) => (await call<RoadAlertView[]>('GET', `/road-alerts?lat=${lat}&lng=${ORIGIN.lng}`, { token })).body;
  let drivers: string[];
  beforeAll(async () => {
    drivers = (await Promise.all(['motorista', 'robo1', 'robo2', 'robo3'].map((name) => login(`${name}@demo.carona`)))).map((s) => s.accessToken);
    await Promise.all(drivers.map((token, i) => place(token, ORIGIN.lat + i * 0.0002)));
  });

  it('só entra no mapa com motoristas suficientes, e o passageiro só vê', async () => {
    const p = passenger.accessToken;
    const [d1, d2, d3, d4] = drivers as [string, string, string, string];
    const socket = io(base, { transports: ['websocket'], auth: { token: p }, forceNew: true });
    sockets.push(socket);
    const received: Record<string, unknown>[] = [];
    const removed: string[] = [];
    socket.on('alert:updated', (x: Record<string, unknown>) => received.push(x));
    socket.on('alert:removed', (x: { id: string }) => removed.push(x.id));
    await new Promise<void>((resolve, reject) => { socket.on('connect', resolve); socket.on('connect_error', reject); });

    expect((await report(p, 'ACCIDENT')).status).toBe(403);
    expect((await report(d1, 'BLITZ')).status).toBe(422);
    const { body: first } = await report(d1, 'ACCIDENT');
    const { id } = first.alert;
    expect(first).toMatchObject({ published: false, needed: 3, alert: { reports: 1 } });
    // O mesmo motorista não conta duas vezes.
    expect((await report(d1, 'ACCIDENT')).body.alert.reports).toBe(1);
    expect((await vote(d2, id, true)).status).toBe(404);
    expect((await report(d2, 'ACCIDENT')).body).toMatchObject({ published: false, alert: { id, reports: 2 } });
    expect(await near(p)).toHaveLength(0);
    expect(received).toHaveLength(0);

    expect((await report(d3, 'ACCIDENT')).body).toMatchObject({ published: true, alert: { id, reports: 3 } });
    await until(async () => received.length > 0, 'alerta em tempo real');
    expect(Object.keys(received[0]!).sort()).toEqual(['createdAt', 'expiresAt', 'id', 'lat', 'lng', 'reports', 'type']);
    expect((await near(p)).map((x) => x.id)).toEqual([id]);
    expect(await near(p, ORIGIN.lat + 1)).toHaveLength(0);

    expect((await vote(p, id, false)).status).toBe(403);
    await vote(d1, id, false);
    await vote(d2, id, false);
    expect(await near(p)).toHaveLength(1);
    await vote(d4, id, false);
    expect(await near(p)).toHaveLength(0);
    await until(async () => removed.includes(id), 'fim do alerta');
  });
  it('soma avisos simultâneos, deixa a administração remover, limita a quantidade e exige motorista disponível', async () => {
    const together = await Promise.all(drivers.slice(0, 3).map((token) => report(token, 'WORKS')));
    const { id } = together[0]!.body.alert;
    expect(together.map((r) => r.body.alert.id)).toEqual([id, id, id]);
    expect(together.filter((r) => r.body.published)).toHaveLength(1);
    const remove = (token: string) => call('POST', `/admin/road-alerts/${id}/remove`, { token, body: { reason: 'Aviso falso' } });
    expect((await remove(passenger.accessToken)).status).toBe(403);
    expect((await remove(admin.accessToken)).status).toBe(204);
    expect(await near(passenger.accessToken)).toHaveLength(0);

    const last = drivers[3]!;
    const statuses: number[] = [];
    for (const type of ['FLOOD', 'HAZARD', 'CLOSURE', 'TRAFFIC', 'WORKS', 'ACCIDENT']) statuses.push((await report(last, type)).status);
    expect(statuses).toEqual([200, 200, 200, 200, 200, 429]);
    await Promise.all(drivers.map((token) => online(token, false)));
    expect((await report(last, 'FLOOD')).status).toBe(409);
  });
});

describe('cadastro de motorista', () => {
  it('só libera depois da análise da administração', async () => {
    const { accessToken: token, user } = (await call<SessionView>('POST', '/auth/register', { body: { name: 'Rui Teste', email: 'rui@teste.carona', password: 'segura123' } })).body;
    const bad = await call('PUT', '/driver/profile', { token, body: { cpf: '11111111111', birthDate: '1990-05-10', cnhNumber: '12345678901', cnhCategory: 'B', cnhExpiresAt: '2035-01-01' } });
    expect(bad.body.error.fields).toHaveProperty('cpf');
    expect((await call('PUT', '/driver/profile', { token, body: { cpf: '39053344705', birthDate: '1990-05-10', cnhNumber: '12345678901', cnhCategory: 'B', cnhExpiresAt: '2035-01-01' } })).status).toBe(200);
    expect((await call('PUT', '/driver/vehicle', { token, body: { type: 'CAR', make: 'Fiat', model: 'Argo', year: 2022, color: 'Branco', plate: 'TST1A23' } })).status).toBe(200);

    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
    const send = (type: string, content: Buffer, name = 'foto.png', mime = 'image/png') => { const form = new FormData(); form.append('type', type); form.append('file', new Blob([new Uint8Array(content)], { type: mime }), name); return call<{ driver: DriverMeView }>('POST', '/driver/documents', { token, form }); };
    expect((await send('CNH', Buffer.from('<script>alert(1)</script>'))).status).toBeGreaterThanOrEqual(400);
    let me!: DriverMeView;
    for (const type of ['CNH', 'CRLV', 'PROFILE_PHOTO', 'CRIMINAL_RECORD']) { const r = await send(type, png); expect(r.status).toBeLessThan(300); me = r.body.driver; }
    expect(me.status).toBe('IN_REVIEW');
    expect(me.cpfMasked).not.toContain('390');
    expect((await online(token, true)).status).toBeGreaterThanOrEqual(400);

    const approve = (status: string) => call('POST', `/admin/drivers/${user.id}/status`, { token: admin.accessToken, body: { status } });
    expect((await approve('APPROVED')).status).toBe(409);
    for (const d of me.documents) expect((await call('POST', `/admin/documents/${d.id}/review`, { token: admin.accessToken, body: { decision: 'APPROVED' } })).status).toBe(204);
    expect((await call('POST', `/admin/vehicles/${me.vehicle!.id}/review`, { token: admin.accessToken, body: { decision: 'APPROVED', categories: ['ECONOMICO'] } })).status).toBe(204);
    await approve('APPROVED');
    const renewed = (await call<SessionView>('POST', '/auth/login', { body: { email: 'rui@teste.carona', password: 'segura123' } })).body.accessToken;
    expect((await online(renewed, true)).body.driver).toMatchObject({ status: 'APPROVED', online: true });

    expect((await call('POST', `/admin/drivers/${user.id}/status`, { token: admin.accessToken, body: { status: 'SUSPENDED', reason: 'Teste de suspensão' } })).status).toBe(204);
    expect((await online(renewed, true)).status).toBeGreaterThanOrEqual(400);
  });
});
