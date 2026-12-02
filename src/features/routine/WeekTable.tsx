import { Check, ChevronLeft, ChevronRight, Minus, X } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { TaskIcon } from '../../components/icons';
import { Button, IconButton } from '../../components/ui/Button';
import { colorHex } from '../../domain/constants';
import { blocksOn } from '../../domain/routine';
import { canCheck, cellState, dayStats, type CellState } from '../../domain/tracking';
import type { Difficulty, ISODate, TaskColorId, TaskLog } from '../../domain/types';
import { addDays, formatMinutes, formatRange, isoWeekday, WEEKDAY_SHORT, weekDates } from '../../lib/dates';
import { cssVars } from '../../lib/style';
import { useBlocks, useLookup, useToday } from '../../store/hooks';
import { useData } from '../../store/store';
import { applyStatus, StatusSheet, type StatusTarget } from './StatusSheet';

interface Row {
  seriesId: string;
  title: string;
  icon: string;
  color: TaskColorId;
  startMin: number;
  durationMin: number;
  difficulty: Difficulty;
  cells: { date: ISODate; scheduled: boolean; log?: TaskLog }[];
}

const STATE_LABEL: Record<CellState, string> = {
  done: 'Feita',
  partial: 'Parcial',
  skipped: 'Pulada com motivo',
  missed: 'Não feita',
  pending: 'Pendente',
  late: 'Pendente de ontem: ainda dá para marcar',
  future: 'Ainda não chegou',
  none: 'Sem tarefa',
};

function Cell({ state, color }: { state: CellState; color: string }) {
  const base = 'grid size-7 place-items-center rounded-[8px] text-[13px] transition-colors sm:size-8 sm:rounded-[9px]';
  switch (state) {
    case 'done':
      return (
        <span className={`${base} bg-[var(--c)] text-tinta`} style={cssVars({ '--c': color })}>
          <Check size={16} strokeWidth={3} aria-hidden="true" />
        </span>
      );
    case 'partial':
      return (
        <span
          className={`${base} border-2 border-[var(--c)]`}
          style={cssVars({ '--c': color }, { background: `linear-gradient(135deg, ${color} 50%, transparent 50%)` })}
        />
      );
    case 'skipped':
      return (
        <span className={`${base} border-2 border-dashed border-linha-forte text-texto-3`}>
          <Minus size={14} aria-hidden="true" />
        </span>
      );
    case 'missed':
      return (
        <span className={`${base} bg-pedra-2 text-texto-3`}>
          <X size={14} aria-hidden="true" />
        </span>
      );
    case 'pending':
      return <span className={`${base} border-2`} style={{ borderColor: `color-mix(in srgb, ${color} 70%, transparent)` }} />;
    case 'late':
      return <span className={`${base} border-2 border-dashed`} style={{ borderColor: `color-mix(in srgb, ${color} 70%, transparent)` }} />;
    case 'future':
      return <span className={`${base} border border-linha opacity-60`} />;
    default:
      return <span className={`${base} text-linha-forte`}>·</span>;
  }
}

