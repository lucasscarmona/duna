import { Copy, LayoutTemplate, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Page } from '../../components/layout/AppShell';
import { Button } from '../../components/ui/Button';
import { Segmented } from '../../components/ui/controls';
import { CATEGORIES } from '../../domain/constants';
import { weeklyLoad } from '../../domain/routine';
import type { RoutineBlock, Weekday } from '../../domain/types';
import { formatDuration, isoWeekday, minutesIntoDay, WEEKDAY_SHORT, weekdayOrder } from '../../lib/dates';
import { useMediaQuery } from '../../lib/useMediaQuery';
import { moveOccurrence, updateBlock } from '../../store/actions';
import { useCurrentBlocks, useNow, useToday } from '../../store/hooks';
import { useData } from '../../store/store';
import { toast } from '../../store/toasts';
import { HabitsPanel } from '../habits/HabitsPanel';
import { BlockEditor, type EditorState } from './BlockEditor';
import { CopyDaySheet, TemplatesSheet } from './RoutineTools';
import { WeekGrid } from './WeekGrid';
import { WeekTable } from './WeekTable';

type Tab = 'semana' | 'montar' | 'habitos';

export function RoutinePage() {
  const [params, setParams] = useSearchParams();
  const current = useCurrentBlocks();
  const raw = params.get('aba');
  // A aba padrão é decidida ao abrir a tela e não muda sozinha (ex.: ao criar a primeira tarefa).
  const [fallback] = useState<Tab>(() => (current.length ? 'semana' : 'montar'));
  const tab: Tab = raw === 'montar' || raw === 'semana' || raw === 'habitos' ? raw : fallback;
  const setTab = (t: Tab) =>
    setParams(
      (p) => {
        p.set('aba', t);
        p.delete('editar');
        return p;
      },
      { replace: true },
    );

  return (
    <Page
      title="Rotina"
      wide
      actions={
        <Segmented
          label="Modo da rotina"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'semana', label: 'Semana' },
            { value: 'montar', label: 'Montar' },
            { value: 'habitos', label: 'Hábitos' },
          ]}
          className="min-w-[300px]"
        />
      }
    >
      {tab === 'montar' ? <RoutineBuilder /> : tab === 'habitos' ? <HabitsPanel /> : <WeekTable onEmpty={() => setTab('montar')} />}
    </Page>
  );
}

