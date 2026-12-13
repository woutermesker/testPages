import { motion } from 'framer-motion';
import { useId, useMemo, type ReactNode } from 'react';
import { formatters, tr, type Key } from '../i18n';
import { useStore } from '../store';

export function useT() {
  const lang = useStore((s) => s.lang);
  const units = useStore((s) => s.units);
  return useMemo(() => ({ lang, t: (k: Key, v?: Record<string, string | number>) => tr(lang, k, v), fmt: formatters(units) }), [lang, units]);
}

export const spring = { type: 'spring', stiffness: 420, damping: 36, mass: 0.9 } as const;

export function Segmented<T extends string | number>({ options, value, onChange, small, stacked }: { options: { id: T; label: ReactNode }[]; value: T; onChange: (v: T) => void; small?: boolean; stacked?: boolean }) {
  const id = useId();
  return (
    <div className="fill relative flex rounded-[10px] p-0.5" role="tablist">
      {options.map((o) => (
        <button key={String(o.id)} role="tab" aria-selected={o.id === value} onClick={() => onChange(o.id)} className={`relative z-10 min-w-0 flex-1 rounded-lg ${stacked ? 'px-0.5 py-1.5 text-[10.5px]' : small ? 'px-2 py-1 text-[12px]' : 'px-2 py-1.5 text-[13px]'} font-semibold ${o.id === value ? '' : 't2'}`}>
          {o.id === value && <motion.span layoutId={id} transition={spring} className="absolute inset-0 -z-10 rounded-lg shadow-sm" style={{ background: 'var(--glass-strong)', boxShadow: '0 1px 3px rgba(0,0,0,.14)' }} />}
          <span className={`flex items-center justify-center whitespace-nowrap ${stacked ? 'flex-col gap-0.5' : 'gap-1.5'}`}>{o.label}</span>
        </button>
      ))}
    </div>
  );
}

export function Toggle({ on, onChange, label, disabled }: { on: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <motion.button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      whileTap={disabled ? undefined : { scale: 0.94 }}
      onClick={() => onChange(!on)}
      className="relative block h-[31px] w-[51px] shrink-0 rounded-full p-0 transition-colors duration-200 disabled:opacity-40"
      style={{ background: on ? '#34c759' : 'var(--fill-strong)' }}
    >
      <motion.span initial={false} animate={{ x: on ? 20 : 0 }} transition={spring} className="absolute left-[2px] top-[2px] block h-[27px] w-[27px] rounded-full bg-white" style={{ boxShadow: '0 3px 8px rgba(0,0,0,.15), 0 1px 1px rgba(0,0,0,.16)' }} />
    </motion.button>
  );
}

/** A labelled switch row: tapping the label flips the switch as well. */
export function ToggleRow({ title, note, on, onChange, disabled }: { title: string; note?: string; on: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <button type="button" disabled={disabled} onClick={() => onChange(!on)} className={`min-w-0 flex-1 text-left ${disabled ? 'opacity-50' : ''}`}>
        <div className="text-[15px] font-medium">{title}</div>
        {note && <div className="t2 mt-0.5 text-[12px] leading-snug">{note}</div>}
      </button>
      <Toggle on={on} onChange={onChange} label={title} disabled={disabled} />
    </div>
  );
}

export function Row({ title, note, children }: { title: string; note?: string; children?: ReactNode }) {
  return (
    <div className="hair flex items-center justify-between gap-4 border-b py-3 last:border-b-0">
      <div className="min-w-0">
        <div className="text-[15px] font-medium">{title}</div>
        {note && <div className="t2 mt-0.5 text-[12px] leading-snug">{note}</div>}
      </div>
      {children}
    </div>
  );
}

export function Section({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section className="mb-5">
      {title && <div className="label mb-2 px-1">{title}</div>}
      <div className="fill rounded-2xl px-4 py-1">{children}</div>
    </section>
  );
}

export function Pill({ children, tone }: { children: ReactNode; tone?: 'accent' | 'plain' }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-semibold ${tone === 'accent' ? 'bg-accent' : 'fill'}`}>{children}</span>
  );
}
