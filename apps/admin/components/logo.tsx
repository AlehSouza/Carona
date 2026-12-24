export function Logo() {
  return (
    <div className="flex items-center gap-2 px-1">
      <svg viewBox="0 0 48 48" className="size-8" aria-hidden><path d="M35 12.5A16 16 0 1 0 35 35.5" stroke="var(--color-primary)" strokeWidth="7" strokeLinecap="round" fill="none" /><circle cx="35" cy="12.5" r="1.9" fill="var(--color-on-primary)" /><circle cx="38" cy="35" r="6.5" fill="var(--color-route)" /></svg>
      <span className="text-2xl font-bold tracking-tight">carona</span>
    </div>
  );
}
