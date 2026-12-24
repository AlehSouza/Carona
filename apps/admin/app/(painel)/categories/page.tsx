'use client';
import { categoryUpdateSchema, formatMoney } from '@carona/shared';
import { type SubmitEvent, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Badge, Card, Facts, Loaded, PageHeader } from '@/components/ui/display';
import { Field, Switch } from '@/components/ui/form';
import { ApiError, type Category, useAction, useAdmin } from '@/lib/api';
import { fieldErrors, moneyInput, parseMoney } from '@/lib/utils';

export default function Categories() {
  const [editing, setEditing] = useState<Category | null>(null);
  return (
    <>
      <PageHeader title="Tarifas e categorias" detail="Mudanças valem para as próximas cotações." />
      <Loaded query={useAdmin<Category[]>('categories')}>
        {(list) => <div className="grid gap-4 md:grid-cols-2">{list.map((c) => (
          <Card key={c.code} className="grid gap-5 p-6">
            <div className="flex items-start justify-between gap-3"><div><h2 className="text-xl font-bold tracking-tight">{c.name}</h2><p className="text-sm text-muted">{c.description}</p></div><Badge tone={c.active ? 'success' : 'neutral'}>{c.active ? 'Ativa' : 'Desligada'}</Badge></div>
            <Facts items={[['Tarifa base', formatMoney(c.baseFareCents)], ['Por km', formatMoney(c.perKmCents)], ['Por minuto', formatMoney(c.perMinuteCents)], ['Valor mínimo', formatMoney(c.minimumFareCents)], ['Comissão', `${(c.commissionBps / 100).toLocaleString('pt-BR')}%`], ['Ano mínimo do veículo', c.minVehicleYear]]} />
            <Button variant="secondary" onClick={() => setEditing(c)}>Editar</Button>
          </Card>
        ))}</div>}
      </Loaded>
      {editing && <Editor category={editing} onClose={() => setEditing(null)} />}
    </>
  );
}

function Editor({ category: c, onClose }: { category: Category; onClose: () => void }) {
  const [v, setV] = useState({ name: c.name, description: c.description, base: moneyInput(c.baseFareCents), km: moneyInput(c.perKmCents), minute: moneyInput(c.perMinuteCents), minimum: moneyInput(c.minimumFareCents), commission: String(c.commissionBps / 100).replace('.', ','), year: String(c.minVehicleYear), active: c.active });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const save = useAction((body: object) => ({ method: 'PUT', path: `categories/${c.code}`, body }), 'Tarifa salva.', onClose);
  const field = (k: Exclude<keyof typeof v, 'active'>, name: string) => ({ value: v[k], onChange: (e: { target: { value: string } }) => setV({ ...v, [k]: e.target.value }), error: errors[name] });
  const submit = (e: SubmitEvent) => {
    e.preventDefault();
    const parsed = categoryUpdateSchema.safeParse({
      name: v.name, description: v.description, baseFareCents: parseMoney(v.base), perKmCents: parseMoney(v.km), perMinuteCents: parseMoney(v.minute), minimumFareCents: parseMoney(v.minimum), commissionBps: parseMoney(v.commission), minVehicleYear: Number(v.year), active: v.active,
    });
    if (!parsed.success) return setErrors(fieldErrors(parsed.error));
    save.mutate(parsed.data, { onError: (x) => { if (x instanceof ApiError) setErrors(x.fields); } });
  };
  return (
    <Dialog open onClose={onClose} title={`Editar ${c.name}`}>
      <form className="grid gap-4" onSubmit={submit}>
        <Field label="Nome" {...field('name', 'name')} /><Field label="Descrição" {...field('description', 'description')} />
        <div className="grid grid-cols-2 gap-4">
          <Field label="Tarifa base (R$)" inputMode="decimal" {...field('base', 'baseFareCents')} /><Field label="Valor mínimo (R$)" inputMode="decimal" {...field('minimum', 'minimumFareCents')} />
          <Field label="Por km (R$)" inputMode="decimal" {...field('km', 'perKmCents')} /><Field label="Por minuto (R$)" inputMode="decimal" {...field('minute', 'perMinuteCents')} />
          <Field label="Comissão (%)" inputMode="decimal" {...field('commission', 'commissionBps')} /><Field label="Ano mínimo" inputMode="numeric" {...field('year', 'minVehicleYear')} />
        </div>
        <Switch label="Disponível para passageiros" checked={v.active} onChange={(active) => setV({ ...v, active })} />
        <div className="flex justify-end gap-2"><Button variant="secondary" onClick={onClose}>Voltar</Button><Button type="submit" loading={save.isPending}>Salvar</Button></div>
      </form>
    </Dialog>
  );
}
