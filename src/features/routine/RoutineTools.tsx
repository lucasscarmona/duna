import { useState } from 'react';
import { Button } from '../../components/ui/Button';
import { DayPicker, FieldGroup, Segmented } from '../../components/ui/controls';
import { Sheet } from '../../components/ui/Sheet';
import { isCurrent } from '../../domain/routine';
import { ROUTINE_TEMPLATES } from '../../domain/templates';
import type { Weekday } from '../../domain/types';
import { WEEKDAY_LONG, WEEKDAY_SHORT, weekdayOrder } from '../../lib/dates';
import { applyTemplate, copyDay } from '../../store/actions';
import { useData } from '../../store/store';
import { toast } from '../../store/toasts';

export function CopyDaySheet({ defaultFrom, onClose }: { defaultFrom: Weekday; onClose: () => void }) {
  const weekStartsOn = useData((d) => d.settings.weekStartsOn);
  const blocks = useData((d) => d.blocks);
  const [from, setFrom] = useState<Weekday>(defaultFrom);
  const [to, setTo] = useState<Weekday[]>([]);
  const count = Object.values(blocks).filter((b) => isCurrent(b) && b.days.includes(from)).length;
  const targets = to.filter((d) => d !== from);

  const run = () => {
    const n = copyDay(from, targets);
    toast(`${n} ${n === 1 ? 'tarefa copiada' : 'tarefas copiadas'} para ${targets.map((d) => WEEKDAY_SHORT[d]).join(', ')}`);
    onClose();
  };

  return (
    <Sheet
      open
      onClose={onClose}
      title="Copiar um dia"
      footer={
        <>
          <div className="flex-1" />
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={run} disabled={!targets.length || !count}>
            Copiar
          </Button>
        </>
      }
    >
      <div className="grid gap-5">
        <FieldGroup label="Copiar as tarefas de">
          <Segmented
            label="Dia de origem"
            value={from}
            onChange={setFrom}
            options={weekdayOrder(weekStartsOn).map((d) => ({ value: d, label: WEEKDAY_SHORT[d] }))}
          />
        </FieldGroup>
        <FieldGroup label="Para os dias">
          <DayPicker value={targets} onChange={setTo} weekStartsOn={weekStartsOn} />
        </FieldGroup>
        <p className="text-[13.5px] text-texto-2">
          {count
            ? `As ${count} tarefas de ${WEEKDAY_LONG[from].toLowerCase()} passam a se repetir também nos dias escolhidos. Editar uma delas depois muda todos os dias.`
            : `Não há tarefas na ${WEEKDAY_LONG[from].toLowerCase()} para copiar.`}
        </p>
      </div>
    </Sheet>
  );
}

export function TemplatesSheet({ onClose }: { onClose: () => void }) {
  const [confirm, setConfirm] = useState<string | null>(null);
  const run = (id: string, mode: 'add' | 'replace') => {
    const n = applyTemplate(id, mode);
    toast(mode === 'replace' ? `Rotina substituída pelo modelo (${n} tarefas)` : `${n} tarefas do modelo adicionadas`);
    onClose();
  };
  return (
    <Sheet open onClose={onClose} title="Modelos de rotina">
      <div className="grid gap-3">
        {ROUTINE_TEMPLATES.filter((t) => t.blocks.length).map((t) => (
          <div key={t.id} className="card grid gap-3 p-4">
            <div className="grid gap-0.5">
              <h3 className="font-semibold">{t.name}</h3>
              <p className="text-[13.5px] text-texto-2">{t.description}</p>
              <p className="text-[12.5px] text-texto-3">{t.blocks.length} tarefas</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" onClick={() => run(t.id, 'add')}>
                Adicionar à minha rotina
              </Button>
              {confirm === t.id ? (
                <Button size="sm" variant="danger" onClick={() => run(t.id, 'replace')}>
                  Confirmar: trocar tudo
                </Button>
              ) : (
                <Button size="sm" variant="ghost" onClick={() => setConfirm(t.id)}>
                  Substituir minha rotina
                </Button>
              )}
            </div>
          </div>
        ))}
        <p className="text-[12.5px] text-texto-3">Substituir não apaga o histórico: as semanas passadas continuam como estavam.</p>
      </div>
    </Sheet>
  );
}
