import { z } from 'zod';
import { COUNTRY_NAME } from './countries.js';
import {
  CATEGORY_CODES,
  COUPON_TYPES,
  DOCUMENT_TYPES,
  ROAD_ALERT_TYPES,
  TICKET_CATEGORIES,
  TICKET_STATUSES,
  VEHICLE_TYPES,
} from './enums.js';
import { isCardExpired, isValidCpf, normalizePhone, normalizePlate, onlyDigits, PLATE_REGEX } from './validators.js';

// ---------- Tipos básicos ----------
export const emailSchema = z.string().trim().toLowerCase().pipe(z.email('Informe um e-mail válido.')).pipe(z.string().max(160));
export const phoneSchema = z.string().transform((v, ctx) => {
  const phone = normalizePhone(v);
  if (!phone) {
    ctx.addIssue({ code: 'custom', message: 'Informe um celular com DDD, como (11) 91234-5678.' });
    return z.NEVER;
  }
  return phone;
});
export const passwordSchema = z
  .string()
  .min(8, 'Use pelo menos 8 caracteres.')
  .max(128, 'Use no máximo 128 caracteres.')
  .regex(/[A-Za-z]/, 'Inclua pelo menos uma letra.')
  .regex(/\d/, 'Inclua pelo menos um número.');
export const nameSchema = z.string().trim().min(2, 'Informe seu nome.').max(80, 'Nome muito longo.');
export const otpSchema = z.string().trim().regex(/^\d{6}$/, 'O código tem 6 números.');

export const latLngSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});
export const placeSchema = latLngSchema.extend({
  label: z.string().trim().min(1).max(120),
  address: z.string().trim().max(240).default(''),
});
export type PlaceInput = z.infer<typeof placeSchema>;

// ---------- Conta ----------
export const registerSchema = z.object({
  name: nameSchema,
  email: emailSchema,
  password: passwordSchema,
});
export const loginSchema = z.object({ email: emailSchema, password: z.string().min(1, 'Informe sua senha.').max(128) });
export const phoneStartSchema = z.object({ phone: phoneSchema });
export const phoneVerifySchema = z.object({ phone: phoneSchema, code: otpSchema, name: nameSchema.optional() });
export const googleLoginSchema = z.object({ idToken: z.string().min(20).max(4096) });
export const refreshSchema = z.object({ refreshToken: z.string().min(20).max(200) });
export const forgotPasswordSchema = z.object({ email: emailSchema });
export const resetPasswordSchema = z.object({ email: emailSchema, code: otpSchema, password: passwordSchema });
export const updateProfileSchema = z.object({
  name: nameSchema.optional(),
  email: emailSchema.optional(),
});
export const changePasswordSchema = z.object({
  currentPassword: z.string().max(128).optional(),
  newPassword: passwordSchema,
});

// ---------- Motorista ----------
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Informe uma data válida.').refine((v) => {
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(v);
}, 'Informe uma data válida.');

function yearsSince(iso: string): number {
  const birth = new Date(`${iso}T00:00:00Z`);
  const now = new Date();
  let age = now.getUTCFullYear() - birth.getUTCFullYear();
  const m = now.getUTCMonth() - birth.getUTCMonth();
  if (m < 0 || (m === 0 && now.getUTCDate() < birth.getUTCDate())) age--;
  return age;
}

export const driverProfileSchema = z.object({
  cpf: z.string().transform(onlyDigits).refine(isValidCpf, 'CPF inválido.'),
  birthDate: isoDate.refine((v) => yearsSince(v) >= 18 && yearsSince(v) < 100, 'É preciso ter 18 anos ou mais.'),
  cnhNumber: z.string().transform(onlyDigits).pipe(z.string().length(11, 'A CNH tem 11 números.')),
  cnhCategory: z.enum(['A', 'B', 'AB', 'C', 'D', 'E', 'AC', 'AD', 'AE'], 'Escolha a categoria da CNH.'),
  cnhExpiresAt: isoDate.refine((v) => new Date(`${v}T23:59:59Z`) > new Date(), 'A CNH está vencida.'),
});

