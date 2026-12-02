import { Eye, EyeOff } from 'lucide-react';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { PRIORITIES, TASK_COLORS } from '../../domain/constants';
import type { Priority, TaskColorId, Weekday } from '../../domain/types';
import { WEEKDAY_INITIAL, WEEKDAY_LONG, weekdayOrder } from '../../lib/dates';
import { TASK_ICONS } from '../icons';

export function Field({ label, hint, children, htmlFor }: { label: ReactNode; hint?: ReactNode; children: ReactNode; htmlFor?: string }) {
  return (
    <div className="grid gap-1.5">
      <label htmlFor={htmlFor} className="text-[13px] font-medium text-texto-2">
        {label}
      </label>
      {children}
      {hint && <p className="text-[12.5px] text-texto-3">{hint}</p>}
    </div>
  );
}

/** Grupo de rótulo para controles que não são um único input. */
export function FieldGroup({ label, hint, children }: { label: ReactNode; hint?: ReactNode; children: ReactNode }) {
  return (
    <div role="group" className="grid gap-1.5">
      <span className="text-[13px] font-medium text-texto-2">{label}</span>
      {children}
      {hint && <p className="text-[12.5px] text-texto-3">{hint}</p>}
    </div>
  );
}

export function Segmented<T extends string | number>({
  value,
  onChange,
  options,
  label,
  className = '',
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: ReactNode; title?: string }[];
  label: string;
  className?: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className={`flex flex-wrap gap-1 rounded-xl border border-linha bg-pedra-2 p-1 ${className}`}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={String(o.value)}
            type="button"
            role="radio"
            aria-checked={active}
            title={o.title}
            onClick={() => onChange(o.value)}
            className={`flex min-h-9 flex-1 items-center justify-center gap-1.5 rounded-[9px] px-3 text-[13.5px] font-medium transition-colors ${
              active ? 'bg-pedra-3 text-texto shadow-[0_0_0_1px_var(--color-linha-forte)]' : 'text-texto-2 hover:text-texto'
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function ColorPicker({ value, onChange, label = 'Cor' }: { value: TaskColorId; onChange: (c: TaskColorId) => void; label?: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
      {TASK_COLORS.map((c) => {
        const active = c.id === value;
        return (
          <button
            key={c.id}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={c.name}
            title={c.name}
            onClick={() => onChange(c.id)}
            className="size-9 rounded-[10px] border-2 transition-transform hover:scale-105"
            style={{
              background: c.hex,
              borderColor: active ? 'var(--color-texto)' : 'transparent',
              boxShadow: 'inset 0 0 0 2px var(--color-pedra)',
            }}
          />
        );
      })}
    </div>
  );
}

export function IconPicker({ value, onChange, color }: { value: string; onChange: (id: string) => void; color: string }) {
  return (
    <div role="radiogroup" aria-label="Ícone" className="grid grid-cols-[repeat(auto-fill,minmax(40px,1fr))] gap-1.5">
      {TASK_ICONS.map(({ id, label, Icon }) => {
        const active = id === value;
        return (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={label}
            title={label}
            onClick={() => onChange(id)}
            className={`grid h-10 place-items-center rounded-[10px] border transition-colors ${
              active ? 'tint-strong text-texto' : 'border-linha bg-pedra-2 text-texto-2 hover:text-texto'
            }`}
            style={active ? ({ '--c': color } as CSSProperties) : undefined}
          >
            <Icon size={18} aria-hidden="true" />
          </button>
        );
      })}
    </div>
  );
}

export function DayPicker({
  value,
  onChange,
  weekStartsOn,
}: {
  value: Weekday[];
  onChange: (days: Weekday[]) => void;
  weekStartsOn: 0 | 1;
}) {
  const order = weekdayOrder(weekStartsOn);
  const toggle = (d: Weekday) => onChange(value.includes(d) ? value.filter((x) => x !== d) : [...value, d]);
  const preset = (days: Weekday[]) => onChange(days);
  return (
    <div className="grid gap-2">
      <div className="flex gap-1.5">
        {order.map((d) => {
          const active = value.includes(d);
          return (
            <button
              key={d}
              type="button"
              aria-pressed={active}
              aria-label={WEEKDAY_LONG[d]}
              title={WEEKDAY_LONG[d]}
              onClick={() => toggle(d)}
              className={`grid h-10 flex-1 place-items-center rounded-[10px] border text-[14px] font-semibold transition-colors ${
                active ? 'border-ouro/70 bg-ouro/15 text-ouro' : 'border-linha bg-pedra-2 text-texto-3 hover:text-texto'
              }`}
            >
              {WEEKDAY_INITIAL[d]}
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap gap-1.5 text-[12.5px]">
        {(
          [
            ['Todos os dias', [1, 2, 3, 4, 5, 6, 7]],
            ['Dias úteis', [1, 2, 3, 4, 5]],
            ['Fim de semana', [6, 7]],
          ] as [string, Weekday[]][]
        ).map(([name, days]) => (
          <button
            key={name}
            type="button"
            onClick={() => preset(days)}
            className="rounded-full border border-linha px-2.5 py-1 text-texto-2 hover:border-linha-forte hover:text-texto"
          >
            {name}
          </button>
        ))}
      </div>
    </div>
  );
}

export function PriorityMeter({ level, className = '' }: { level: Priority; className?: string }) {
  return (
    <span className={`inline-flex h-3 items-end gap-[2px] ${className}`} aria-hidden="true">
      {[4, 7, 10, 12].map((h, i) => (
        <i key={h} className="w-[3px] rounded-[1px] bg-current" style={{ height: h, opacity: i < level ? 1 : 0.28 }} />
      ))}
    </span>
  );
}

export function PriorityBadge({ priority, className = '' }: { priority: Priority; className?: string }) {
  const p = PRIORITIES[priority - 1];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-[3px] text-[12px] font-semibold whitespace-nowrap ${className}`}
      style={{ color: p.hex, background: `color-mix(in srgb, ${p.hex} 15%, transparent)` }}
    >
      <PriorityMeter level={priority} />
      {p.name}
    </span>
  );
}

