'use client';
import { formatDateTime, formatMoney, TRANSACTION_LABEL } from '@carona/shared';
import Link from 'next/link';
import { options, PaymentBadge } from '@/components/status';
import { PagedTable } from '@/components/ui/data-table';
import { Badge, PageHeader } from '@/components/ui/display';
import type { TransactionRow } from '@/lib/api';

export default function Transactions() {
  return (
    <>
      <PageHeader title="Transações" detail="Lançamentos de cada corrida. Pagamentos simulados não movem dinheiro de verdade." />
      <PagedTable<TransactionRow>
        path="transactions" rowKey={(t) => t.id} href={(t) => `/rides/${t.rideId}`} search="Código da corrida" filters={options(TRANSACTION_LABEL)} empty="Nenhuma transação ainda" noun={['lançamento', 'lançamentos']}
        columns={[
          { head: 'Data', cell: (t) => formatDateTime(t.createdAt), className: 'whitespace-nowrap' }, { head: 'Tipo', cell: (t) => TRANSACTION_LABEL[t.type], className: 'font-medium whitespace-nowrap' },
          { head: 'Corrida', cell: (t) => <Link href={`/rides/${t.rideId}`} className="font-semibold text-primary">{t.rideCode}</Link> }, { head: 'Passageiro', cell: (t) => t.passenger },
          { head: 'Pagamento', cell: (t) => <span className="flex gap-1.5">{t.paymentStatus && <PaymentBadge status={t.paymentStatus} />}{t.simulated && <Badge>Simulado</Badge>}</span> }, { head: 'Valor', cell: (t) => formatMoney(t.amountCents), className: 'text-right whitespace-nowrap' },
        ]}
      />
    </>
  );
}
