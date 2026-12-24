'use client';
import { ACCENT_LABEL, ACCENTS, FONT_SCALE_LABEL, FONT_SCALES, THEME_MODES } from '@carona/shared';
import { useAppearance } from '@/components/providers';
import { Card, PageHeader } from '@/components/ui/display';
import { Switch } from '@/components/ui/form';

const MODE = { dark: 'Escuro', light: 'Claro' };

export default function Settings() {
  const { appearance: a, update } = useAppearance();
  return (
    <>
      <PageHeader title="Aparência e acessibilidade" detail="Vale na hora e fica salvo neste navegador." />
      <div className="grid max-w-2xl gap-4">
        <Card className="grid gap-4 p-6"><h2 className="font-semibold">Tema</h2><Options label="Tema" options={THEME_MODES.map((m) => [m, MODE[m]])} value={a.mode} onChange={(mode) => update({ mode })} /><p className="text-sm font-medium">Cor de destaque</p><Options label="Cor de destaque" options={ACCENTS.map((x) => [x, ACCENT_LABEL[x]])} value={a.accent} onChange={(accent) => update({ accent, colorBlind: false })} /></Card>
        <Card className="grid gap-5 p-6">
          <h2 className="font-semibold">Acessibilidade</h2>
          <div className="grid gap-1"><Switch label="Cores para daltonismo" checked={a.colorBlind} onChange={(colorBlind) => update({ colorBlind })} /><p className="text-sm text-muted">Usa azul e laranja, fáceis de distinguir, no lugar da cor de destaque</p></div>
          <div className="grid gap-2"><p className="text-sm font-medium">Tamanho da fonte</p><Options label="Tamanho da fonte" options={FONT_SCALES.map((s) => [s, FONT_SCALE_LABEL[s]])} value={a.fontScale} onChange={(fontScale) => update({ fontScale })} /></div>
        </Card>
      </div>
    </>
  );
}
function Options<T extends string | number>({ label, options, value, onChange }: { label: string; options: [T, string][]; value: T; onChange: (v: T) => void }) {
  return <div role="group" aria-label={label} className="flex flex-wrap gap-2">{options.map(([v, text]) => <button key={v} aria-pressed={v === value} onClick={() => onChange(v)} className="h-10 rounded-xl border px-4 text-sm font-medium transition hover:bg-sunken aria-pressed:border-primary aria-pressed:bg-primary-soft aria-pressed:text-primary">{text}</button>)}</div>;
}