export function PriorityPicker({ value, onChange }: { value: Priority; onChange: (p: Priority) => void }) {
  return (
    <div role="radiogroup" aria-label="Prioridade" className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
      {PRIORITIES.map((p) => {
        const active = p.id === value;
        return (
          <button
            key={p.id}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(p.id)}
            className="flex h-10 items-center justify-center gap-2 rounded-[10px] border text-[13.5px] font-semibold transition-colors"
            style={{
              color: active ? p.hex : 'var(--color-texto-2)',
              borderColor: active ? `color-mix(in srgb, ${p.hex} 65%, transparent)` : 'var(--color-linha)',
              background: active ? `color-mix(in srgb, ${p.hex} 14%, var(--color-pedra-2))` : 'var(--color-pedra-2)',
            }}
          >
            <PriorityMeter level={p.id} />
            {p.name}
          </button>
        );
      })}
    </div>
  );
}

export function ProgressBar({
  value,
  color = 'var(--color-crepusculo)',
  className = 'h-2',
  label,
}: {
  value: number;
  color?: string;
  className?: string;
  label?: string;
}) {
  const pct = Math.max(0, Math.min(1, value)) * 100;
  return (
    <div
      className={`overflow-hidden rounded-full bg-pedra-2 ${className}`}
      role={label ? 'progressbar' : undefined}
      aria-label={label}
      aria-valuenow={label ? Math.round(pct) : undefined}
      aria-valuemin={label ? 0 : undefined}
      aria-valuemax={label ? 100 : undefined}
    >
      <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${pct}%`, background: color }} />
    </div>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  hint,
  disabled = false,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  hint?: string;
  disabled?: boolean;
}) {
  return (
    <label className={`flex items-start justify-between gap-4 ${disabled ? 'cursor-wait opacity-60' : 'cursor-pointer'}`}>
      <span className="grid gap-0.5">
        <span className="text-[14.5px]">{label}</span>
        {hint && <span className="text-[12.5px] text-texto-3">{hint}</span>}
      </span>
      <span className="relative mt-0.5 inline-flex">
        <input type="checkbox" className="peer sr-only" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
        <span className="h-6 w-11 rounded-full border border-linha bg-pedra-3 transition-colors peer-checked:border-oasis/70 peer-checked:bg-oasis/40 peer-focus-visible:outline-2 peer-focus-visible:outline-ouro" />
        <span className="absolute top-1 left-1 size-4 rounded-full bg-texto-2 transition-transform peer-checked:translate-x-5 peer-checked:bg-texto" />
      </span>
    </label>
  );
}

/**
 * Campo de senha com o olho para mostrar o que foi digitado. O botão fica fora
 * do <input> (dentro da mesma moldura) para não brigar com os ícones que os
 * gerenciadores de senha colocam no canto do campo.
 */
export function PasswordInput({
  id,
  value,
  onChange,
  autoComplete,
  autoFocus,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: 'current-password' | 'new-password';
  autoFocus?: boolean;
}) {
  const [visible, setVisible] = useState(false);
  const ref = useRef<HTMLInputElement>(null);

  // Esconde de novo ao enviar, para o navegador oferecer salvar a senha.
  useEffect(() => {
    const form = ref.current?.form;
    if (!form) return;
    const hide = () => setVisible(false);
    form.addEventListener('submit', hide);
    return () => form.removeEventListener('submit', hide);
  }, []);

  return (
    <div className="field flex items-center gap-1 pr-1 focus-within:border-ouro">
      <input
        ref={ref}
        id={id}
        type={visible ? 'text' : 'password'}
        className="h-[42px] min-w-0 flex-1 bg-transparent text-texto outline-none placeholder:text-texto-3 focus-visible:outline-none"
        autoComplete={autoComplete}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        autoFocus={autoFocus}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      <button
        type="button"
        aria-label={visible ? 'Esconder senha' : 'Mostrar senha'}
        aria-pressed={visible}
        aria-controls={id}
        title={visible ? 'Esconder senha' : 'Mostrar senha'}
        // Mantém o cursor no campo ao clicar no olho.
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => setVisible((v) => !v)}
        className="grid size-9 shrink-0 place-items-center rounded-lg text-texto-3 transition-colors hover:bg-pedra-3 hover:text-texto"
      >
        {visible ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
      </button>
    </div>
  );
}
