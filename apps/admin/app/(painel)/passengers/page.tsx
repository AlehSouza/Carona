'use client';
import { formatDay, formatPhone, formatRating } from '@carona/shared';
import { useState } from 'react';
import { Person } from '@/components/status';
import { Button } from '@/components/ui/button';
import { PagedTable } from '@/components/ui/data-table';
import { ReasonDialog } from '@/components/ui/dialog';
import { Badge, PageHeader } from '@/components/ui/display';
import { type Passenger, useAction } from '@/lib/api';

export default function Passengers() {
  const [blocking, setBlocking] = useState<Passenger | null>(null);
  const block = useAction((v: { id: string; reason: string }) => ({ path: `users/${v.id}/status`, body: { status: 'BLOCKED', reason: v.reason } }), 'Conta bloqueada.', () => setBlocking(null));
  const unblock = useAction((id: string) => ({ path: `users/${id}/status`, body: { status: 'ACTIVE' } }), 'Conta liberada.');
  return (
    <>
      <PageHeader title="Passageiros" />
      <PagedTable<Passenger>
        path="passengers" rowKey={(u) => u.id} search="Nome, e-mail ou telefone" filters={[{ value: 'ACTIVE', label: 'Ativos' }, { value: 'BLOCKED', label: 'Bloqueados' }]} empty="Nenhum passageiro ainda" noun={['passageiro', 'passageiros']}
        columns={[
          { head: 'Nome', cell: (u) => <Person name={u.name} detail={u.email} demo={u.isDemo} /> }, { head: 'Telefone', cell: (u) => (u.phone ? formatPhone(u.phone) : <span className="text-muted">Não informado</span>), className: 'whitespace-nowrap' },
          { head: 'Corridas', cell: (u) => u.rides }, { head: 'Nota', cell: (u) => formatRating(u.ratingAvg) }, { head: 'Desde', cell: (u) => formatDay(u.createdAt), className: 'whitespace-nowrap' },
          { head: 'Situação', cell: (u) => <Badge tone={u.status === 'ACTIVE' ? 'success' : 'danger'}>{u.status === 'ACTIVE' ? 'Ativo' : 'Bloqueado'}</Badge> },
          { head: 'Ação', className: 'text-right', cell: (u) => (u.status === 'ACTIVE' ? <Button size="sm" variant="secondary" onClick={() => setBlocking(u)}>Bloquear</Button> : <Button size="sm" variant="secondary" loading={unblock.isPending && unblock.variables === u.id} onClick={() => unblock.mutate(u.id)}>Liberar</Button>) },
        ]}
      />
      {blocking && <ReasonDialog open onClose={() => setBlocking(null)} title={`Bloquear ${blocking.name}?`} description="A pessoa sai do app agora e não consegue mais entrar." confirm="Bloquear" pending={block.isPending} onConfirm={(reason) => block.mutate({ id: blocking.id, reason })} />}
    </>
  );
}
