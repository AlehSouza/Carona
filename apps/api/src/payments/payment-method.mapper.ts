import { PAYMENT_TYPE_LABEL, type PaymentMethodView } from '@carona/shared';
import type { PaymentMethod } from '../generated/prisma/client.js';

export const paymentMethodLabel = (m: Pick<PaymentMethod, 'type' | 'brand' | 'last4'>) =>
  m.type === 'CARD' ? `${m.brand} •••• ${m.last4}` : PAYMENT_TYPE_LABEL[m.type];

export const toPaymentMethodView = (m: PaymentMethod): PaymentMethodView => ({
  id: m.id, type: m.type, label: paymentMethodLabel(m), brand: m.brand, last4: m.last4, country: m.country, isDefault: m.isDefault,
});
