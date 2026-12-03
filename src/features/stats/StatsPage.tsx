import { ChevronLeft, ChevronRight, ShieldCheck } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { Page } from '../../components/layout/AppShell';
import { IconButton } from '../../components/ui/Button';
import { Segmented } from '../../components/ui/controls';
import { categoryName } from '../../domain/constants';
import {
  dailyPoints,
  minutesByCategory,
  monthLabel,
  periodDates,
  shiftPeriod,
  summarize,
  extrasIn,
  xpByWeek,
  type DayPoint,
  type PeriodSummary,
  type StatsPeriod,
} from '../../domain/stats';
import { formatDuration, formatRange, formatShortDate, formatWeekdayDate, isoWeekday, WEEKDAY_SHORT, weekdayOrder } from '../../lib/dates';
import { useBlocks, useLookup, useStreak, useToday } from '../../store/hooks';
import { useData } from '../../store/store';
import { CharacterTabs } from '../character/CharacterTabs';
import { ColumnChart, LineChart, type ColumnDatum, type LinePoint } from './charts';

const nf = new Intl.NumberFormat('pt-BR');
const pct = (r: number) => `${Math.round(r * 100)}%`;

/** Cores conferidas no fundo escuro (o validador de paleta passou). */
const XP_COLOR = 'var(--color-crepusculo)';
const HOURS_COLOR = 'var(--color-ouro)';
/** Rotina cumprida: um tom só, do escuro (pouco) ao claro (tudo). */
const RATIO_STEPS = [
  { min: 0, label: '0–34%', fill: '#2A6A60', ink: '#FFFFFF' },
  { min: 0.35, label: '35–69%', fill: '#2F8C7C', ink: '#FFFFFF' },
  { min: 0.7, label: '70–99%', fill: '#3BB9A1', ink: '#17130E' },
  { min: 1, label: '100%', fill: '#7FE0CC', ink: '#17130E' },
];

function ratioStep(r: number) {
  let step = RATIO_STEPS[0];
  for (const s of RATIO_STEPS) if (r >= s.min) step = s;
  return step;
}

function hours(min: number): string {
  return min ? formatDuration(Math.round(min)) : '0 h';
}

/* ------------------------------------------------------------------ */

function StatTile({ label, value, previous }: { label: string; value: string; previous: string | null }) {
  return (
    <div className="card grid content-start gap-1 p-3">
      <span className="text-[12.5px] text-texto-3">{label}</span>
      <span className="text-[22px] leading-tight font-semibold">{value}</span>
      {previous !== null && <span className="text-[12px] text-texto-3">{previous}</span>}
    </div>
  );
}

function Card({ title, subtitle, children, id }: { title: string; subtitle?: ReactNode; children: ReactNode; id: string }) {
  return (
    <section className="card grid gap-3 p-4" aria-labelledby={id}>
      <div>
        <h2 id={id} className="text-[15px] font-semibold">
          {title}
        </h2>
        {subtitle && <p className="text-[13px] text-texto-3">{subtitle}</p>}
      </div>
      {children}
    </section>
  );
}

