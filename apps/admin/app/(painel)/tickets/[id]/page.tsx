'use client';
import { formatDateTime, TICKET_CATEGORY_LABEL, type TicketStatus, type TicketView } from '@carona/shared';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { TicketBadge } from '@/components/status';
import { Button } from '@/components/ui/button';
import { Card, Loaded, PageHeader } from '@/components/ui/display';
import { TextArea } from '@/components/ui/form';
import { useAction, useAdmin } from '@/lib/api';
import { cn } from '@/lib/utils';

export default function Ticket() {
  const { id } = useParams<{ id: string }>();
  const [body, setBody] = useState('');
  const query = useAdmin<TicketView>(`tickets/${id}`, { refetchInterval: 10_000 });
  const reply = useAction(() => ({ path: `tickets/${id}/messages`, body: { body: body.trim() } }), 'Resposta enviada.', () => setBody(''));
  const status = useAction((s: TicketStatus) => ({ path: `tickets/${id}/status`, body: { status: s } }), 'Atendimento atualizado.');
  return (
    <Loaded query={query}>
      {(t) => (
        <>
          <PageHeader title={<span className="flex flex-wrap items-center gap-3">{t.subject} <TicketBadge status={t.status} /></span>} detail={<>{TICKET_CATEGORY_LABEL[t.category]}, de {t.user?.name}{t.rideId && <>, corrida <Link className="font-semibold text-primary" href={`/rides/${t.rideId}`}>{t.rideCode}</Link></>}</>}>
            {t.status === 'RESOLVED' ? <Button variant="secondary" loading={status.isPending} onClick={() => status.mutate('IN_PROGRESS')}>Reabrir</Button> : <Button variant="secondary" loading={status.isPending} onClick={() => status.mutate('RESOLVED')}>Marcar como resolvido</Button>}
          </PageHeader>
          <Card className="grid max-w-3xl gap-5 p-6">
            <ol className="grid gap-3">{t.messages.map((m) => <li key={m.id} className={cn('max-w-[85%] rounded-2xl bg-sunken px-4 py-3', m.fromSupport && 'justify-self-end bg-primary-soft')}><p className="whitespace-pre-wrap">{m.body}</p><p className="mt-1 text-xs text-muted">{m.fromSupport ? 'Equipe' : t.user?.name}, {formatDateTime(m.createdAt)}</p></li>)}</ol>
            {t.status !== 'RESOLVED' && <form className="grid gap-3 border-t pt-5" onSubmit={(e) => { e.preventDefault(); if (body.trim()) reply.mutate(); }}><TextArea label="Responder" maxLength={2000} value={body} onChange={(e) => setBody(e.target.value)} /><Button type="submit" className="justify-self-end" loading={reply.isPending} disabled={!body.trim()}>Enviar resposta</Button></form>}
          </Card>
        </>
      )}
    </Loaded>
  );
}
