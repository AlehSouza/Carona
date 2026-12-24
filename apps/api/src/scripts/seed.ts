import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import argon2 from 'argon2';
import { calculateFare, encodePolyline, REQUIRED_DOCUMENTS, splitFare } from '@carona/shared';
import { env, isProduction } from '../common/config.js';
import { CryptoService } from '../common/crypto.service.js';
import { PrismaService } from '../common/prisma.service.js';
import { StorageService } from '../storage/storage.service.js';

const prisma = new PrismaService();
const crypto = new CryptoService();
const storage = new StorageService();

const CATEGORIES = [
  { code: 'ECONOMICO', name: 'Econômico', description: 'O melhor preço para o dia a dia', vehicleType: 'CAR', seats: 4, baseFareCents: 350, perKmCents: 165, perMinuteCents: 28, minimumFareCents: 790, commissionBps: 2000, minVehicleYear: 2012, sortOrder: 1 },
  { code: 'COMFORT', name: 'Comfort', description: 'Carros mais novos e espaçosos', vehicleType: 'CAR', seats: 4, baseFareCents: 480, perKmCents: 215, perMinuteCents: 36, minimumFareCents: 1090, commissionBps: 2000, minVehicleYear: 2018, sortOrder: 2 },
  { code: 'EXECUTIVO', name: 'Executivo', description: 'Sedãs premium e motoristas nota alta', vehicleType: 'CAR', seats: 4, baseFareCents: 890, perKmCents: 330, perMinuteCents: 58, minimumFareCents: 1990, commissionBps: 2200, minVehicleYear: 2021, sortOrder: 3 },
  { code: 'MOTO', name: 'Moto', description: 'Um passageiro, capacete incluso', vehicleType: 'MOTO', seats: 1, baseFareCents: 250, perKmCents: 110, perMinuteCents: 18, minimumFareCents: 590, commissionBps: 1800, minVehicleYear: 2016, sortOrder: 4 },
] as const;

/** Tudo aqui é fictício: nomes terminam em "(demo)" e as contas ficam marcadas com isDemo. */
export const DEMO_PASSWORD = 'carona123';
const DEMO_DRIVERS = [
  { name: 'Marina Prado (demo)', email: 'motorista@demo.carona', cpf: '52998224725', cnh: 'AB', v: ['CAR', 'Chevrolet', 'Onix', 2021, 'Prata', 'DEM1A01'], cats: ['ECONOMICO', 'COMFORT'] },
  { name: 'Tadeu Nogueira (demo)', email: 'robo1@demo.carona', cpf: '11144477735', cnh: 'B', v: ['CAR', 'Hyundai', 'HB20', 2017, 'Branco', 'DEM1A02'], cats: ['ECONOMICO'] },
  { name: 'Iara Bittencourt (demo)', email: 'robo2@demo.carona', cpf: '12345678909', cnh: 'B', v: ['CAR', 'Toyota', 'Corolla', 2023, 'Preto', 'DEM1A03'], cats: ['ECONOMICO', 'COMFORT', 'EXECUTIVO'] },
  { name: 'Caio Valença (demo)', email: 'robo3@demo.carona', cpf: '98765432100', cnh: 'A', v: ['MOTO', 'Honda', 'CG 160', 2020, 'Vermelha', 'DEM1A04'], cats: ['MOTO'] },
] as const;

const PLACES = [
  ['Praça da Sé', 'Sé, São Paulo', -23.5505, -46.6333],
  ['MASP', 'Avenida Paulista, 1578, Bela Vista', -23.5614, -46.6559],
  ['Parque Ibirapuera', 'Vila Mariana, São Paulo', -23.5874, -46.6576],
  ['Estação da Luz', 'Luz, São Paulo', -23.5343, -46.6353],
  ['Beco do Batman', 'Vila Madalena, São Paulo', -23.5566, -46.6868],
] as const;