function TooltipLines({ title, lines }: { title: string; lines: [string, string][] }) {
  return (
    <div className="grid gap-0.5">
      <span className="text-[11.5px] text-texto-3">{title}</span>
      {lines.map(([value, label], i) => (
        <span key={label} className={i === 0 ? 'text-[14px] font-semibold text-texto' : 'text-texto-2'}>
          {value} <span className="font-normal text-texto-3">{label}</span>
        </span>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */

function RoutineCalendar({
  points,
  kind,
  weekStartsOn,
  today,
  protectedDays,
}: {
  points: DayPoint[];
  kind: StatsPeriod;
  weekStartsOn: 0 | 1;
  today: string;
  protectedDays: Set<string>;
}) {
  const [active, setActive] = useState<DayPoint | null>(null);
  const order = weekdayOrder(weekStartsOn);
  const lead = kind === 'mes' && points.length ? order.indexOf(isoWeekday(points[0].date)) : 0;

  const describe = (p: DayPoint) => {
    const shield = protectedDays.has(p.date) ? ' · escudo usado' : '';
    if (p.future) return `${formatWeekdayDate(p.date)}: ainda não chegou`;
    if (p.ratio === null) return `${formatWeekdayDate(p.date)}: sem rotina`;
    return `${formatWeekdayDate(p.date)}: ${pct(p.ratio)} da rotina${p.date === today ? ' até agora' : ''}${shield}`;
  };

  return (
    <div className="grid gap-3">
      <div className="grid grid-cols-7 gap-1.5" role="list" aria-label="Rotina cumprida por dia">
        {order.map((wd) => (
          <span key={wd} className="text-center text-[11px] text-texto-3" aria-hidden="true">
            {WEEKDAY_SHORT[wd]}
          </span>
        ))}
        {Array.from({ length: lead }, (_, i) => (
          <span key={`v${i}`} aria-hidden="true" />
        ))}
        {points.map((p) => {
          const step = p.ratio !== null && !p.future ? ratioStep(p.ratio) : null;
          const day = Number(p.date.slice(8));
          return (
            <button
              key={p.date}
              type="button"
              role="listitem"
              aria-label={describe(p)}
              onPointerEnter={() => setActive(p)}
              onFocus={() => setActive(p)}
              onClick={() => setActive(p)}
              className={`relative grid aspect-square max-h-14 place-items-center rounded-lg text-[12px] font-semibold tabular-nums outline-offset-2 transition-transform hover:scale-105 ${
                step ? '' : p.future ? 'bg-pedra-2/50 text-texto-3/60' : 'border border-linha text-texto-3'
              } ${p.date === today ? 'ring-2 ring-texto/70 ring-offset-2 ring-offset-pedra' : ''}`}
              style={step ? { background: step.fill, color: step.ink } : undefined}
            >
              {day}
              {protectedDays.has(p.date) && (
                <ShieldCheck size={12} className="absolute top-0.5 right-0.5" aria-hidden="true" style={{ color: step?.ink ?? 'var(--color-oasis)' }} />
              )}
            </button>
          );
        })}
      </div>
      <p className="min-h-5 text-[13px] text-texto-2" aria-live="polite">
        {active ? describe(active) : 'Toque num dia para ver quanto da rotina foi feito.'}
      </p>
      <ul className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[12px] text-texto-3" aria-label="Legenda">
        {RATIO_STEPS.map((s) => (
          <li key={s.label} className="flex items-center gap-1.5">
            <span className="size-3 rounded-[3px]" style={{ background: s.fill }} aria-hidden="true" />
            {s.label}
          </li>
        ))}
        <li className="flex items-center gap-1.5">
          <span className="size-3 rounded-[3px] border border-linha" aria-hidden="true" />
          sem rotina
        </li>
        <li className="flex items-center gap-1.5">
          <ShieldCheck size={13} className="text-oasis" aria-hidden="true" />
          escudo
        </li>
      </ul>
      <p className="text-[12.5px] text-texto-3">Dias com 70% ou mais contam para a sequência.</p>
    </div>
  );
}

function CategoryBars({ rows }: { rows: { category: string; minutes: number }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.minutes));
  return (
    <ul className="grid gap-2.5">
      {rows.map((r) => (
        <li key={r.category} className="grid grid-cols-[84px_1fr_auto] items-center gap-3 text-[13.5px]">
          <span className="truncate">{r.category}</span>
          <span className="h-2.5 rounded-r-[4px] bg-pedra-2" aria-hidden="true">
            <span className="block h-full rounded-r-[4px]" style={{ width: `${(r.minutes / max) * 100}%`, background: HOURS_COLOR }} />
          </span>
          <span className="min-w-12 text-right text-[12.5px] text-texto-2 tabular-nums">{hours(r.minutes)}</span>
        </li>
      ))}
    </ul>
  );
}

function DayTable({ points }: { points: DayPoint[] }) {
  const rows = points.filter((p) => !p.future);
  return (
    <details className="card p-4">
      <summary className="cursor-pointer text-[14px] font-medium text-texto-2 hover:text-texto">Ver os números de cada dia em tabela</summary>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[420px] text-left text-[13px] tabular-nums">
          <thead className="text-texto-3">
            <tr>
              <th scope="col" className="py-1.5 font-medium">Dia</th>
              <th scope="col" className="py-1.5 text-right font-medium">XP</th>
              <th scope="col" className="py-1.5 text-right font-medium">Tarefas feitas</th>
              <th scope="col" className="py-1.5 text-right font-medium">Rotina</th>
              <th scope="col" className="py-1.5 text-right font-medium">Tempo</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.date} className="border-t border-linha">
                <td className="py-1.5">{formatWeekdayDate(p.date)}</td>
                <td className="py-1.5 text-right">{nf.format(p.xp)}</td>
                <td className="py-1.5 text-right">{p.tasksDone}</td>
                <td className="py-1.5 text-right">{p.ratio === null ? '—' : pct(p.ratio)}</td>
                <td className="py-1.5 text-right">{hours(p.minutes)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

/* ------------------------------------------------------------------ */

export function StatsPage() {
  const name = useData((d) => d.character.name);
  const weekStartsOn = useData((d) => d.settings.weekStartsOn);
  const logs = useData((d) => d.logs);
  const ledger = useData((d) => d.ledger);
  const focus = useData((d) => d.focus);
  const habits = useData((d) => d.habits);
  const habitLogs = useData((d) => d.habitLogs);
  const blocks = useBlocks();
  const lookup = useLookup();
  const today = useToday();
  const streak = useStreak();
  const [kind, setKind] = useState<StatsPeriod>('semana');
  const [anchor, setAnchor] = useState(today);

  const dates = useMemo(() => periodDates(kind, anchor, weekStartsOn), [kind, anchor, weekStartsOn]);
  const from = dates[0];
  const to = dates[dates.length - 1];
  const prevDates = useMemo(() => periodDates(kind, shiftPeriod(kind, anchor, -1, weekStartsOn), weekStartsOn), [kind, anchor, weekStartsOn]);
  const points = useMemo(() => dailyPoints(dates, blocks, lookup, logs, ledger, today), [dates, blocks, lookup, logs, ledger, today]);
  const prev = useMemo(
    () => summarize(dailyPoints(prevDates, blocks, lookup, logs, ledger, today)),
    [prevDates, blocks, lookup, logs, ledger, today],
  );
  const sum = useMemo(() => summarize(points), [points]);
  const categories = useMemo(() => minutesByCategory(logs, from, to), [logs, from, to]);
  const extras = useMemo(() => extrasIn({ focus, habits, habitLogs, ledger }, from, to), [focus, habits, habitLogs, ledger, from, to]);
  const prevExtras = useMemo(
    () => extrasIn({ focus, habits, habitLogs, ledger }, prevDates[0], prevDates[prevDates.length - 1]),
    [focus, habits, habitLogs, ledger, prevDates],
  );
  const weeks = useMemo(() => xpByWeek(ledger, to < today ? to : today, weekStartsOn, 12), [ledger, to, today, weekStartsOn]);
  const protectedDays = useMemo(() => new Set(streak.protectedDays), [streak.protectedDays]);

  const isCurrent = from <= today && today <= to;
  const label = kind === 'semana' ? formatRange(from, to) : monthLabel(from);
  const prevName = kind === 'semana' ? 'Semana anterior' : 'Mês anterior';
  const hasAnything = Object.keys(logs).length > 0 || Object.keys(ledger).length > 0;

  const prevText = (fmt: (s: PeriodSummary) => string) => `${prevName}: ${fmt(prev)}`;

  const columns: ColumnDatum[] = points.map((p) => {
    const day = Number(p.date.slice(8));
    const showLabel = kind === 'semana' || day === 1 || day % 5 === 0;
    return {
      key: p.date,
      value: p.xp,
      empty: p.future,
      highlight: p.date === today,
      label: showLabel ? (kind === 'semana' ? WEEKDAY_SHORT[isoWeekday(p.date)] : String(day)) : '',
      title: `${formatWeekdayDate(p.date)}: ${nf.format(p.xp)} XP`,
      tooltip: (
        <TooltipLines
          title={formatWeekdayDate(p.date)}
          lines={[
            [nf.format(p.xp), 'XP'],
            [String(p.tasksDone), p.tasksDone === 1 ? 'tarefa feita' : 'tarefas feitas'],
            ...(p.ratio !== null ? ([[pct(p.ratio), 'da rotina']] as [string, string][]) : []),
          ]}
        />
      ),
    };
  });

  const line: LinePoint[] = weeks.map((w, i) => ({
    key: w.start,
    value: w.total,
    label: i === 0 || i === weeks.length - 1 || i === Math.floor(weeks.length / 2) ? formatShortDate(w.start) : '',
    title: `Semana de ${formatShortDate(w.start)}: ${nf.format(w.total)} XP no total`,
    tooltip: (
      <TooltipLines
        title={`Semana de ${formatShortDate(w.start)}`}
        lines={[
          [nf.format(w.total), 'XP no total'],
          [`+${nf.format(w.xp)}`, 'na semana'],
        ]}
      />
    ),
  }));
  const lastWeek = weeks[weeks.length - 1];

  return (
    <Page title="Estatísticas" subtitle={name}>
      <CharacterTabs />

      {/* Filtro: vale para tudo abaixo. */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Segmented
          label="Período"
          value={kind}
          onChange={(v) => {
            setKind(v);
            setAnchor(today);
          }}
          options={[
            { value: 'semana', label: 'Semana' },
            { value: 'mes', label: 'Mês' },
          ]}
          className="w-[200px] flex-none"
        />
        <div className="flex items-center gap-1">
          <IconButton label={kind === 'semana' ? 'Semana anterior' : 'Mês anterior'} onClick={() => setAnchor(shiftPeriod(kind, anchor, -1, weekStartsOn))}>
            <ChevronLeft size={18} />
          </IconButton>
          <span className="min-w-[124px] text-center text-[14px] font-medium" aria-live="polite">
            {label}
          </span>
          <IconButton
            label={kind === 'semana' ? 'Próxima semana' : 'Próximo mês'}
            onClick={() => setAnchor(shiftPeriod(kind, anchor, 1, weekStartsOn))}
            disabled={to >= today}
          >
            <ChevronRight size={18} />
          </IconButton>
        </div>
        {!isCurrent && (
          <button type="button" className="text-[13px] font-medium text-ouro hover:text-ouro-claro" onClick={() => setAnchor(today)}>
            Voltar para hoje
          </button>
        )}
      </div>

      {!hasAnything ? (
        <div className="card p-6 text-center text-texto-2">
          Ainda não há números. Conclua tarefas da rotina e volte aqui para ver sua semana em gráficos.
        </div>
      ) : (
        <div className="grid gap-4">
          <section className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Resumo do período">
            <StatTile label="XP ganho" value={nf.format(sum.xp)} previous={prevText((s) => nf.format(s.xp))} />
            <StatTile label="Tarefas feitas" value={nf.format(sum.tasksDone)} previous={prevText((s) => nf.format(s.tasksDone))} />
            <StatTile
              label="Rotina cumprida"
              value={sum.avgRatio === null ? '—' : pct(sum.avgRatio)}
              previous={prevText((s) => (s.avgRatio === null ? '—' : pct(s.avgRatio)))}
            />
            <StatTile label="Tempo dedicado" value={hours(sum.minutes)} previous={prevText((s) => hours(s.minutes))} />
          </section>
          <section className="grid grid-cols-3 gap-3" aria-label="Foco, hábitos e missões">
            <StatTile label="Modo foco" value={hours(extras.focusMinutes)} previous={`${prevName}: ${hours(prevExtras.focusMinutes)}`} />
            <StatTile label="Hábitos cumpridos" value={nf.format(extras.habitsDone)} previous={`${prevName}: ${nf.format(prevExtras.habitsDone)}`} />
            <StatTile label="Missões cumpridas" value={nf.format(extras.missionsDone)} previous={`${prevName}: ${nf.format(prevExtras.missionsDone)}`} />
          </section>

          <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
            <Card id="xp-dia" title="XP por dia" subtitle={`Rotina, bônus e agenda · ${sum.perfectDays} ${sum.perfectDays === 1 ? 'dia perfeito' : 'dias perfeitos'}`}>
              <ColumnChart data={columns} color={XP_COLOR} unit="XP" />
            </Card>
            <Card id="rotina-dia" title="Quanto da rotina foi feito" subtitle="Feita vale inteira, parcial vale metade.">
              <RoutineCalendar points={points} kind={kind} weekStartsOn={weekStartsOn} today={today} protectedDays={protectedDays} />
            </Card>
            <Card id="horas-categoria" title="Tempo por categoria" subtitle="Tarefas da rotina feitas no período (parcial vale metade).">
              {categories.length ? (
                <CategoryBars rows={categories.map((c) => ({ category: categoryName(c.category), minutes: c.minutes }))} />
              ) : (
                <p className="text-[13.5px] text-texto-3">Nenhuma tarefa feita neste período.</p>
              )}
            </Card>
            <Card id="evolucao" title="Evolução do XP" subtitle="XP total ao fim de cada semana, nas últimas 12 semanas.">
              <LineChart
                data={line}
                color={XP_COLOR}
                endLabel={`Total de ${nf.format(lastWeek?.total ?? 0)} XP na semana de ${formatShortDate(lastWeek?.start ?? today)}.`}
                endText={`${nf.format(lastWeek?.total ?? 0)} XP`}
              />
            </Card>
          </div>

          <DayTable points={points} />
        </div>
      )}
    </Page>
  );
}