export const vehicleSchema = z.object({
  type: z.enum(VEHICLE_TYPES),
  make: z.string().trim().min(2, 'Informe a marca.').max(40),
  model: z.string().trim().min(1, 'Informe o modelo.').max(60),
  year: z.coerce.number().int().min(2005, 'O veículo precisa ser de 2005 ou mais novo.').max(new Date().getFullYear() + 1, 'Ano inválido.'),
  color: z.string().trim().min(3, 'Informe a cor.').max(30),
  plate: z.string().transform(normalizePlate).pipe(z.string().regex(PLATE_REGEX, 'Placa inválida. Use ABC1D23 ou ABC1234.')),
});
export const documentUploadSchema = z.object({ type: z.enum(DOCUMENT_TYPES), vehicleId: z.uuid().optional() });
export const availabilitySchema = z.object({ online: z.boolean(), location: latLngSchema.optional() });
export const locationUpdateSchema = latLngSchema.extend({
  heading: z.number().min(0).max(360).nullish(),
  speed: z.number().min(0).max(120).nullish(),
});
export type LocationUpdate = z.infer<typeof locationUpdateSchema>;

// ---------- Segurança ----------
export const MAX_TRUSTED_CONTACTS = 5;
export const trustedContactSchema = z.object({ name: z.string().trim().min(2, 'Diga o nome.').max(60), phone: phoneSchema });
export const safetySettingsSchema = z.object({ boardingCode: z.boolean() });
export const startRideSchema = z.object({ code: z.string().regex(/^\d{4}$/, 'O código tem 4 números.').optional() });
export const emergencySchema = z.object({ rideId: z.uuid().optional(), location: latLngSchema.optional() });

// ---------- Alertas de trânsito ----------
/** O lugar não vem no pedido: vale a posição que a API já tem do motorista. */
export const roadAlertSchema = z.object({ type: z.enum(ROAD_ALERT_TYPES) });
export const roadAlertVoteSchema = z.object({ present: z.boolean() });

// ---------- Corridas ----------
export const quoteSchema = z.object({ origin: placeSchema, destination: placeSchema });
export const createRideSchema = z.object({
  quoteId: z.uuid(),
  categoryCode: z.enum(CATEGORY_CODES),
  paymentMethodId: z.uuid('Escolha uma forma de pagamento.'),
  couponCode: z.string().trim().toUpperCase().max(30).optional(),
});
export const createReservationSchema = createRideSchema.omit({ couponCode: true }).extend({
  scheduledFor: z.iso.datetime({ offset: true, error: 'Escolha o dia e a hora.' }),
});
export const idempotencyKeySchema = z.uuid('Cabeçalho Idempotency-Key inválido.');
export const cancelRideSchema = z.object({ reason: z.string().trim().min(2, 'Diga o motivo.').max(200) });
export const messageSchema = z.object({
  body: z.string().trim().min(1, 'Escreva uma mensagem.').max(500, 'Mensagem muito longa.'),
  clientId: z.uuid(),
});
export const ratingSchema = z.object({
  stars: z.number().int().min(1).max(5),
  tags: z.array(z.string().trim().max(40)).max(6).default([]),
  comment: z.string().trim().max(400).optional(),
});

// ---------- Pagamentos ----------
/** O número completo e o CVV nunca saem do aparelho: a API recebe só o que um tokenizador devolveria. */
export const addPaymentMethodSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('CARD'),
    token: z.string().regex(/^sim_[A-Za-z0-9-]{8,64}$/, 'Token de cartão inválido.'),
    brand: z.string().trim().min(2).max(20),
    last4: z.string().regex(/^\d{4}$/),
    expMonth: z.number().int().min(1).max(12),
    expYear: z.number().int().min(2024).max(2060),
    country: z.string().refine((c) => c in COUNTRY_NAME, 'Escolha o país do cartão.'),
  }).refine((v) => !isCardExpired(v.expMonth, v.expYear), { message: 'Cartão vencido.', path: ['expMonth'] }),
  z.object({ type: z.literal('PIX') }),
  z.object({ type: z.literal('CASH') }),
]);
export const retryPaymentSchema = z.object({ paymentMethodId: z.uuid() });
export const validateCouponSchema = z.object({
  code: z.string().trim().toUpperCase().min(2, 'Informe o código.').max(30),
  quoteId: z.uuid().optional(),
  categoryCode: z.enum(CATEGORY_CODES).optional(),
});

