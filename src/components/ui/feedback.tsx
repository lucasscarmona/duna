import { X } from 'lucide-react';
import { useCallback, useRef, useState, type ReactNode } from 'react';
import { dismissToast, useToasts } from '../../store/toasts';

export function EmptyState({ icon, title, children, action }: { icon?: ReactNode; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="card grid justify-items-center gap-3 px-6 py-10 text-center">
      {icon && <div className="grid size-12 place-items-center rounded-2xl bg-pedra-2 text-ouro">{icon}</div>}
      <h3 className="text-[16px] font-semibold">{title}</h3>
      {children && <div className="max-w-[44ch] text-[14px] text-texto-2">{children}</div>}
      {action}
    </div>
  );
}

export function Toaster() {
  const toasts = useToasts((s) => s.toasts);
  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-[calc(84px+env(safe-area-inset-bottom))] z-50 flex flex-col items-center gap-2 px-4 lg:bottom-6 lg:pl-60"
      role="status"
      aria-live="polite"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`pointer-events-auto flex max-w-[480px] animate-entra items-center gap-3 rounded-2xl border px-4 py-2.5 text-[14px] shadow-[0_12px_30px_-10px_rgb(0_0_0/0.6)] ${
            t.tone === 'xp'
              ? 'border-crepusculo/60 bg-[color-mix(in_srgb,var(--color-crepusculo)_18%,var(--color-pedra-2))]'
              : t.tone === 'error'
                ? 'border-brasa/50 bg-[color-mix(in_srgb,var(--color-brasa)_14%,var(--color-pedra-2))]'
                : 'border-linha bg-pedra-2'
          }`}
        >
          <span className="min-w-0 flex-1">{t.text}</span>
          {t.action && (
            <button
              type="button"
              onClick={() => {
                t.action!.run();
                dismissToast(t.id);
              }}
              className="font-semibold text-ouro hover:text-ouro-claro"
            >
              {t.action.label}
            </button>
          )}
          <button type="button" aria-label="Fechar aviso" onClick={() => dismissToast(t.id)} className="text-texto-3 hover:text-texto">
            <X size={15} />
          </button>
        </div>
      ))}
    </div>
  );
}

interface Float {
  id: number;
  text: string;
  positive: boolean;
}

/** "+14 XP" que sobe e some ao marcar uma tarefa. */
export function useXpFloats() {
  const [floats, setFloats] = useState<Float[]>([]);
  const seq = useRef(0);
  const spawn = useCallback((xp: number) => {
    if (!xp) return;
    const id = ++seq.current;
    setFloats((f) => [...f, { id, text: `${xp > 0 ? '+' : '−'}${Math.abs(xp)} XP`, positive: xp > 0 }]);
    setTimeout(() => setFloats((f) => f.filter((x) => x.id !== id)), 1000);
  }, []);
  return { floats, spawn };
}

export function XpFloats({ floats }: { floats: Float[] }) {
  return (
    <>
      {floats.map((f) => (
        <span
          key={f.id}
          aria-hidden="true"
          className={`pointer-events-none absolute top-1 right-3 animate-sobe font-game text-[15px] font-semibold ${
            f.positive ? 'text-crepusculo' : 'text-texto-3'
          }`}
        >
          {f.text}
        </span>
      ))}
    </>
  );
}
