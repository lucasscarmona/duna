import { Check, ListChecks, Swords } from 'lucide-react';
import { TaskIcon } from '../../components/icons';
import { PriorityBadge, ProgressBar } from '../../components/ui/controls';
import { bossState, countdown, dueLabel } from '../../domain/agenda';
import { AGENDA_TYPES, agendaTypeName } from '../../domain/constants';
import { BOSS_BONUS } from '../../domain/game';
import type { AgendaItem } from '../../domain/types';
import { setAgendaDone } from '../../store/actions';
import { toast } from '../../store/toasts';

export function completeAgendaItem(item: AgendaItem) {
  const r = setAgendaDone(item.id, true);
  const undo = { label: 'Desfazer', run: () => setAgendaDone(item.id, false) };
  if (r.boss) toast(`Chefão derrotado! "${item.title}" rendeu +${r.xp + BOSS_BONUS.xp} XP`, { tone: 'xp', action: undo });
  else toast(r.xp ? `+${r.xp} XP · ${item.title}` : `"${item.title}" concluído (limite diário de XP da agenda atingido)`, { tone: 'xp', action: undo });
}

export function AgendaRow({ item, today, onOpen }: { item: AgendaItem; today: string; onOpen: (id: string) => void }) {
  const icon = AGENDA_TYPES.find((t) => t.id === item.type)?.icon ?? 'bell';
  const c = countdown(item, today);
  const boss = bossState(item);
  const doneSubs = item.subtasks.filter((s) => s.done).length;
  return (
    <li className="card flex items-start gap-3 p-3">
      <button
        type="button"
        role="checkbox"
        aria-checked={item.done}
        aria-label={item.done ? `Reabrir ${item.title}` : `Concluir ${item.title}`}
        onClick={() => (item.done ? setAgendaDone(item.id, false) : completeAgendaItem(item))}
        className={`mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg border-2 transition-colors ${
          item.done ? 'border-oasis bg-oasis text-tinta' : 'border-linha-forte hover:border-oasis'
        }`}
      >
        {item.done && <Check size={16} strokeWidth={3} />}
      </button>
      <button type="button" onClick={() => onOpen(item.id)} className="grid min-w-0 flex-1 gap-1.5 text-left">
        <span className="flex items-start justify-between gap-2">
          <span className={`flex min-w-0 items-center gap-2 font-medium ${item.done ? 'text-texto-3 line-through' : ''}`}>
            <TaskIcon id={icon} size={16} className="shrink-0 text-ouro" />
            <span className="truncate">{item.title}</span>
          </span>
          {!item.done && <PriorityBadge priority={item.priority} />}
        </span>
        {boss && !item.done && (
          <span className="grid gap-1">
            <span className="flex items-center gap-1.5 text-[12px] text-texto-2">
              <Swords size={13} className="text-brasa" aria-hidden="true" /> Chefão · {boss.remaining} de {boss.total} etapas restantes
            </span>
            <ProgressBar value={boss.hp} color="var(--color-brasa)" className="h-1.5" label="Vida do chefão" />
          </span>
        )}
        <span className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[12.5px] text-texto-3">
          <span>
            {agendaTypeName(item.type)} · {dueLabel(item)}
          </span>
          {!boss && item.subtasks.length > 0 && (
            <span className="inline-flex items-center gap-1">
              <ListChecks size={13} aria-hidden="true" />
              {doneSubs}/{item.subtasks.length}
            </span>
          )}
          {!item.done && (
            <span className={`font-medium ${c.tone === 'late' ? 'text-brasa' : c.tone === 'soon' ? 'text-poente' : 'text-texto-2'}`}>{c.text}</span>
          )}
        </span>
      </button>
    </li>
  );
}
