'use client';
import { formatDateTime, TICKET_CATEGORY_LABEL, TICKET_STATUS_LABEL, type TicketView } from '@carona/shared';
import Link from 'next/link';
import { options, TicketBadge } from '@/components/status';
import { PagedTable } from '@/components/ui/data-table';
import { PageHeader } from '@/components/ui/display';

export default function Tickets() {
  return (
    <>
      <PageHeader title="Suporte e denúncias" />
      <PagedTable<TicketView>
        path="tickets" rowKey={(t) => t.id} href={(t) => `/tickets/${t.id}`} filters={options(TICKET_STATUS_LABEL)} empty="Nenhum atendimento ainda" noun={['atendimento', 'atendimentos']}
        columns={[
          { head: 'Assunto', cell: (t) => <Link href={`/tickets/${t.id}`} className="font-semibold">{t.subject}</Link> }, { head: 'Tipo', cell: (t) => TICKET_CATEGORY_LABEL[t.category] }, { head: 'Pessoa', cell: (t) => t.user?.name ?? '' }, { head: 'Corrida', cell: (t) => t.rideCode ?? '' },
          { head: 'Atualizado', cell: (t) => formatDateTime(t.updatedAt), className: 'whitespace-nowrap' }, { head: 'Situação', cell: (t) => <TicketBadge status={t.status} /> },
        ]}
      />
    </>
  );
}
