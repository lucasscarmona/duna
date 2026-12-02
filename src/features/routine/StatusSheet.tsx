import { Check, CircleDashed, CircleSlash, Undo2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { Sheet } from '../../components/ui/Sheet';
import { taskXp, statusXp } from '../../domain/game';
import type { Difficulty, ID, ISODate, LogStatus } from '../../domain/types';
import { formatWeekdayDate } from '../../lib/dates';
import { setTaskStatus } from '../../store/actions';
import { toast } from '../../store/toasts';

export interface StatusTarget {
  seriesId: ID;
  date: ISODate;
  title: string;
  status: LogStatus | null;
  durationMin: number;
  difficulty: Difficulty;
}

/** Marca uma tarefa como feita, parcial, pulada com motivo, ou desmarca. */
export function applyStatus(target: Pick<StatusTarget, 'seriesId' | 'date' | 'title'>, status: LogStatus | null): number {
  const r = setTaskStatus(target.seriesId, target.date, status);
  if (!r.ok) {
    if (r.message) toast(r.message, { tone: 'error' });
    return 0;
  }
  if (r.bonus === 'gained') toast('Dia perfeito! +15 XP de bônus', { tone: 'xp' });
  return r.xp;
}

function Option({ icon, title, hint, onClick, active }: { icon: ReactNode; title: string; hint: string; onClick: () => void; active: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`flex w-full items-center gap-3 rounded-xl border p-3 text-left transition-colors ${
        active ? 'border-ouro/60 bg-ouro/8' : 'border-linha bg-pedra-2 hover:border-linha-forte'
      }`}
    >
      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-pedra-3">{icon}</span>
      <span className="grid gap-0.5">
        <span className="font-medium">{title}</span>
        <span className="text-[12.5px] text-texto-3">{hint}</span>
      </span>
    </button>
  );
}

export function StatusSheet({ target, onClose, extra }: { target: StatusTarget; onClose: () => void; extra?: ReactNode }) {
  const full = taskXp(target.durationMin, target.difficulty);
  const pick = (status: LogStatus | null) => {
    applyStatus(target, status);
    onClose();
  };
  return (
    <Sheet open onClose={onClose} size="sm" title={target.title}>
      <p className="mb-3 text-[13px] text-texto-3">{formatWeekdayDate(target.date)}</p>
      <div className="grid gap-2">
        <Option
          active={target.status === 'done'}
          icon={<Check size={18} className="text-oasis" />}
          title="Feita"
          hint={`Vale ${full} XP`}
          onClick={() => pick('done')}
        />
        <Option
          active={target.status === 'partial'}
          icon={<CircleDashed size={18} className="text-ouro" />}
          title="Fiz uma parte"
          hint={`Metade do XP (${statusXp('partial', full)})`}
          onClick={() => pick('partial')}
        />
        <Option
          active={target.status === 'skipped'}
          icon={<CircleSlash size={18} className="text-brisa" />}
          title="Pulei com motivo"
          hint="Folga, doença, imprevisto: não conta contra a sequência"
          onClick={() => pick('skipped')}
        />
        {target.status && (
          <Option active={false} icon={<Undo2 size={18} className="text-texto-2" />} title="Desmarcar" hint="Volta a ficar pendente" onClick={() => pick(null)} />
        )}
        {extra}
      </div>
    </Sheet>
  );
}
