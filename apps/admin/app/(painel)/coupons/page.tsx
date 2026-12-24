'use client';
import { type CouponType, couponSchema, formatMoney } from '@carona/shared';
import { Plus } from 'lucide-react';
import { type SubmitEvent, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Table } from '@/components/ui/data-table';
import { Dialog } from '@/components/ui/dialog';
import { Badge, Card, EmptyState, Loaded, PageHeader } from '@/components/ui/display';
import { Field, SelectField, Switch } from '@/components/ui/form';
import { ApiError, type Coupon, useAction, useAdmin } from '@/lib/api';
import { fieldErrors, moneyInput, parseMoney, spDay } from '@/lib/utils';

const br = (d: string) => d.split('-').reverse().join('/');
const state = (c: Coupon): [string, 'success' | 'neutral' | 'warning'] => (!c.active ? ['Desligado', 'neutral'] : c.expiresAt < spDay() ? ['Vencido', 'neutral'] : c.maxRedemptions !== null && c.redemptions >= c.maxRedemptions ? ['Esgotado', 'neutral'] : c.startsAt > spDay() ? ['Agendado', 'warning'] : ['Valendo', 'success']);

export default function Coupons() {
  const [editing, setEditing] = useState<Coupon | 'new' | null>(null);
  return (
    <>
      <PageHeader title="Cupons"><Button onClick={() => setEditing('new')}><Plus />Criar cupom</Button></PageHeader>
      <Loaded query={useAdmin<Coupon[]>('coupons')}>
        {(list) => <Card className="p-0">{list.length === 0 ? <EmptyState title="Nenhum cupom ainda" /> : <Table rows={list} rowKey={(c) => c.id} columns={[
          { head: 'Código', cell: (c) => <div className="min-w-44"><span className="font-semibold">{c.code}</span><div className="text-muted">{c.description}</div></div> },
          { head: 'Desconto', className: 'whitespace-nowrap', cell: (c) => (c.type === 'FIXED' ? formatMoney(c.value) : `${c.value}%${c.maxDiscountCents ? `, até ${formatMoney(c.maxDiscountCents)}` : ''}`) },
          { head: 'Validade', className: 'whitespace-nowrap', cell: (c) => `${br(c.startsAt)} a ${br(c.expiresAt)}` }, { head: 'Usos', className: 'whitespace-nowrap', cell: (c) => (c.maxRedemptions ? `${c.redemptions} de ${c.maxRedemptions}` : c.redemptions) },
          { head: 'Situação', cell: (c) => { const [label, tone] = state(c); return <Badge tone={tone}>{label}</Badge>; } }, { head: 'Ação', className: 'text-right', cell: (c) => <Button size="sm" variant="secondary" onClick={() => setEditing(c)}>Editar</Button> },
        ]} />}</Card>}
      </Loaded>
      {editing && <Editor coupon={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </>
  );
}

function Editor({ coupon: c, onClose }: { coupon: Coupon | null; onClose: () => void }) {
  const [v, setV] = useState({
    code: c?.code ?? '', description: c?.description ?? '', type: c?.type ?? ('PERCENT' as CouponType), value: c ? (c.type === 'FIXED' ? moneyInput(c.value) : String(c.value)) : '', cap: c?.maxDiscountCents ? moneyInput(c.maxDiscountCents) : '', minFare: moneyInput(c?.minFareCents ?? 0),
    startsAt: c?.startsAt ?? spDay(), expiresAt: c?.expiresAt ?? spDay(-30), max: c?.maxRedemptions ? String(c.maxRedemptions) : '', perUser: String(c?.perUserLimit ?? 1), active: c?.active ?? true,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const save = useAction((body: object) => ({ method: c ? 'PUT' : 'POST', path: c ? `coupons/${c.id}` : 'coupons', body }), 'Cupom salvo.', onClose);
  const field = (k: Exclude<keyof typeof v, 'active' | 'type'>, name: string) => ({ value: v[k], onChange: (e: { target: { value: string } }) => setV({ ...v, [k]: e.target.value }), error: errors[name] });
  const submit = (e: SubmitEvent) => {
    e.preventDefault();
    const parsed = couponSchema.safeParse({
      code: v.code, description: v.description, type: v.type, value: v.type === 'FIXED' ? (parseMoney(v.value) ?? 0) : Number(v.value), maxDiscountCents: v.type === 'PERCENT' ? parseMoney(v.cap) : null, minFareCents: parseMoney(v.minFare) ?? 0,
      startsAt: v.startsAt, expiresAt: v.expiresAt, maxRedemptions: v.max.trim() ? Number(v.max) : null, perUserLimit: Number(v.perUser), active: v.active,
    });
    if (!parsed.success) return setErrors(fieldErrors(parsed.error));
    save.mutate(parsed.data, { onError: (x) => { if (x instanceof ApiError) setErrors(x.fields); } });
  };
  return (
    <Dialog open onClose={onClose} title={c ? `Editar ${c.code}` : 'Criar cupom'}>
      <form className="grid gap-4" onSubmit={submit}>
        <Field label="Código" className="uppercase" maxLength={20} {...field('code', 'code')} /><Field label="Descrição para o passageiro" {...field('description', 'description')} />
        <div className="grid grid-cols-2 gap-4">
          <SelectField label="Tipo" value={v.type} onChange={(e) => setV({ ...v, type: e.target.value as CouponType })}><option value="PERCENT">Percentual</option><option value="FIXED">Valor fixo</option></SelectField>
          <Field label={v.type === 'FIXED' ? 'Desconto (R$)' : 'Desconto (%)'} inputMode="decimal" {...field('value', 'value')} />
          {v.type === 'PERCENT' && <Field label="Desconto máximo (R$)" hint="Vazio: sem teto" inputMode="decimal" {...field('cap', 'maxDiscountCents')} />}
          <Field label="Corrida mínima (R$)" inputMode="decimal" {...field('minFare', 'minFareCents')} />
          <Field label="Começa em" type="date" {...field('startsAt', 'startsAt')} /><Field label="Vale até" type="date" {...field('expiresAt', 'expiresAt')} />
          <Field label="Total de usos" hint="Vazio: sem limite" inputMode="numeric" {...field('max', 'maxRedemptions')} /><Field label="Usos por pessoa" inputMode="numeric" {...field('perUser', 'perUserLimit')} />
        </div>
        <Switch label="Cupom ligado" checked={v.active} onChange={(active) => setV({ ...v, active })} />
        <div className="flex justify-end gap-2"><Button variant="secondary" onClick={onClose}>Voltar</Button><Button type="submit" loading={save.isPending}>Salvar</Button></div>
      </form>
    </Dialog>
  );
}