async function main() {
  await prisma.$connect();
  for (const c of CATEGORIES) await prisma.rideCategory.upsert({ where: { code: c.code }, create: c, update: {} });

  const adminEmail = process.env['ADMIN_EMAIL'] ?? (isProduction ? '' : 'admin@demo.carona');
  const adminPassword = process.env['ADMIN_PASSWORD'] ?? (isProduction ? '' : DEMO_PASSWORD);
  if (adminEmail && adminPassword) {
    await prisma.user.upsert({
      where: { email: adminEmail }, update: {},
      create: { name: 'Administração', email: adminEmail, passwordHash: await argon2.hash(adminPassword), roles: ['ADMIN'], isDemo: !process.env['ADMIN_EMAIL'] },
    });
  }
  if (!env.DEMO_MODE) {
    console.log('Categorias prontas. Dados fictícios só são criados com DEMO_MODE=true.');
    return;
  }

  const passwordHash = await argon2.hash(DEMO_PASSWORD);
  const passenger = await prisma.user.upsert({
    where: { email: 'passageiro@demo.carona' }, update: {},
    create: { name: 'Lia Monteiro (demo)', email: 'passageiro@demo.carona', passwordHash, isDemo: true, paymentMethods: { create: [
      { type: 'PIX', isDefault: true },
      { type: 'CARD', brand: 'Visa', last4: '4242', holder: 'LIA DEMO', expMonth: 12, expYear: 2030, token: `sim_${randomUUID()}` },
      { type: 'CASH' },
    ] } },
    include: { paymentMethods: true },
  });

  const drivers: { id: string; vehicleId: string; cats: readonly string[] }[] = [];
  for (const d of DEMO_DRIVERS) {
    const existing = await prisma.driverProfile.findFirst({ where: { user: { email: d.email } } });
    if (existing) { drivers.push({ id: existing.userId, vehicleId: existing.activeVehicleId!, cats: d.cats }); continue; }
    const user = await prisma.user.create({ data: { name: d.name, email: d.email, passwordHash, roles: ['PASSENGER', 'DRIVER'], isDemo: true } });
    await prisma.driverProfile.create({ data: {
      userId: user.id, cpfEncrypted: crypto.encrypt(d.cpf), cpfHash: crypto.fingerprint(`cpf:${d.cpf}`), cnhEncrypted: crypto.encrypt('00000000000'),
      cnhCategory: d.cnh, cnhExpiresAt: new Date('2035-01-01'), birthDate: new Date('1990-01-01'), status: 'APPROVED', approvedAt: new Date(),
    } });
    const [type, make, model, year, color, plate] = d.v;
    const vehicle = await prisma.vehicle.create({ data: { driverId: user.id, type, make, model, year, color, plate, status: 'APPROVED', categories: [...d.cats] } });
    await prisma.driverProfile.update({ where: { userId: user.id }, data: { activeVehicleId: vehicle.id } });
    for (const t of REQUIRED_DOCUMENTS) {
      const { key, mimeType } = await storage.save(`drivers/${user.id}`, demoPdf(`Documento fictício: ${t}`));
      await prisma.driverDocument.create({ data: { driverId: user.id, type: t, storageKey: key, mimeType, sizeBytes: 0, status: 'APPROVED', vehicleId: t === 'CRLV' ? vehicle.id : null } });
    }
    drivers.push({ id: user.id, vehicleId: vehicle.id, cats: d.cats });
  }

  const coupons = [
    { code: 'BEMVINDO', description: '50% na primeira corrida, até R$ 15', type: 'PERCENT', value: 50, maxDiscountCents: 1500, perUserLimit: 1 },
    { code: 'CARONA5', description: 'R$ 5 de desconto acima de R$ 15', type: 'FIXED', value: 500, minFareCents: 1500, perUserLimit: 5 },
  ] as const;
  for (const c of coupons) await prisma.coupon.upsert({ where: { code: c.code }, update: {}, create: { ...c, startsAt: new Date(), expiresAt: new Date(Date.now() + 180 * 86_400_000) } });

  if ((await prisma.ride.count()) === 0) await seedHistory(passenger.id, passenger.paymentMethods, drivers);
  console.log(`Dados fictícios prontos. Senha de todas as contas: ${DEMO_PASSWORD}
  Passageiro: passageiro@demo.carona
  Motorista:  motorista@demo.carona
  Admin:      admin@demo.carona`);
}

