import { Download, Share2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { Toggle } from '../../components/ui/controls';
import { Sheet } from '../../components/ui/Sheet';
import { buildIcs, icsCounts } from '../../domain/ics';
import { useAgendaItems, useBlocks, useToday } from '../../store/hooks';
import { toast } from '../../store/toasts';

const FILE = 'duna.ics';

function download(text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/calendar;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = FILE;
  document.body.append(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** Exporta agenda e rotina para outro calendário (.ics). */
export function ExportSheet({ onClose }: { onClose: () => void }) {
  const agenda = useAgendaItems();
  const blocks = useBlocks();
  const today = useToday();
  const [includeAgenda, setIncludeAgenda] = useState(true);
  const [includeRoutine, setIncludeRoutine] = useState(true);
  const [includeDone, setIncludeDone] = useState(false);
  const opts = { agenda, blocks, today, includeAgenda, includeRoutine, includeDone };
  const counts = useMemo(() => icsCounts({ agenda, blocks, today, includeAgenda: true, includeRoutine: true, includeDone }), [agenda, blocks, today, includeDone]);
  const total = (includeAgenda ? counts.agenda : 0) + (includeRoutine ? counts.routine : 0);

  const file = () => buildIcs({ ...opts, now: new Date() });
  const canShare = useMemo(() => {
    try {
      return typeof navigator.canShare === 'function' && navigator.canShare({ files: [new File([''], FILE, { type: 'text/calendar' })] });
    } catch {
      return false;
    }
  }, []);

  const save = () => {
    download(file());
    toast(`Arquivo ${FILE} gerado com ${total} ${total === 1 ? 'evento' : 'eventos'}`);
    onClose();
  };

  const share = async () => {
    try {
      await navigator.share({ files: [new File([file()], FILE, { type: 'text/calendar' })], title: 'Duna' });
      onClose();
    } catch (e) {
      if ((e as Error).name !== 'AbortError') toast('Não deu para compartilhar. Tente baixar o arquivo.', { tone: 'error' });
    }
  };

  return (
    <Sheet
      open
      size="sm"
      onClose={onClose}
      title="Exportar para o calendário"
      footer={
        <>
          {canShare && (
            <Button icon={<Share2 size={16} />} onClick={share} disabled={total === 0}>
              Enviar
            </Button>
          )}
          <div className="flex-1" />
          <Button variant="primary" icon={<Download size={17} />} onClick={save} disabled={total === 0}>
            Baixar .ics
          </Button>
        </>
      }
    >
      <div className="grid gap-4 pb-2">
        <p className="text-[14px] text-texto-2">
          Gera um arquivo para importar no Google Agenda, no Calendário do iPhone ou no Outlook. É uma cópia de agora: o que mudar depois no
          Duna não aparece lá, então exporte de novo quando quiser atualizar.
        </p>
        <div className="grid gap-3">
          <Toggle
            checked={includeAgenda}
            onChange={setIncludeAgenda}
            label="Agenda"
            hint={`${counts.agenda} ${counts.agenda === 1 ? 'item com data' : 'itens com data'}`}
          />
          <Toggle
            checked={includeDone}
            onChange={setIncludeDone}
            label="Incluir itens já concluídos"
            disabled={!includeAgenda}
          />
          <Toggle
            checked={includeRoutine}
            onChange={setIncludeRoutine}
            label="Rotina"
            hint={`${counts.routine} ${counts.routine === 1 ? 'tarefa que se repete' : 'tarefas que se repetem'} toda semana`}
          />
        </div>
        {total === 0 && <p className="text-[13px] text-poente">Nada para exportar com essas opções.</p>}
      </div>
    </Sheet>
  );
}
