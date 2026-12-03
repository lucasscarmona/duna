import { CalendarClock, CalendarDays, List, Plus, Share } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Page } from '../../components/layout/AppShell';
import { Button, IconButton } from '../../components/ui/Button';
import { Segmented, Toggle } from '../../components/ui/controls';
import { EmptyState } from '../../components/ui/feedback';
import { countdown, focusItems, groupAgenda } from '../../domain/agenda';
import { monthOf, type YearMonth } from '../../domain/calendar';
import { AGENDA_TYPES } from '../../domain/constants';
import type { AgendaType, ISODate } from '../../domain/types';
import { useAgendaItems, useToday } from '../../store/hooks';
import { useData } from '../../store/store';
import { AgendaEditor } from './AgendaEditor';
import { AgendaRow } from './AgendaRow';
import { ExportSheet } from './ExportSheet';
import { MonthView } from './MonthView';

export function AgendaPage() {
  const today = useToday();
  const items = useAgendaItems();
  const [filter, setFilter] = useState<AgendaType | 'todos'>('todos');
  const [showDone, setShowDone] = useState(false);
  const [editing, setEditing] = useState<{ id: string | null; date?: ISODate } | null>(null);
  const [exporting, setExporting] = useState(false);
  const [params, setParams] = useSearchParams();
  const view = params.get('ver') === 'mes' ? 'mes' : 'lista';
  const setView = (v: 'lista' | 'mes') =>
    setParams(
      (p) => {
        if (v === 'mes') p.set('ver', 'mes');
        else p.delete('ver');
        return p;
      },
      { replace: true },
    );
  const weekStartsOn = useData((d) => d.settings.weekStartsOn);
  const [month, setMonth] = useState<YearMonth>(() => monthOf(today));
  const [selected, setSelected] = useState<ISODate>(today);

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
        <>
          <IconButton label="Exportar para o calendário" onClick={() => setExporting(true)}>
            <Share size={18} />
          </IconButton>
          <Button variant="primary" icon={<Plus size={18} />} onClick={() => open(null)}>
            Novo
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-5">
        <Segmented
          label="Ver a agenda como"
          value={view}
          onChange={setView}
          className="w-full sm:w-max"
          options={[
            { value: 'lista', label: <><List size={16} aria-hidden="true" /> Lista</> },
            { value: 'mes', label: <><CalendarDays size={16} aria-hidden="true" /> Mês</> },
          ]}
        />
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

        {view === 'mes' ? (
          <MonthView
            items={filtered}
            today={today}
            weekStartsOn={weekStartsOn}
            month={month}
            onMonth={(ym) => {
              setMonth(ym);
              const first = `${ym.year}-${String(ym.month).padStart(2, '0')}-01`;
              const same = monthOf(today);
              setSelected(same.year === ym.year && same.month === ym.month ? today : first);
            }}
            selected={selected}
            onSelect={(d) => {
              setSelected(d);
              const ym = monthOf(d);
              if (ym.year !== month.year || ym.month !== month.month) setMonth(ym);
            }}
            onOpen={open}
            onNew={(date) => setEditing({ id: null, date })}
          />
        ) : groups.length === 0 && !done.length ? (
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

      {editing && <AgendaEditor itemId={editing.id} defaultDate={editing.date ?? today} onClose={() => setEditing(null)} />}
      {exporting && <ExportSheet onClose={() => setExporting(false)} />}
    </Page>
  );
}
