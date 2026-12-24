import { Injectable } from '@nestjs/common';
import type { PaymentMethodType } from '@carona/shared';

export interface ChargeRequest {
  /** Repetir a mesma chave não pode cobrar duas vezes. */
  idempotencyKey: string;
  amountCents: number;
  methodType: Exclude<PaymentMethodType, 'CASH'>;
  token: string | null;
}
export type ChargeResult = { ok: true; reference: string } | { ok: false; reason: string };

/** Contrato que um gateway real (Pagar.me, Mercado Pago, Stripe...) precisa cumprir para entrar no lugar do simulado. */
export abstract class PaymentGateway {
  abstract readonly name: string;
  abstract charge(request: ChargeRequest): Promise<ChargeResult>;
}

/** Não movimenta dinheiro. Cartões de teste terminados em 0002 são recusados. */
@Injectable()
export class SimulatedGateway extends PaymentGateway {
  readonly name = 'simulated';
  async charge(request: ChargeRequest): Promise<ChargeResult> {
    if (request.token?.startsWith('sim_decline')) return { ok: false, reason: 'Cartão recusado pelo emissor (simulação).' };
    return { ok: true, reference: `sim_${request.idempotencyKey}` };
  }
}
