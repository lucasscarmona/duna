import { CalendarClock, Check, ListChecks, Plus, Swords } from 'lucide-react';
import { useMemo, useState } from 'react';
import { TaskIcon } from '../../components/icons';
import { Page } from '../../components/layout/AppShell';
import { Button } from '../../components/ui/Button';
import { PriorityBadge, ProgressBar, Toggle } from '../../components/ui/controls';
import { EmptyState } from '../../components/ui/feedback';
import { bossState, countdown, dueLabel, focusItems, groupAgenda } from '../../domain/agenda';
import { AGENDA_TYPES, agendaTypeName } from '../../domain/constants';
import { BOSS_BONUS } from '../../domain/game';
import type { AgendaItem, AgendaType } from '../../domain/types';
import { setAgendaDone } from '../../store/actions';
import { useAgendaItems, useToday } from '../../store/hooks';
import { toast } from '../../store/toasts';
import { AgendaEditor } from './AgendaEditor';

function complete(item: AgendaItem) {
  const r = setAgendaDone(item.id, true);
  const undo = { label: 'Desfazer', run: () => setAgendaDone(item.id, false) };
  if (r.boss) toast(`Chefão derrotado! "${item.title}" rendeu +${r.xp + BOSS_BONUS.xp} XP`, { tone: 'xp', action: undo });
  else toast(r.xp ? `+${r.xp} XP · ${item.title}` : `"${item.title}" concluído (limite diário de XP da agenda atingido)`, { tone: 'xp', action: undo });
}

function AgendaRow({ item, today, onOpen }: { item: AgendaItem; today: string; onOpen: (id: string) => void }) {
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
        onClick={() => (item.done ? setAgendaDone(item.id, false) : complete(item))}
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

export function AgendaPage() {
  const today = useToday();
  const items = useAgendaItems();
  const [filter, setFilter] = useState<AgendaType | 'todos'>('todos');
  const [showDone, setShowDone] = useState(false);
  const [editing, setEditing] = useState<{ id: string | null } | null>(null);

  const filtered = useMemo(() => (filter === 'todos' ? items : items.filter((i) => i.type === filter)), [items, filter]);
  const groups = useMemo(() => groupAgenda(filtered, today), [filtered, today]);
  const focus = useMemo(() => focusItems(filtered, today, 3), [filtered, today]);
  const done = useMemo(
    () => filtered.filter((i) => i.done).sort((a, b) => (b.doneAt ?? '').localeCompare(a.doneAt ?? '')).slice(0, 40),
    [filtered],
  );
  const open = (id: string | null) => setEditing({ id });

  return (
    <Page
      title="Agenda"
      actions={
        <Button variant="primary" icon={<Plus size={18} />} onClick={() => open(null)}>
          Novo
        </Button>
      }
    >
      <div className="grid grid-cols-1 gap-5">
        <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0" role="radiogroup" aria-label="Filtrar por tipo">
          {[{ id: 'todos' as const, name: 'Todos' }, ...AGENDA_TYPES].map((t) => (
            <button
              key={t.id}
              type="button"
              role="radio"
              aria-checked={filter === t.id}
              onClick={() => setFilter(t.id)}
              className={`shrink-0 rounded-full border px-3.5 py-1.5 text-[13.5px] transition-colors ${
                filter === t.id ? 'border-ouro/70 bg-ouro/12 text-ouro' : 'border-linha text-texto-2 hover:text-texto'
              }`}
            >
              {t.name}
            </button>
          ))}
        </div>

        {groups.length === 0 && !done.length ? (
          <EmptyState
            icon={<CalendarClock size={22} />}
            title="Agenda livre"
            action={
              <Button variant="primary" icon={<Plus size={18} />} onClick={() => open(null)}>
                Adicionar o primeiro
              </Button>
            }
          >
            Marque provas, projetos, entregas e compromissos. Os mais urgentes e mais próximos aparecem primeiro.
          </EmptyState>
        ) : (
          <>
            {focus.length > 1 && (
              <section className="card grid gap-2 p-4" aria-labelledby="foco-titulo">
                <h2 id="foco-titulo" className="eyebrow text-ouro">
                  Foco agora
                </h2>
                <ol className="grid gap-1.5">
                  {focus.map((item, i) => {
                    const c = countdown(item, today);
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => open(item.id)}
                          className="flex w-full items-center gap-3 rounded-lg px-1 py-1 text-left hover:bg-pedra-2"
                        >
                          <span className="w-4 text-[14px] font-semibold text-texto-3 tabular-nums">{i + 1}</span>
                          <span className="min-w-0 flex-1 truncate font-medium">{item.title}</span>
                          <span className={`text-[12.5px] font-medium ${c.tone === 'late' ? 'text-brasa' : c.tone === 'soon' ? 'text-poente' : 'text-texto-2'}`}>
                            {c.text}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ol>
              </section>
            )}

            {groups.map((g) => (
              <section key={g.id} className="grid gap-2" aria-labelledby={`grupo-${g.id}`}>
                <h2 id={`grupo-${g.id}`} className={`eyebrow px-1 ${g.id === 'atrasados' ? 'text-brasa' : ''}`}>
                  {g.label} · {g.items.length}
                </h2>
                <ul className="grid gap-2">
                  {g.items.map((item) => (
                    <AgendaRow key={item.id} item={item} today={today} onOpen={open} />
                  ))}
                </ul>
              </section>
            ))}

            {done.length > 0 && (
              <section className="grid gap-3">
                <Toggle checked={showDone} onChange={setShowDone} label={`Mostrar concluídos (${done.length})`} />
                {showDone && (
                  <ul className="grid gap-2">
                    {done.map((item) => (
                      <AgendaRow key={item.id} item={item} today={today} onOpen={open} />
                    ))}
                  </ul>
                )}
              </section>
            )}
          </>
        )}
      </div>

      {editing && <AgendaEditor itemId={editing.id} defaultDate={today} onClose={() => setEditing(null)} />}
    </Page>
  );
}
