import { Check, Plus, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { TaskIcon } from '../../components/icons';
import { Button, IconButton } from '../../components/ui/Button';
import { Field, FieldGroup, PriorityPicker } from '../../components/ui/controls';
import { Sheet } from '../../components/ui/Sheet';
import { AGENDA_TYPES } from '../../domain/constants';
import { agendaXp, BOSS_BONUS, SUBTASK_XP } from '../../domain/game';
import type { AgendaType, ISODate, Priority, Subtask } from '../../domain/types';
import { uid } from '../../lib/id';
import { deleteAgendaItem, restoreAgendaItem, saveAgendaItem, toggleSubtask } from '../../store/actions';
import { useData } from '../../store/store';
import { toast } from '../../store/toasts';

export function AgendaEditor({ itemId, defaultDate, onClose }: { itemId: string | null; defaultDate: ISODate; onClose: () => void }) {
  const live = useData((d) => (itemId ? d.agenda[itemId] : undefined));
  const [type, setType] = useState<AgendaType>(live?.type ?? 'prova');
  const [title, setTitle] = useState(live?.title ?? '');
  const [date, setDate] = useState<string>(live ? (live.date ?? '') : defaultDate);
  const [time, setTime] = useState(live?.time ?? '');
  const [priority, setPriority] = useState<Priority>(live?.priority ?? 2);
  const [notes, setNotes] = useState(live?.notes ?? '');
  const [subtasks, setSubtasks] = useState<Subtask[]>(live?.subtasks ?? []);
  const [newSub, setNewSub] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState('');

  const isBossType = type === 'prova' || type === 'projeto';
  const xp = agendaXp(type, priority);

  const addSub = () => {
    const t = newSub.trim();
    if (!t) return;
    setSubtasks((s) => [...s, { id: uid(), title: t, done: false }]);
    setNewSub('');
  };

  const save = () => {
    if (!title.trim()) return setError('Dê um nome para o item.');
    const id = saveAgendaItem(itemId, {
      type,
      title,
      date: date || null,
      time: date && time ? time : null,
      priority,
      notes,
      subtasks: newSub.trim() ? [...subtasks, { id: uid(), title: newSub.trim(), done: false }] : subtasks,
    });
    if (!itemId) toast(`"${title.trim()}" adicionado à agenda`);
    onClose();
    return id;
  };

  const remove = () => {
    if (!itemId) return;
    if (!confirmDelete) return setConfirmDelete(true);
    deleteAgendaItem(itemId);
    toast('Item excluído da agenda', { action: { label: 'Desfazer', run: () => restoreAgendaItem(itemId) } });
    onClose();
  };

  return (
    <Sheet
      open
      onClose={onClose}
      title={itemId ? 'Editar item' : 'Novo na agenda'}
      footer={
        <>
          {itemId && (
            <Button variant="danger" onClick={remove} icon={<Trash2 size={16} />}>
              {confirmDelete ? 'Confirmar' : 'Excluir'}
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
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <FieldGroup label="Tipo">
          <div role="radiogroup" aria-label="Tipo" className="grid grid-cols-3 gap-1.5 sm:grid-cols-5">
            {AGENDA_TYPES.map((t) => {
              const active = t.id === type;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setType(t.id)}
                  className={`grid justify-items-center gap-1 rounded-xl border px-1 py-2 text-[12.5px] font-medium transition-colors ${
                    active ? 'border-ouro/70 bg-ouro/12 text-ouro' : 'border-linha bg-pedra-2 text-texto-2 hover:text-texto'
                  }`}
                >
                  <TaskIcon id={t.icon} size={18} />
                  {t.name}
                </button>
              );
            })}
          </div>
        </FieldGroup>

        <Field label="Título" htmlFor="ag-titulo">
          <input
            id="ag-titulo"
            className="field"
            value={title}
            maxLength={80}
            data-autofocus={!itemId || undefined}
            placeholder={type === 'prova' ? 'Ex.: Prova de Cálculo I' : type === 'projeto' ? 'Ex.: TCC: capítulo 2' : 'Ex.: Dentista'}
            onChange={(e) => {
              setTitle(e.target.value);
              setError('');
            }}
          />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Data" htmlFor="ag-data">
            <input id="ag-data" type="date" className="field" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="Hora (opcional)" htmlFor="ag-hora">
            <input id="ag-hora" type="time" className="field" value={time} disabled={!date} onChange={(e) => setTime(e.target.value)} />
          </Field>
        </div>
        {!date && <p className="-mt-3 text-[12.5px] text-texto-3">Sem data, o item fica no grupo "Sem data", no fim da lista.</p>}

        <FieldGroup
          label="Prioridade"
          hint="A urgência é calculada juntando a prioridade com o tempo que falta: quanto mais perto do prazo, mais para cima."
        >
          <PriorityPicker value={priority} onChange={setPriority} />
        </FieldGroup>

        <FieldGroup
          label={isBossType ? 'Etapas (viram a barra de vida do chefão)' : 'Subtarefas'}
          hint={`Cada etapa concluída vale ${SUBTASK_XP} XP.`}
        >
          <ul className="grid gap-1.5">
            {subtasks.map((s) => {
              const saved = live?.subtasks.find((x) => x.id === s.id);
              const done = saved?.done ?? false;
              return (
                <li key={s.id} className="flex items-center gap-2">
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={done}
                    aria-label={`Concluir ${s.title}`}
                    disabled={!saved}
                    title={saved ? undefined : 'Salve o item para poder marcar'}
                    onClick={() => itemId && toggleSubtask(itemId, s.id)}
                    className={`grid size-7 shrink-0 place-items-center rounded-lg border-2 transition-colors disabled:opacity-40 ${
                      done ? 'border-oasis bg-oasis text-tinta' : 'border-linha-forte'
                    }`}
                  >
                    {done && <Check size={15} strokeWidth={3} />}
                  </button>
                  <input
                    className={`field min-h-9 flex-1 ${done ? 'text-texto-3 line-through' : ''}`}
                    value={s.title}
                    aria-label="Nome da etapa"
                    onChange={(e) => setSubtasks((list) => list.map((x) => (x.id === s.id ? { ...x, title: e.target.value } : x)))}
                  />
                  <IconButton label={`Remover ${s.title}`} size="sm" onClick={() => setSubtasks((list) => list.filter((x) => x.id !== s.id))}>
                    <X size={16} />
                  </IconButton>
                </li>
              );
            })}
          </ul>
          <div className="flex gap-2">
            <input
              className="field min-h-10 flex-1"
              value={newSub}
              placeholder={isBossType ? 'Ex.: Revisar derivadas' : 'Nova subtarefa'}
              aria-label="Nova etapa"
              onChange={(e) => setNewSub(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addSub();
                }
              }}
            />
            <Button size="sm" className="h-10" icon={<Plus size={16} />} onClick={addSub} disabled={!newSub.trim()}>
              Adicionar
            </Button>
          </div>
        </FieldGroup>

        <Field label="Observações" htmlFor="ag-notas">
          <textarea id="ag-notas" className="field" rows={3} value={notes} maxLength={1000} placeholder="Opcional" onChange={(e) => setNotes(e.target.value)} />
        </Field>

        <p className="rounded-xl border border-linha bg-pedra-2 p-3 text-[13px] text-texto-2">
          Vale <strong className="font-game text-crepusculo">{xp} XP</strong> ao concluir.
          {isBossType && (
            <>
              {' '}
              Vencendo todas as etapas até o prazo, o chefão cai e rende mais{' '}
              <strong className="font-game text-crepusculo">{BOSS_BONUS.xp} XP</strong> e <strong className="text-ouro">{BOSS_BONUS.amber} Âmbar</strong>.
            </>
          )}
        </p>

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
