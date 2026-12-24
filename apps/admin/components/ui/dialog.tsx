'use client';
import { X } from 'lucide-react';
import { Dialog as Radix } from 'radix-ui';
import { type ReactNode, useState } from 'react';
import { cn } from '@/lib/utils';
import { Button } from './button';
import { TextArea } from './form';

export function Dialog({ open, onClose, title, description, children, wide }: { open: boolean; onClose: () => void; title: string; description?: string; children: ReactNode; wide?: boolean }) {
  return (
    <Radix.Root open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <Radix.Portal>
        <Radix.Overlay className="fixed inset-0 z-40 bg-black/60" />
        <Radix.Content {...(!description && { 'aria-describedby': undefined })} className={cn('fixed inset-x-3 top-1/2 z-50 mx-auto grid max-h-[92dvh] max-w-md -translate-y-1/2 gap-5 overflow-y-auto rounded-card bg-surface p-6 shadow-2xl animate-enter', wide && 'max-w-3xl')}>
          <div className="flex items-start justify-between gap-4">
            <div className="grid gap-1"><Radix.Title className="text-xl font-bold tracking-tight">{title}</Radix.Title>{description && <Radix.Description className="text-sm text-muted">{description}</Radix.Description>}</div>
            <Radix.Close asChild><Button variant="ghost" size="icon" aria-label="Fechar" className="-mt-2 -mr-2"><X /></Button></Radix.Close>
          </div>
          {children}
        </Radix.Content>
      </Radix.Portal>
    </Radix.Root>
  );
}

/** Confirmação com motivo: o texto vai para o histórico e, quando couber, para a pessoa afetada. */
export function ReasonDialog({ open, onClose, title, description, confirm, pending, onConfirm }: { open: boolean; onClose: () => void; title: string; description: string; confirm: string; pending: boolean; onConfirm: (reason: string) => void }) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  return (
    <Dialog open={open} onClose={onClose} title={title} description={description}>
      <form className="grid gap-5" onSubmit={(e) => { e.preventDefault(); if (reason.trim().length < 5) setError('Explique em pelo menos 5 letras.'); else onConfirm(reason.trim()); }}>
        <TextArea label="Motivo" value={reason} maxLength={200} onChange={(e) => { setReason(e.target.value); setError(''); }} error={error || undefined} />
        <div className="flex justify-end gap-2"><Button variant="secondary" onClick={onClose}>Voltar</Button><Button type="submit" variant="danger" loading={pending}>{confirm}</Button></div>
      </form>
    </Dialog>
  );
}