function RoutineBuilder() {
  const settings = useData((d) => d.settings);
  const blocks = useCurrentBlocks();
  const today = useToday();
  const now = useNow();
  const [params, setParams] = useSearchParams();
  const todayWd = isoWeekday(today);
  const isWide = useMediaQuery('(min-width: 768px)');
  const [mobileDay, setMobileDay] = useState<Weekday>(todayWd);
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [sheet, setSheet] = useState<'copy' | 'templates' | null>(null);
  const order = weekdayOrder(settings.weekStartsOn);
  const weekdays = isWide ? order : [mobileDay];
  const load = useMemo(() => weeklyLoad(blocks), [blocks]);

  // Abrir direto a edição de uma tarefa (ex.: vindo da tela Hoje).
  const editId = params.get('editar');
  const linked = editId ? blocks.find((b) => b.id === editId || b.seriesId === editId) : undefined;
  const activeEditor: EditorState | null =
    editor ?? (linked ? { mode: 'edit', blockId: linked.id, wd: linked.days.includes(todayWd) ? todayWd : linked.days[0] } : null);
  const closeEditor = () => {
    setEditor(null);
    if (editId) {
      setParams(
        (p) => {
          p.delete('editar');
          return p;
        },
        { replace: true },
      );
    }
  };

  const newTask = () => {
    const nextHour = Math.min(Math.ceil((now.getHours() * 60 + now.getMinutes()) / 60) * 60, 23 * 60);
    setEditor({ mode: 'create', wd: isWide ? todayWd : mobileDay, startMin: nextHour, durationMin: 60 });
  };

  const onMove = (block: RoutineBlock, fromWd: Weekday, toWd: Weekday, startMin: number) => {
    moveOccurrence(block.id, fromWd, toWd, startMin);
    if (fromWd === toWd && block.days.length > 1) {
      toast(`Horário de "${block.title}" mudou em todos os dias (${block.days.map((d) => WEEKDAY_SHORT[d]).join(', ')})`);
    }
  };

  const onResize = (block: RoutineBlock, durationMin: number) => {
    updateBlock(block.id, { durationMin });
  };

  const categories = CATEGORIES.map((c) => ({ ...c, min: load.byCategory[c.id] ?? 0 }))
    .filter((c) => c.min > 0)
    .sort((a, b) => b.min - a.min);
  const maxCat = Math.max(1, ...categories.map((c) => c.min));

  return (
    <div className="grid grid-cols-1 gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="primary" size="sm" icon={<Plus size={17} />} onClick={newTask}>
          Tarefa
        </Button>
        <Button size="sm" icon={<Copy size={15} />} onClick={() => setSheet('copy')}>
          Copiar dia
        </Button>
        <Button size="sm" icon={<LayoutTemplate size={15} />} onClick={() => setSheet('templates')}>
          Modelos
        </Button>
        <p className="w-full text-[12.5px] text-texto-3 sm:ml-2 sm:w-auto sm:flex-1">
          {isWide
            ? 'Arraste num horário vazio para criar. Arraste uma tarefa para mover e puxe a borda de baixo para mudar a duração.'
            : 'Toque num horário vazio para criar. Segure uma tarefa para arrastar.'}
        </p>
      </div>

      {!isWide && (
        <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4" role="tablist" aria-label="Dia da semana">
          {order.map((wd) => (
            <button
              key={wd}
              type="button"
              role="tab"
              aria-selected={wd === mobileDay}
              onClick={() => setMobileDay(wd)}
              className={`grid min-w-12 flex-1 justify-items-center rounded-xl border px-2 py-1.5 transition-colors ${
                wd === mobileDay ? 'border-ouro/70 bg-ouro/12 text-ouro' : 'border-linha bg-pedra text-texto-2'
              }`}
            >
              <span className="text-[13px] font-semibold">{WEEKDAY_SHORT[wd]}</span>
              <span className="text-[10.5px] text-texto-3">{load.byDay[wd] ? formatDuration(load.byDay[wd]) : '—'}</span>
            </button>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_260px] xl:items-start">
        <WeekGrid
          blocks={blocks}
          weekdays={weekdays}
          todayWd={todayWd}
          nowMin={minutesIntoDay(now, today)}
          startHour={settings.gridStartHour}
          endHour={settings.gridEndHour}
          snap={settings.snapMinutes}
          dayTotals={load.byDay}
          onCreate={(wd, startMin, durationMin) => setEditor({ mode: 'create', wd, startMin, durationMin })}
          onOpen={(block, wd) => setEditor({ mode: 'edit', blockId: block.id, wd })}
          onMove={onMove}
          onResize={onResize}
        />

        <aside className="card grid gap-3 p-4 xl:sticky xl:top-6" aria-label="Carga horária">
          <div>
            <p className="eyebrow">Carga horária</p>
            <p className="mt-1 text-[22px] font-semibold">
              {formatDuration(load.totalMin)} <span className="text-[14px] font-normal text-texto-3">por semana</span>
            </p>
          </div>
          {categories.length ? (
            <ul className="grid gap-2.5">
              {categories.map((c) => (
                <li key={c.id} className="grid gap-1">
                  <div className="flex justify-between text-[13px]">
                    <span>{c.name}</span>
                    <span className="text-texto-2">{formatDuration(c.min)}</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-pedra-2">
                    <div className="h-full rounded-full bg-ouro/80" style={{ width: `${(c.min / maxCat) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[13px] text-texto-3">Crie tarefas para ver quanto tempo vai para cada área da vida.</p>
          )}
        </aside>
      </div>

      {activeEditor && (
        <BlockEditor
          key={activeEditor.mode === 'edit' ? `e-${activeEditor.blockId}-${activeEditor.wd}` : `c-${activeEditor.wd}-${activeEditor.startMin}`}
          state={activeEditor}
          onClose={closeEditor}
        />
      )}
      {sheet === 'copy' && <CopyDaySheet defaultFrom={isWide ? todayWd : mobileDay} onClose={() => setSheet(null)} />}
      {sheet === 'templates' && <TemplatesSheet onClose={() => setSheet(null)} />}
    </div>
  );
}
