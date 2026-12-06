import { TriangleAlert } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { ColorPicker, DayPicker, Field, FieldGroup, IconPicker, Segmented } from '../../components/ui/controls';
import { Sheet } from '../../components/ui/Sheet';
import { CATEGORIES, colorHex, DIFFICULTIES } from '../../domain/constants';
import { amberForXp, taskXp } from '../../domain/game';
import { endMin, findOverlaps } from '../../domain/routine';
import type { CategoryId, Difficulty, TaskColorId, Weekday } from '../../domain/types';
import { formatDuration, formatMinutes, parseHHMM, WEEKDAY_LONG, WEEKDAY_SHORT } from '../../lib/dates';
import { createBlock, deleteBlock, restoreBlock, splitOccurrence, updateBlock } from '../../store/actions';
import { useCurrentBlocks } from '../../store/hooks';
import { useData } from '../../store/store';
import { toast } from '../../store/toasts';

export type EditorState =
  | { mode: 'create'; wd: Weekday; startMin: number; durationMin: number }
  | { mode: 'edit'; blockId: string; wd: Weekday };

const dias = (wd: Weekday) => `${WEEKDAY_LONG[wd].toLowerCase()}s`;
const masc = (wd: Weekday) => wd === 6 || wd === 7;
/** "as segundas" / "os sábados" */
const osDias = (wd: Weekday) => `${masc(wd) ? 'os' : 'as'} ${dias(wd)}`;
/** "às segundas" / "aos sábados" */
const aosDias = (wd: Weekday) => `${masc(wd) ? 'aos' : 'às'} ${dias(wd)}`;
/** "das segundas" / "dos sábados" */
const dosDias = (wd: Weekday) => `${masc(wd) ? 'dos' : 'das'} ${dias(wd)}`;

