'use client';
import { formatDateTime } from '@carona/shared';
import { PagedTable } from '@/components/ui/data-table';
import { PageHeader } from '@/components/ui/display';
import type { AuditRow } from '@/lib/api';

const reason = (d: unknown) => (typeof d === 'object' && d !== null && 'reason' in d && typeof d.reason === 'string' ? d.reason : null);
const ACTION: Record<string, string> = {
  'emergency.open': 'Acionou emergência', 'emergency.resolve': 'Encerrou emergência', 'alert.publish': 'Alerta de trânsito entrou no mapa', 'alert.remove': 'Removeu alerta de trânsito', 'auth.login': 'Entrou', 'auth.register': 'Criou a conta', 'auth.password_change': 'Trocou a senha', 'category.update': 'Editou tarifa', 'coupon.create': 'Criou cupom', 'coupon.update': 'Editou cupom', 'document.view': 'Abriu documento', 'document.approved': 'Aprovou documento', 'document.rejected': 'Reprovou documento',
  'vehicle.approved': 'Aprovou veículo', 'vehicle.rejected': 'Reprovou veículo', 'driver.approved': 'Aprovou motorista', 'driver.rejected': 'Reprovou motorista', 'driver.suspended': 'Suspendeu motorista', 'user.block': 'Bloqueou conta', 'user.unblock': 'Liberou conta', 'user.anonymize': 'Excluiu a própria conta',
};

export default function Audit() {
  return (
    <>
      <PageHeader title="Histórico" detail="Quem fez o quê no sistema." />
      <PagedTable<AuditRow>
        path="audit" rowKey={(a) => a.id} empty="Nenhum registro ainda" noun={['registro', 'registros']}
        columns={[
          { head: 'Quando', cell: (a) => formatDateTime(a.createdAt), className: 'whitespace-nowrap' }, { head: 'Quem', cell: (a) => a.actor }, { head: 'O que fez', cell: (a) => <span className="font-medium">{ACTION[a.action] ?? a.action}</span> },
          { head: 'Motivo', cell: (a) => reason(a.data) }, { head: 'Registro', cell: (a) => <span className="font-mono text-xs text-muted">{a.entityId?.slice(0, 8)}</span> },
        ]}
      />
    </>
  );
}