// ---------- Suporte ----------
export const createTicketSchema = z.object({
  category: z.enum(TICKET_CATEGORIES),
  subject: z.string().trim().min(4, 'Resuma o assunto.').max(100),
  body: z.string().trim().min(10, 'Conte um pouco mais, com pelo menos 10 letras.').max(2000),
  rideId: z.uuid().optional(),
});
export const ticketReplySchema = z.object({ body: z.string().trim().min(1, 'Escreva uma mensagem.').max(2000) });

// ---------- Administração ----------
export const pageSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().trim().max(100).optional(),
  status: z.string().trim().max(40).optional(),
});
export type PageQuery = z.infer<typeof pageSchema>;
export const periodSchema = z.object({ from: isoDate, to: isoDate }).refine((v) => v.from <= v.to, 'A data inicial deve vir antes da final.')
  .refine((v) => Date.parse(v.to) - Date.parse(v.from) <= 366 * 86_400_000, 'Escolha um período de até um ano.');
export const reviewSchema = z.object({
  decision: z.enum(['APPROVED', 'REJECTED']),
  reason: z.string().trim().max(300).optional(),
}).refine((v) => v.decision === 'APPROVED' || (v.reason?.length ?? 0) >= 5, { message: 'Explique o motivo da rejeição.', path: ['reason'] });
export const driverStatusSchema = z.object({
  status: z.enum(['APPROVED', 'REJECTED', 'SUSPENDED']),
  reason: z.string().trim().max(300).optional(),
}).refine((v) => v.status === 'APPROVED' || (v.reason?.length ?? 0) >= 5, { message: 'Explique o motivo.', path: ['reason'] });
export const vehicleReviewSchema = reviewSchema.and(z.object({ categories: z.array(z.enum(CATEGORY_CODES)).optional() }));
export const userStatusSchema = z.object({
  status: z.enum(['ACTIVE', 'BLOCKED']),
  reason: z.string().trim().max(300).optional(),
}).refine((v) => v.status === 'ACTIVE' || (v.reason?.length ?? 0) >= 5, { message: 'Explique o motivo.', path: ['reason'] });
const cents = z.number().int().min(0).max(10_000_00);
export const categoryUpdateSchema = z.object({
  name: z.string().trim().min(2).max(30),
  description: z.string().trim().min(2).max(100),
  baseFareCents: cents,
  perKmCents: cents,
  perMinuteCents: cents,
  minimumFareCents: cents,
  commissionBps: z.number().int().min(0).max(5000, 'A comissão máxima é 50%.'),
  minVehicleYear: z.number().int().min(2005).max(2100),
  active: z.boolean(),
});
export const couponSchema = z.object({
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{3,20}$/, 'Use de 3 a 20 letras e números.'),
  description: z.string().trim().min(3, 'Descreva o cupom.').max(120),
  type: z.enum(COUPON_TYPES),
  value: z.number().int().min(1, 'Informe o desconto.'),
  maxDiscountCents: cents.nullable(),
  minFareCents: cents,
  startsAt: isoDate,
  expiresAt: isoDate,
  maxRedemptions: z.number().int().min(1).nullable(),
  perUserLimit: z.number().int().min(1).max(100),
  active: z.boolean(),
}).refine((v) => v.type === 'FIXED' || v.value <= 100, { message: 'O percentual vai até 100.', path: ['value'] })
  .refine((v) => v.startsAt <= v.expiresAt, { message: 'O fim deve ser depois do início.', path: ['expiresAt'] });
export type CouponInput = z.infer<typeof couponSchema>;
export const ticketStatusSchema = z.object({ status: z.enum(TICKET_STATUSES) });
