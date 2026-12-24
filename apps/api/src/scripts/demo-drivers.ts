/**
 * Motoristas-robô para a demonstração: ficam disponíveis no centro de São Paulo, aceitam corridas
 * e percorrem a rota usando a mesma API e o mesmo WebSocket do aplicativo do motorista.
 * Uso: npm run demo:drivers [-- <lat> <lng>]
 */
import { bearingDegrees, type ClientEvents, decodePolyline, type LatLng, type OfferView, pathLength, pointAlong, type RideView, type ServerEvents, type SessionView } from '@carona/shared';
import { io, type Socket } from 'socket.io-client';

const API = process.env['API_URL'] ?? 'http://localhost:3333';
const SPEED_MPS = Number(process.env['DEMO_SPEED_MPS'] ?? 22);
const TICK_MS = 1000;
const center: LatLng = { lat: Number(process.argv[2] ?? -23.5614), lng: Number(process.argv[3] ?? -46.6559) };
const BOTS = [
  { email: 'robo1@demo.carona', dLat: 0.004, dLng: 0.003 }, { email: 'robo2@demo.carona', dLat: -0.005, dLng: 0.006 }, { email: 'robo3@demo.carona', dLat: 0.002, dLng: -0.006 },
];
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

class Bot {
  private session!: SessionView;
  private socket!: Socket<ServerEvents, ClientEvents>;
  private busy = false;
  constructor(private readonly email: string, private pos: LatLng) {}

  async run() {
    this.session = await this.call<SessionView>('POST', '/auth/login', { email: this.email, password: 'carona123' });
    await this.call('POST', '/driver/availability', { online: true, location: this.pos });
    this.socket = io(API, { transports: ['websocket'], auth: (cb) => cb({ token: this.session.accessToken }) });
    this.socket.on('connect_error', () => void this.refresh().then(() => this.socket.connect(), () => undefined));
    this.socket.on('offer:new', (offer) => void this.handle(offer).catch((e: Error) => this.log(`erro: ${e.message}`)).finally(() => { this.busy = false; }));
    this.log('disponível');
    const { ride, offer } = await this.call<{ ride: RideView | null; offer: OfferView | null }>('GET', '/driver/current');
    if (ride) { this.busy = true; await this.drive(ride).finally(() => { this.busy = false; }); } else if (offer) void this.handle(offer);
    for (;;) {
      if (!this.busy) this.send(null);
      await wait(4000);
    }
  }

  private async handle(offer: OfferView) {
    this.busy = true;
    this.log(`oferta: ${offer.origin.label} até ${offer.destination.label}`);
    await wait(2000);
    await this.drive(await this.call<RideView>('POST', `/driver/offers/${offer.id}/accept`));
  }

  private async drive(ride: RideView) {
    const base = `/driver/rides/${ride.id}`;
    if (ride.status === 'ACCEPTED') {
      this.send(null);
      const route = (await this.call<RideView>('GET', base)).tracking?.polyline;
      if (!(await this.follow(route ? decodePolyline(route) : [this.pos, ride.origin], ride.id))) return;
      this.pos = { lat: ride.origin.lat, lng: ride.origin.lng };
      this.send(null);
      await wait(1200);
      ride = await this.call<RideView>('POST', `${base}/arrive`);
      this.log('chegou ao embarque');
      await wait(4000);
    }
    if (ride.status === 'ARRIVED') ride = await this.call<RideView>('POST', `${base}/start`);
    if (!(await this.follow(decodePolyline(ride.polyline), ride.id))) return;
    await this.call('POST', `${base}/complete`);
    await this.call('POST', `/rides/${ride.id}/rating`, { stars: 5, tags: [] });
    this.log('viagem finalizada');
  }

  /** Percorre o caminho; para se a corrida for cancelada no meio. */
  private async follow(path: LatLng[], rideId: string): Promise<boolean> {
    let cancelled = false;
    const onUpdate = (r: RideView) => { if (r.id === rideId && r.status === 'CANCELLED') cancelled = true; };
    this.socket.on('ride:updated', onUpdate);
    const total = pathLength(path);
    for (let m = 0; m < total && !cancelled; m += (SPEED_MPS * TICK_MS) / 1000) {
      const next = pointAlong(path, m);
      const heading = bearingDegrees(this.pos, next);
      this.pos = next;
      this.send(heading);
      await wait(TICK_MS);
    }
    this.socket.off('ride:updated', onUpdate);
    if (cancelled) this.log('corrida cancelada');
    else this.pos = path[path.length - 1] ?? this.pos;
    return !cancelled;
  }

  private send(heading: number | null) {
    this.socket.volatile.emit('driver:location', { ...this.pos, heading });
  }
  private async refresh() {
    this.session = await this.call<SessionView>('POST', '/auth/refresh', { refreshToken: this.session.refreshToken });
  }
  private async call<T>(method: string, path: string, body?: unknown, retry = true): Promise<T> {
    const res = await fetch(API + path, {
      method, headers: { 'Content-Type': 'application/json', ...(this.session && { Authorization: `Bearer ${this.session.accessToken}` }) }, ...(body !== undefined && { body: JSON.stringify(body) }),
    });
    if (res.status === 401 && retry && this.session && path !== '/auth/refresh') {
      await this.refresh();
      return this.call(method, path, body, false);
    }
    const data = res.status === 204 ? null : ((await res.json()) as { error?: { message: string } });
    if (!res.ok) throw new Error(`${method} ${path}: ${data?.error?.message ?? res.status}`);
    return data as T;
  }
  private log(message: string) {
    console.log(`[${this.email}] ${message}`);
  }
}

await Promise.all(BOTS.map((b) => new Bot(b.email, { lat: center.lat + b.dLat, lng: center.lng + b.dLng }).run()));