/** Corridas fictícias das últimas duas semanas, para os relatórios não abrirem vazios. */
async function seedHistory(passengerId: string, methods: { id: string; type: string }[], drivers: { id: string; vehicleId: string; cats: readonly string[] }[]) {
  const stars = [5, 5, 4, 5, 5, 3, 5, 4];
  for (let i = 0; i < 42; i++) {
    const cat = CATEGORIES[[0, 0, 1, 0, 3, 2][i % 6]!]!;
    const able = drivers.filter((d) => d.cats.includes(cat.code));
    const driver = able[i % able.length]!;
    const [a, b] = [PLACES[i % PLACES.length]!, PLACES[(i * 2 + 1) % PLACES.length]!];
    const [from, to] = a === b ? [a, PLACES[(i + 1) % PLACES.length]!] : [a, b];
    const distanceM = Math.round(Math.hypot(from[2] - to[2], (from[3] - to[3]) * 0.917) * 111_000 * 1.35);
    const durationS = Math.round(distanceM / 6.2);
    const start = new Date(Date.now() - (i % 14) * 86_400_000 - (1 + ((i * 5) % 9)) * 3600_000);
    const end = new Date(start.getTime() + durationS * 1000 + 420_000);
    const fareCents = calculateFare(cat, distanceM, durationS);
    const method = methods[i % methods.length]!;
    const cancelled = i % 9 === 8;
    const split = splitFare(fareCents, 0, cat.commissionBps);
    await prisma.ride.create({ data: {
      passengerId, driverId: cancelled ? null : driver.id, vehicleId: cancelled ? null : driver.vehicleId, categoryCode: cat.code, commissionBps: cat.commissionBps, idempotencyKey: randomUUID(),
      status: cancelled ? 'CANCELLED' : 'COMPLETED', originLabel: from[0], originAddress: from[1], originLat: from[2], originLng: from[3], destLabel: to[0], destAddress: to[1], destLat: to[2], destLng: to[3],
      distanceM, durationS, polyline: encodePolyline([{ lat: from[2], lng: from[3] }, { lat: to[2], lng: to[3] }]), fareCents, paymentMethodId: method.id,
      requestedAt: start, searchingSince: start,
      ...(cancelled ? { cancelledAt: new Date(start.getTime() + 60_000), cancelledBy: 'PASSENGER', cancelReason: 'Mudei de ideia' } : {
        acceptedAt: new Date(start.getTime() + 20_000), arrivedAt: new Date(start.getTime() + 300_000), startedAt: new Date(start.getTime() + 420_000), completedAt: end,
        payment: { create: { paymentMethodId: method.id, amountCents: fareCents, status: 'PAID', provider: 'simulated', providerRef: 'sim_demo', attempts: 1, paidAt: end } },
        transactions: { create: [
          { type: 'CHARGE', amountCents: fareCents, createdAt: end }, { type: 'COMMISSION', amountCents: split.commissionCents, createdAt: end }, { type: 'DRIVER_EARNING', amountCents: split.driverEarningCents, createdAt: end },
        ] },
        ratings: { create: [
          { fromUserId: passengerId, toUserId: driver.id, stars: stars[i % 8]!, tags: i % 3 ? ['Direção segura'] : ['Carro limpo', 'Simpatia'], createdAt: end }, { fromUserId: driver.id, toUserId: passengerId, stars: 5, tags: [], createdAt: end },
        ] },
      }),
    } });
    if (!cancelled) {
      await prisma.user.update({ where: { id: driver.id }, data: { ratingSum: { increment: stars[i % 8]! }, ratingCount: { increment: 1 } } });
      await prisma.user.update({ where: { id: passengerId }, data: { ratingSum: { increment: 5 }, ratingCount: { increment: 1 } } });
    }
  }
}

function demoPdf(text: string): Buffer {
  const ascii = text.normalize('NFD').replace(/[^\x20-\x7e]/g, '');
  const stream = `BT /F1 18 Tf 40 120 Td (${ascii}) Tj ET`;
  const objs = [
    '<</Type/Catalog/Pages 2 0 R>>', '<</Type/Pages/Kids[3 0 R]/Count 1>>', '<</Type/Page/Parent 2 0 R/MediaBox[0 0 480 240]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>',
    `<</Length ${stream.length}>>stream\n${stream}\nendstream`, '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>',
  ];
  let out = '%PDF-1.4\n';
  const offsets = objs.map((o, i) => { const at = out.length; out += `${i + 1} 0 obj${o}endobj\n`; return at; });
  const xref = out.length;
  out += `xref\n0 6\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}trailer<</Size 6/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(out, 'latin1');
}

await main().finally(() => prisma.$disconnect());