export function BlockEditor({ state, onClose }: { state: EditorState; onClose: () => void }) {
  const editing = useData((d) => (state.mode === 'edit' ? d.blocks[state.blockId] : undefined));
  const weekStartsOn = useData((d) => d.settings.weekStartsOn);
  const current = useCurrentBlocks();

  const initStart = editing?.startMin ?? (state.mode === 'create' ? state.startMin : 480);
  const initEnd = editing ? endMin(editing) : state.mode === 'create' ? state.startMin + state.durationMin : initStart + 60;

  const [title, setTitle] = useState(editing?.title ?? '');
  const [start, setStart] = useState(formatMinutes(initStart));
  const [end, setEnd] = useState(formatMinutes(initEnd));
  const [days, setDays] = useState<Weekday[]>(editing?.days ?? [state.wd]);
  const [color, setColor] = useState<TaskColorId>(editing?.color ?? 'ceu');
  const [icon, setIcon] = useState(editing?.icon ?? 'book-open');
  const [category, setCategory] = useState<CategoryId>(editing?.category ?? 'estudo');
  const [difficulty, setDifficulty] = useState<Difficulty>(editing?.difficulty ?? 'normal');
  const [notes, setNotes] = useState(editing?.notes ?? '');
  const [onlyThisDay, setOnlyThisDay] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState('');
  const [lateNight, setLateNight] = useState(initStart >= 1440);

  // Horário de relógio digitado; com "depois da meia-noite", soma 24 h e a tarefa conta no dia escolhido.
  const clock = parseHHMM(start);
  const e = parseHHMM(end);
  const canBeLate = clock !== null && clock < 6 * 60;
  const late = lateNight && canBeLate;
  const s = clock === null ? null : clock + (late ? 1440 : 0);
  const duration = clock !== null && e !== null ? (e > clock ? e - clock : e + 1440 - clock) : null;
  const crossesMidnight = clock !== null && e !== null && e <= clock;
  const xp = duration ? taskXp(duration, difficulty) : 0;
  const multiDay = Boolean(editing && editing.days.length > 1);
  const overlaps = useMemo(() => {
    if (s === null || !duration) return [];
    const effectiveDays = onlyThisDay ? [state.wd] : days;
    return findOverlaps(current, { seriesId: editing?.seriesId, days: effectiveDays, startMin: s, durationMin: duration });
  }, [current, editing?.seriesId, onlyThisDay, state.wd, days, s, duration]);

  if (state.mode === 'edit' && !editing) return null;

  const save = () => {
    if (!title.trim()) return setError('Dê um nome para a tarefa.');
    if (s === null || !duration) return setError('Confira os horários de início e fim.');
    if (!days.length) return setError('Escolha pelo menos um dia da semana.');
    const input = { title, icon, color, category, difficulty, days, startMin: s, durationMin: duration, notes };
    if (!editing) {
      createBlock(input);
      toast(`"${title.trim()}" entrou na rotina`);
    } else if (onlyThisDay && multiDay) {
      splitOccurrence(editing.id, state.wd, { ...input, days: [state.wd] });
      toast(`Alteração aplicada só ${aosDias(state.wd)}`);
    } else {
      updateBlock(editing.id, input);
    }
    onClose();
  };

  const remove = () => {
    if (!editing) return;
    if (!confirmDelete) return setConfirmDelete(true);
    if (onlyThisDay && multiDay) {
      updateBlock(editing.id, { days: editing.days.filter((d) => d !== state.wd) });
      toast(`"${editing.title}" saiu ${dosDias(state.wd)}`);
    } else {
      const prev = deleteBlock(editing.id);
      if (prev) toast(`"${prev.title}" foi excluída da rotina`, { action: { label: 'Desfazer', run: () => restoreBlock(prev) } });
    }
    onClose();
  };

  return (
    <Sheet
      open
      onClose={onClose}
      title={editing ? 'Editar tarefa' : 'Nova tarefa'}
      footer={
        <>
          {editing && (
            <Button variant="danger" onClick={remove}>
              {confirmDelete ? 'Confirmar exclusão' : onlyThisDay && multiDay ? `Tirar ${dosDias(state.wd)}` : 'Excluir'}
            </Button>
          )}
          <div className="flex-1" />
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={save}>
            Salvar
          </Button>
        </>
      }
    >
      <form
        className="grid grid-cols-1 gap-5"
        onSubmit={(ev) => {
          ev.preventDefault();
          save();
        }}
      >
        <Field label="Nome da tarefa" htmlFor="bloco-titulo">
          <input
            id="bloco-titulo"
            className="field"
            value={title}
            maxLength={60}
            data-autofocus={!editing || undefined}
            placeholder="Ex.: Estudar Cálculo"
            onChange={(ev) => {
              setTitle(ev.target.value);
              setError('');
            }}
          />
        </Field>

        <div className="grid gap-1.5">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Início" htmlFor="bloco-inicio">
              <input id="bloco-inicio" type="time" step={300} className="field" value={start} onChange={(ev) => setStart(ev.target.value)} />
            </Field>
            <Field label="Fim" htmlFor="bloco-fim">
              <input id="bloco-fim" type="time" step={300} className="field" value={end} onChange={(ev) => setEnd(ev.target.value)} />
            </Field>
          </div>
          <p className="text-[12.5px] text-texto-3">
            {duration ? `Duração: ${formatDuration(duration)}` : 'Horário inválido'}
            {crossesMidnight && ' · termina no dia seguinte'}
          </p>
        </div>

        {canBeLate && (
          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-linha bg-pedra-2 p-3 text-[14px]">
            <input
              type="checkbox"
              className="mt-0.5 size-4 accent-[var(--color-ouro)]"
              checked={lateNight}
              onChange={(ev) => setLateNight(ev.target.checked)}
            />
            <span>
              Depois da meia-noite: conta no dia anterior
              <span className="block text-[12.5px] text-texto-3">
                Ex.: leitura às 00:00 depois de um dia de segunda. Marque esta opção e escolha segunda nos dias: a tarefa fica no fim da
                coluna de segunda e o XP conta para segunda. Para ela aparecer no fim da grade, ajuste em Configurações até que horas a
                grade vai.
              </span>
            </span>
          </label>
        )}

        <FieldGroup label="Dias da semana">
          <DayPicker value={days} onChange={setDays} weekStartsOn={weekStartsOn} />
        </FieldGroup>

        {multiDay && (
          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-linha bg-pedra-2 p-3 text-[14px]">
            <input
              type="checkbox"
              className="mt-0.5 size-4 accent-[var(--color-ouro)]"
              checked={onlyThisDay}
              onChange={(ev) => setOnlyThisDay(ev.target.checked)}
            />
            <span>
              Mudar só {osDias(state.wd)}
              <span className="block text-[12.5px] text-texto-3">
                Os outros dias ({editing!.days.filter((d) => d !== state.wd).map((d) => WEEKDAY_SHORT[d]).join(', ')}) continuam como estão.
              </span>
            </span>
          </label>
        )}

        <FieldGroup label="Cor">
          <ColorPicker value={color} onChange={setColor} />
        </FieldGroup>

        <FieldGroup label="Ícone">
          <IconPicker value={icon} onChange={setIcon} color={colorHex(color)} />
        </FieldGroup>

        <FieldGroup label="Categoria" hint="Alimenta um atributo do seu personagem.">
          <div className="flex flex-wrap gap-1.5">
            {CATEGORIES.map((c) => (
              <button
                key={c.id}
                type="button"
                aria-pressed={c.id === category}
                onClick={() => setCategory(c.id)}
                className={`rounded-full border px-3 py-1.5 text-[13px] transition-colors ${
                  c.id === category ? 'border-ouro/70 bg-ouro/12 text-ouro' : 'border-linha text-texto-2 hover:text-texto'
                }`}
              >
                {c.name}
              </button>
            ))}
          </div>
        </FieldGroup>

        <FieldGroup
          label="Dificuldade"
          hint={
            <>
              Vale <strong className="font-game text-crepusculo">{xp} XP</strong> e{' '}
              <strong className="text-ouro">{amberForXp(xp)} Âmbar</strong> quando concluída.
              {duration && duration > 120 && ' Acima de 2 h a duração não rende mais XP.'}
            </>
          }
        >
          <Segmented
            label="Dificuldade"
            value={difficulty}
            onChange={setDifficulty}
            options={DIFFICULTIES.map((d) => ({ value: d.id, label: d.name, title: d.hint }))}
          />
        </FieldGroup>

        <Field label="Observações" htmlFor="bloco-notas">
          <textarea
            id="bloco-notas"
            className="field"
            rows={2}
            value={notes}
            maxLength={400}
            placeholder="Opcional"
            onChange={(ev) => setNotes(ev.target.value)}
          />
        </Field>

        {overlaps.length > 0 && (
          <p className="flex items-start gap-2 rounded-xl border border-poente/40 bg-poente/10 p-3 text-[13px] text-texto-2">
            <TriangleAlert size={16} className="mt-0.5 shrink-0 text-poente" aria-hidden="true" />
            <span>
              Coincide com{' '}
              {[...new Set(overlaps.map((o) => o.block.title))].slice(0, 3).join(', ')} (
              {[...new Set(overlaps.map((o) => WEEKDAY_SHORT[o.day]))].join(', ')}). Dá para salvar assim: as tarefas ficam lado a lado.
            </span>
          </p>
        )}

        {error && (
          <p role="alert" className="text-[13.5px] font-medium text-brasa">
            {error}
          </p>
        )}
        <button type="submit" hidden />
      </form>
    </Sheet>
  );
}
