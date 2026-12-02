import { ArchiveRestore, ChevronLeft, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Page } from '../../components/layout/AppShell';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/feedback';
import { TRASH_DAYS } from '../../domain/notes';
import { deleteNoteForever, restoreNote } from '../../store/actions';
import { useNotes, useNow } from '../../store/hooks';
import { toast } from '../../store/toasts';

export function TrashPage() {
  const notes = useNotes();
  const now = useNow();
  const trashed = useMemo(
    () => notes.filter((n) => n.trashedAt).sort((a, b) => (b.trashedAt ?? '').localeCompare(a.trashedAt ?? '')),
    [notes],
  );
  const [confirm, setConfirm] = useState<string | null>(null);

  return (
    <Page
      title="Lixeira"
      subtitle={
        <Link to="/notas" className="inline-flex items-center gap-1 hover:text-texto">
          <ChevronLeft size={15} /> Notas
        </Link>
      }
    >
      {trashed.length === 0 ? (
        <EmptyState icon={<Trash2 size={22} />} title="Lixeira vazia">
          Notas excluídas ficam aqui por {TRASH_DAYS} dias antes de sumirem de vez.
        </EmptyState>
      ) : (
        <div className="grid gap-3">
          <p className="text-[13.5px] text-texto-3">Notas na lixeira são apagadas de vez depois de {TRASH_DAYS} dias.</p>
          <ul className="grid gap-2">
            {trashed.map((n) => {
              const days = Math.max(0, TRASH_DAYS - Math.floor((now.getTime() - Date.parse(n.trashedAt!)) / 86_400_000));
              return (
                <li key={n.id} className="card flex flex-wrap items-center gap-3 p-3">
                  <span className="text-[20px]" aria-hidden="true">
                    {n.emoji}
                  </span>
                  <span className="grid min-w-0 flex-1">
                    <span className="truncate font-medium">{n.title || 'Sem título'}</span>
                    <span className="text-[12.5px] text-texto-3">
                      Some em {days} {days === 1 ? 'dia' : 'dias'}
                    </span>
                  </span>
                  <Button
                    size="sm"
                    icon={<ArchiveRestore size={15} />}
                    onClick={() => {
                      restoreNote(n.id);
                      toast('Nota restaurada');
                    }}
                  >
                    Restaurar
                  </Button>
                  {confirm === n.id ? (
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() => {
                        deleteNoteForever(n.id);
                        setConfirm(null);
                      }}
                    >
                      Apagar de vez
                    </Button>
                  ) : (
                    <Button size="sm" variant="ghost" onClick={() => setConfirm(n.id)}>
                      Excluir
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </Page>
  );
}
