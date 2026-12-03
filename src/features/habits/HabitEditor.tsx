import { Minus, Plus } from 'lucide-react';
import { useState } from 'react';
import { Button, IconButton } from '../../components/ui/Button';
import { ColorPicker, DayPicker, Field, FieldGroup, IconPicker } from '../../components/ui/controls';
import { Sheet } from '../../components/ui/Sheet';
import { CATEGORIES, colorHex } from '../../domain/constants';
import { HABIT_SUGGESTIONS, HABIT_TARGET_MAX, HABIT_TITLE_MAX, HABIT_XP, type HabitSuggestion } from '../../domain/habits';
import type { CategoryId, TaskColorId, Weekday } from '../../domain/types';
import { deleteHabit, restoreHabit, saveHabit } from '../../store/actions';
import { useData } from '../../store/store';
import { toast } from '../../store/toasts';

const ALL_DAYS: Weekday[] = [1, 2, 3, 4, 5, 6, 7];

/** Criar ou editar um hábito. `preset` preenche a partir de uma sugestão. */
export function HabitEditor({ habitId, preset, onClose }: { habitId: string | null; preset?: HabitSuggestion; onClose: () => void }) {
  const editing = useData((d) => (habitId ? d.habits[habitId] : undefined));
  const weekStartsOn = useData((d) => d.settings.weekStartsOn);
  const base = editing ?? preset;
  const [title, setTitle] = useState(base?.title ?? '');
  const [icon, setIcon] = useState(base?.icon ?? 'droplets');
  const [color, setColor] = useState<TaskColorId>(base?.color ?? 'miragem');
  const [category, setCategory] = useState<CategoryId>(base?.category ?? 'saude');
  const [target, setTarget] = useState(base?.target ?? 1);
  const [days, setDays] = useState<Weekday[]>(editing?.days ?? ALL_DAYS);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const save = () => {
    if (!title.trim()) return;
    saveHabit(habitId, { title, icon, color, category, target, days });
    onClose();
  };

  const remove = () => {
    if (!habitId) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    deleteHabit(habitId);
    toast(`"${editing?.title}" excluído. O que você já fez continua no extrato.`, {
      action: { label: 'Desfazer', run: () => restoreHabit(habitId) },
    });
    onClose();
  };

  return (
    <Sheet
      open
      onClose={onClose}
      title={editing ? 'Editar hábito' : 'Novo hábito'}
      footer={
        <>
          {editing && (
            <Button variant="danger" onClick={remove}>
              {confirmDelete ? 'Confirmar exclusão' : 'Excluir'}
            </Button>
          )}
          <div className="flex-1" />
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={save} disabled={!title.trim()}>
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
        {!editing && !preset && (
          <FieldGroup label="Sugestões">
            <div className="flex flex-wrap gap-1.5">
              {HABIT_SUGGESTIONS.map((s) => (
                <button
                  key={s.title}
                  type="button"
                  onClick={() => {
                    setTitle(s.title);
                    setIcon(s.icon);
                    setColor(s.color);
                    setCategory(s.category);
                    setTarget(s.target);
                  }}
                  className="rounded-full border border-linha px-3 py-1.5 text-[13px] text-texto-2 transition-colors hover:border-linha-forte hover:text-texto"
                >
                  {s.title}
                  {s.target > 1 && ` (${s.target}x)`}
                </button>
              ))}
            </div>
          </FieldGroup>
        )}

        <Field label="Nome do hábito" htmlFor="habito-titulo">
          <input
            id="habito-titulo"
            className="field"
            value={title}
            maxLength={HABIT_TITLE_MAX}
            placeholder="Ex.: Beber água"
            autoFocus={!editing}
            onChange={(e) => setTitle(e.target.value)}
          />
        </Field>

        <FieldGroup
          label="Vezes por dia"
          hint={
            <>
              Cumprir a meta do dia vale <strong className="font-game text-crepusculo">{HABIT_XP} XP</strong>.
            </>
          }
        >
          <div className="flex items-center gap-3">
            <IconButton label="Menos uma vez" onClick={() => setTarget((t) => Math.max(1, t - 1))} disabled={target <= 1}>
              <Minus size={18} />
            </IconButton>
            <output className="min-w-[3ch] text-center font-game text-[22px]" aria-live="polite">
              {target}
            </output>
            <IconButton label="Mais uma vez" onClick={() => setTarget((t) => Math.min(HABIT_TARGET_MAX, t + 1))} disabled={target >= HABIT_TARGET_MAX}>
              <Plus size={18} />
            </IconButton>
            <span className="text-[13px] text-texto-3">{target === 1 ? 'Só marcar que fez' : `Um toque a cada vez, até ${target}`}</span>
          </div>
        </FieldGroup>

        <FieldGroup label="Dias">
          <DayPicker value={days} onChange={setDays} weekStartsOn={weekStartsOn} />
        </FieldGroup>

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
      </form>
    </Sheet>
  );
}