export function WeekTable({ onEmpty }: { onEmpty: () => void }) {
  const today = useToday();
  const weekStartsOn = useData((d) => d.settings.weekStartsOn);
  const logsRec = useData((d) => d.logs);
  const ledger = useData((d) => d.ledger);
  const blocks = useBlocks();
  const lookup = useLookup();
  const [offset, setOffset] = useState(0);
  const [menu, setMenu] = useState<StatusTarget | null>(null);
  const pressTimer = useRef<number | null>(null);
  const suppressClick = useRef(false);

  const dates = useMemo(() => weekDates(addDays(today, offset * 7), weekStartsOn), [today, offset, weekStartsOn]);

  const rows = useMemo(() => {
    const map = new Map<string, Row>();
    const empty = () => dates.map((date) => ({ date, scheduled: false }) as Row['cells'][number]);
    dates.forEach((date, i) => {
      for (const b of blocksOn(blocks, date)) {
        let row = map.get(b.seriesId);
        if (!row) {
          row = { seriesId: b.seriesId, title: '', icon: '', color: 'pedra', startMin: 0, durationMin: 0, difficulty: 'normal', cells: empty() };
          map.set(b.seriesId, row);
        }
        row.cells[i].scheduled = true;
        Object.assign(row, { title: b.title, icon: b.icon, color: b.color, startMin: b.startMin, durationMin: b.durationMin, difficulty: b.difficulty });
      }
    });
    for (const log of Object.values(logsRec)) {
      if (log.deletedAt) continue;
      const i = dates.indexOf(log.date);
      if (i < 0) continue;
      let row = map.get(log.seriesId);
      if (!row) {
        row = { seriesId: log.seriesId, ...log.snapshot, cells: empty() };
        map.set(log.seriesId, row);
      }
      row.cells[i].log = log;
    }
    return [...map.values()].sort((a, b) => a.startMin - b.startMin || a.title.localeCompare(b.title, 'pt-BR'));
  }, [blocks, logsRec, dates]);

  const summary = useMemo(() => {
    const stats = dates.filter((d) => d <= today).map((d) => dayStats(blocks, lookup, d));
    const ratios = stats.map((s) => s.ratio).filter((r): r is number => r !== null);
    const xp = Object.values(ledger)
      .filter((e) => !e.deletedAt && e.date >= dates[0] && e.date <= dates[6])
      .reduce((sum, e) => sum + e.xp, 0);
    return {
      pct: ratios.length ? Math.round((ratios.reduce((a, b) => a + b, 0) / ratios.length) * 100) : null,
      perfect: stats.filter((s) => s.perfect).length,
      xp,
      perDay: dates.map((d) => (d > today ? null : dayStats(blocks, lookup, d).ratio)),
    };
  }, [dates, today, blocks, lookup, ledger]);

  const openMenu = (row: Row, date: ISODate, log?: TaskLog) =>
    setMenu({ seriesId: row.seriesId, date, title: row.title, status: log?.status ?? null, durationMin: row.durationMin, difficulty: row.difficulty });

  const clickCell = (row: Row, date: ISODate, state: CellState) => {
    if (suppressClick.current) {
      suppressClick.current = false;
      return;
    }
    applyStatus({ seriesId: row.seriesId, date, title: row.title }, state === 'done' ? null : 'done');
  };

  const startPress = (row: Row, date: ISODate, log?: TaskLog) => {
    pressTimer.current = window.setTimeout(() => {
      suppressClick.current = true;
      navigator.vibrate?.(8);
      openMenu(row, date, log);
    }, 450);
  };
  const endPress = () => {
    if (pressTimer.current) window.clearTimeout(pressTimer.current);
    pressTimer.current = null;
  };

  if (!rows.length && offset === 0) {
    return (
      <div className="card grid justify-items-center gap-3 px-6 py-12 text-center">
        <h2 className="text-[17px] font-semibold">Sua rotina está vazia</h2>
        <p className="max-w-[44ch] text-texto-2">Monte a semana com as tarefas de cada horário. Depois é só marcar aqui o que você fez.</p>
        <Button variant="primary" onClick={onEmpty}>
          Montar rotina
        </Button>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <IconButton label="Semana anterior" onClick={() => setOffset((o) => o - 1)}>
          <ChevronLeft size={20} />
        </IconButton>
        <div className="min-w-[130px] text-center font-medium">{formatRange(dates[0], dates[6])}</div>
        <IconButton label="Próxima semana" onClick={() => setOffset((o) => o + 1)}>
          <ChevronRight size={20} />
        </IconButton>
        {offset !== 0 && (
          <Button size="sm" variant="ghost" onClick={() => setOffset(0)}>
            Esta semana
          </Button>
        )}
        <div className="ml-auto flex flex-wrap gap-2 text-[13px]">
          <span className="rounded-full border border-linha bg-pedra-2 px-3 py-1">
            {summary.pct === null ? 'Sem dias contados' : `${summary.pct}% cumprido`}
          </span>
          <span className="rounded-full border border-linha bg-pedra-2 px-3 py-1 font-game text-crepusculo">+{summary.xp} XP</span>
          {summary.perfect > 0 && (
            <span className="rounded-full border border-oasis/40 bg-oasis/10 px-3 py-1 text-oasis">
              {summary.perfect} {summary.perfect === 1 ? 'dia perfeito' : 'dias perfeitos'}
            </span>
          )}
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="scroll-x">
          <table className="w-full min-w-[340px] border-separate border-spacing-0 text-[13px] sm:min-w-[600px] sm:text-[13.5px]">
            <thead>
              <tr>
                <th scope="col" className="sticky left-0 z-10 bg-pedra px-2 py-2.5 text-left text-[12px] font-semibold text-texto-3 sm:px-3">
                  Tarefa
                </th>
                {dates.map((d) => (
                  <th
                    key={d}
                    scope="col"
                    className={`px-0.5 py-2.5 text-center text-[12px] font-semibold sm:px-1 ${d === today ? 'text-ouro' : 'text-texto-3'}`}
                  >
                    {WEEKDAY_SHORT[isoWeekday(d)]}
                    <span className="block text-[12px] font-normal tabular-nums">{Number(d.slice(8))}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const hex = colorHex(row.color);
                return (
                  <tr key={row.seriesId} className="[&>*]:border-t [&>*]:border-linha">
                    <th scope="row" className="sticky left-0 z-10 w-[108px] max-w-[108px] bg-pedra px-2 py-1.5 text-left font-normal sm:w-auto sm:max-w-[200px] sm:px-3" style={cssVars({ '--c': hex })}>
                      <span className="flex items-center gap-2">
                        <TaskIcon id={row.icon} size={15} className="hidden shrink-0 text-[var(--c)] sm:block" />
                        <span className="size-1.5 shrink-0 rounded-full bg-[var(--c)] sm:hidden" aria-hidden="true" />
                        <span className="min-w-0">
                          <span className="block truncate font-medium">{row.title}</span>
                          <span className="block text-[11.5px] text-texto-3 tabular-nums">{formatMinutes(row.startMin)}</span>
                        </span>
                      </span>
                    </th>
                    {row.cells.map((cell) => {
                      const state = cellState(cell.scheduled, cell.log, cell.date, today);
                      const interactive = state !== 'none' && canCheck(cell.date, today);
                      return (
                        <td key={cell.date} className={`px-0.5 py-1.5 text-center sm:px-1 ${cell.date === today ? 'bg-ouro/[0.04]' : ''}`}>
                          {interactive ? (
                            <button
                              type="button"
                              className="inline-grid rounded-[9px]"
                              aria-label={`${row.title}, ${WEEKDAY_SHORT[isoWeekday(cell.date)]}: ${STATE_LABEL[state]}`}
                              title="Toque para marcar. Segure (ou botão direito) para mais opções."
                              onClick={() => clickCell(row, cell.date, state)}
                              onContextMenu={(e) => {
                                e.preventDefault();
                                openMenu(row, cell.date, cell.log);
                              }}
                              onPointerDown={() => startPress(row, cell.date, cell.log)}
                              onPointerUp={endPress}
                              onPointerLeave={endPress}
                              onPointerCancel={endPress}
                            >
                              <Cell state={state} color={hex} />
                            </button>
                          ) : (
                            <span className="inline-grid" title={STATE_LABEL[state]} aria-label={STATE_LABEL[state]}>
                              <Cell state={state} color={hex} />
                            </span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="[&>*]:border-t [&>*]:border-linha">
                <th scope="row" className="sticky left-0 z-10 bg-pedra px-2 py-2 text-left text-[12px] font-semibold text-texto-3 sm:px-3">
                  Dia
                </th>
                {summary.perDay.map((r, i) => (
                  <td key={dates[i]} className="px-0.5 py-2 text-center text-[11.5px] text-texto-2 tabular-nums sm:px-1 sm:text-[12.5px]">
                    {r === null ? '—' : `${Math.round(r * 100)}%`}
                  </td>
                ))}
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      <p className="text-[12.5px] text-texto-3">
        Toque para marcar como feita. Segure (ou use o botão direito) para marcar parcial ou pulada com motivo. Dá para marcar hoje e
        ontem; os dias anteriores ficam fechados.
      </p>

      {menu && <StatusSheet target={menu} onClose={() => setMenu(null)} />}
    </div>
  );
}
