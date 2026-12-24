'use client';
import { type CategoryCode, DOCUMENT_LABEL, type DocumentView, formatDateTime, formatPhone, formatPlate, formatRating } from '@carona/shared';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { DriverBadge, ReviewBadge } from '@/components/status';
import { Button } from '@/components/ui/button';
import { Dialog, ReasonDialog } from '@/components/ui/dialog';
import { Badge, Card, Facts, Loaded, PageHeader } from '@/components/ui/display';
import { type Category, type DriverDetail, useAction, useAdmin } from '@/lib/api';

const isoToBr = (d: string) => d.slice(0, 10).split('-').reverse().join('/');

export default function Driver() {
  const { id } = useParams<{ id: string }>();
  return <Loaded query={useAdmin<DriverDetail>(`drivers/${id}`)}>{(d) => <Detail data={d} />}</Loaded>;
}

function Detail({ data: { user, driver, eligibleCategories } }: { data: DriverDetail }) {
  const { vehicle } = driver;
  const [file, setFile] = useState<DocumentView | null>(null);
  const [rejecting, setRejecting] = useState<{ kind: 'document' | 'vehicle' | 'driver'; id: string } | null>(null);
  const close = () => setRejecting(null);
  const categories = useAdmin<Category[]>('categories').data;
  const review = useAction((v: { kind: 'documents' | 'vehicles'; id: string; decision: 'APPROVED' | 'REJECTED'; reason?: string; categories?: CategoryCode[] }) => { const { kind, id, ...body } = v; return { path: `${kind}/${id}/review`, body }; }, 'Análise salva.', () => { close(); setFile(null); });
  const status = useAction((v: { status: 'APPROVED' | 'SUSPENDED'; reason?: string }) => ({ path: `drivers/${user.id}/status`, body: v }), 'Situação atualizada.', close);
  const [picked, setPicked] = useState<CategoryCode[] | null>(null);
  const chosen = picked ?? (vehicle?.categories.length ? vehicle.categories : eligibleCategories);
  const ready = driver.missingDocuments.length === 0 && vehicle?.status === 'APPROVED' && driver.documents.every((d) => d.status === 'APPROVED');
  return (
    <>
      <PageHeader title={<span className="flex flex-wrap items-center gap-3">{user.name} <DriverBadge status={driver.status} />{user.isDemo && <Badge>Fictício</Badge>}</span>} detail={driver.statusReason ?? (driver.online ? 'Disponível agora' : 'Indisponível agora')}>
        {driver.status === 'APPROVED' ? <Button variant="danger" onClick={() => setRejecting({ kind: 'driver', id: user.id })}>Suspender</Button>
          : driver.status !== 'PENDING_DOCUMENTS' && <Button variant="success" loading={status.isPending} disabled={!ready} title={ready ? undefined : 'Aprove os documentos e o veículo antes'} onClick={() => status.mutate({ status: 'APPROVED' })}>{driver.status === 'SUSPENDED' ? 'Reativar motorista' : 'Aprovar motorista'}</Button>}
      </PageHeader>
      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <div className="grid content-start gap-4">
          <Card className="p-0">
            <h2 className="p-5 pb-3 font-semibold">Documentos</h2>
            {driver.documents.length === 0 && <p className="px-5 pb-5 text-sm text-muted">Nenhum documento enviado.</p>}
            <ul>{driver.documents.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center gap-3 border-t px-5 py-3.5 text-sm">
                <div className="min-w-44 flex-1"><p className="font-medium">{DOCUMENT_LABEL[d.type]}</p><p className="text-muted">{d.rejectionReason ?? `Enviado em ${formatDateTime(d.createdAt)}`}</p></div>
                <ReviewBadge status={d.status} /><Button size="sm" variant="secondary" onClick={() => setFile(d)}>{d.status === 'PENDING' ? 'Analisar' : 'Ver'}</Button>
              </li>
            ))}</ul>
            {driver.missingDocuments.length > 0 && <p className="border-t px-5 py-4 text-sm text-warning">Falta enviar: {driver.missingDocuments.map((t) => DOCUMENT_LABEL[t]).join(', ')}.</p>}
          </Card>
          {vehicle && (
            <Card className="grid gap-5">
              <div className="flex items-center justify-between"><h2 className="font-semibold">Veículo</h2><ReviewBadge status={vehicle.status} /></div>
              <Facts items={[['Modelo', `${vehicle.make} ${vehicle.model}, ${vehicle.year}`], ['Cor', vehicle.color], ['Placa', formatPlate(vehicle.plate)], ...(vehicle.rejectionReason ? [['Motivo', vehicle.rejectionReason] as [string, string]] : [])]} />
              <fieldset className="grid gap-2 text-sm"><legend className="mb-2 font-medium">Categorias que pode atender</legend>
                <div className="flex flex-wrap gap-2">{categories?.filter((c) => c.vehicleType === vehicle.type).map((c) => {
                  const on = chosen.includes(c.code);
                  return <button key={c.code} type="button" aria-pressed={on} disabled={!eligibleCategories.includes(c.code)} title={eligibleCategories.includes(c.code) ? undefined : `Exige veículo de ${c.minVehicleYear} ou mais novo`} onClick={() => setPicked(on ? chosen.filter((x) => x !== c.code) : [...chosen, c.code])} className="rounded-full border px-3.5 py-1.5 font-medium transition disabled:opacity-40 aria-pressed:border-primary aria-pressed:bg-primary-soft aria-pressed:text-primary">{c.name}</button>;
                })}</div>
              </fieldset>
              <div className="flex gap-2">
                <Button size="sm" variant={vehicle.status === 'APPROVED' ? 'primary' : 'success'} loading={review.isPending} disabled={chosen.length === 0 || (vehicle.status === 'APPROVED' && picked === null)} onClick={() => review.mutate({ kind: 'vehicles', id: vehicle.id, decision: 'APPROVED', categories: chosen })}>{vehicle.status === 'APPROVED' ? 'Salvar categorias' : 'Aprovar veículo'}</Button>
                {vehicle.status !== 'REJECTED' && <Button size="sm" variant="danger" onClick={() => setRejecting({ kind: 'vehicle', id: vehicle.id })}>Reprovar</Button>}
              </div>
            </Card>
          )}
        </div>
        <Card className="self-start"><h2 className="mb-4 font-semibold">Dados</h2><Facts items={[
          ['E-mail', user.email ?? 'Não informado'], ['Telefone', user.phone ? formatPhone(user.phone) : 'Não informado'], ['CPF', driver.cpfMasked], ['Nascimento', isoToBr(driver.birthDate)], ['CNH', `${driver.cnhMasked}, categoria ${driver.cnhCategory}`], ['Validade da CNH', isoToBr(driver.cnhExpiresAt)],
          ['Nota', `${formatRating(driver.ratingAvg)} em ${driver.ratingCount} avaliações`], ['Corridas concluídas', driver.completedRides],
        ]} /></Card>
      </div>
      <Dialog open={file !== null} onClose={() => setFile(null)} title={file ? DOCUMENT_LABEL[file.type] : ''} description="Cada abertura fica no histórico do sistema." wide>
        {file && (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element -- arquivo privado, servido pela sessão */}
            {file.mimeType === 'application/pdf' ? <iframe title={DOCUMENT_LABEL[file.type]} src={`/api/admin/documents/${file.id}/file`} className="h-[60dvh] w-full rounded-xl border" /> : <img src={`/api/admin/documents/${file.id}/file`} alt={DOCUMENT_LABEL[file.type]} className="mx-auto max-h-[60dvh] rounded-xl" />}
            <div className="flex justify-end gap-2">
              {file.status !== 'REJECTED' && <Button variant="danger" onClick={() => { setRejecting({ kind: 'document', id: file.id }); setFile(null); }}>Reprovar</Button>}
              {file.status !== 'APPROVED' && <Button loading={review.isPending} variant="success" onClick={() => review.mutate({ kind: 'documents', id: file.id, decision: 'APPROVED' })}>Aprovar</Button>}
            </div>
          </>
        )}
      </Dialog>
      {rejecting && <ReasonDialog open onClose={close} title={{ document: 'Reprovar documento?', vehicle: 'Reprovar veículo?', driver: 'Suspender motorista?' }[rejecting.kind]} description="O motorista lê este motivo no aplicativo." confirm={rejecting.kind === 'driver' ? 'Suspender' : 'Reprovar'} pending={review.isPending || status.isPending} onConfirm={(reason) => (rejecting.kind === 'driver' ? status.mutate({ status: 'SUSPENDED', reason }) : review.mutate({ kind: rejecting.kind === 'document' ? 'documents' : 'vehicles', id: rejecting.id, decision: 'REJECTED', reason }))} />}
    </>
  );
}
