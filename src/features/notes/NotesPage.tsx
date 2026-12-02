import { NotebookPen, Plus, Search, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Page } from '../../components/layout/AppShell';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/feedback';
import { collectTags, compareNotes, matchesNote } from '../../domain/notes';
import { createNote } from '../../store/actions';
import { useNotes } from '../../store/hooks';
import { NoteCard } from './NoteCard';

export function NotesPage() {
  const navigate = useNavigate();
  const all = useNotes();
  const [query, setQuery] = useState('');
  const [tag, setTag] = useState<string | null>(null);

  const active = useMemo(() => all.filter((n) => !n.trashedAt), [all]);
  const trashCount = all.length - active.length;
  const tags = useMemo(() => collectTags(active), [active]);
  const visible = useMemo(() => active.filter((n) => matchesNote(n, query, tag)).sort(compareNotes), [active, query, tag]);
  const pinned = visible.filter((n) => n.pinned);
  const others = visible.filter((n) => !n.pinned);

  const newNote = () => navigate(`/notas/${createNote({ tags: tag ? [tag] : [] })}`);

  return (
    <Page
      title="Notas"
      actions={
        <>
          <Link
            to="/notas/lixeira"
            className="inline-flex h-11 items-center gap-2 rounded-xl px-3 text-[14px] text-texto-2 hover:bg-pedra-2 hover:text-texto"
          >
            <Trash2 size={16} aria-hidden="true" /> Lixeira{trashCount ? ` (${trashCount})` : ''}
          </Link>
          <Button variant="primary" icon={<Plus size={18} />} onClick={newNote}>
            Nova nota
          </Button>
        </>
      }
    >
      {active.length === 0 ? (
        <EmptyState
          icon={<NotebookPen size={22} />}
          title="Nenhuma nota ainda"
          action={
            <Button variant="primary" icon={<Plus size={18} />} onClick={newNote}>
              Criar a primeira nota
            </Button>
          }
        >
          Anote o que não pode esquecer: ideias, listas, o resumo da aula, um endereço importante. Use cores, emojis e etiquetas para achar
          rápido.
        </EmptyState>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          <div className="grid gap-3">
            <label className="relative block">
              <span className="sr-only">Buscar notas</span>
              <Search size={17} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-texto-3" aria-hidden="true" />
              <input
                className="field pl-10"
                type="search"
                value={query}
                placeholder="Buscar por título, texto ou etiqueta"
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            {tags.length > 0 && (
              <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0" role="radiogroup" aria-label="Filtrar por etiqueta">
                {[null, ...tags].map((t) => (
                  <button
                    key={t ?? '__todas'}
                    type="button"
                    role="radio"
                    aria-checked={tag === t}
                    onClick={() => setTag(t)}
                    className={`shrink-0 rounded-full border px-3 py-1.5 text-[13px] transition-colors ${
                      tag === t ? 'border-ouro/70 bg-ouro/12 text-ouro' : 'border-linha text-texto-2 hover:text-texto'
                    }`}
                  >
                    {t ? `#${t}` : 'Todas'}
                  </button>
                ))}
              </div>
            )}
          </div>

          {visible.length === 0 && <p className="card p-5 text-texto-2">Nenhuma nota encontrada para essa busca.</p>}

          {pinned.length > 0 && (
            <section aria-labelledby="fixadas" className="grid gap-2">
              <h2 id="fixadas" className="eyebrow px-1">
                Fixadas
              </h2>
              <div className="columns-1 gap-3 sm:columns-2 lg:columns-3 [&>*]:mb-3 [&>*]:break-inside-avoid">
                {pinned.map((n) => (
                  <NoteCard key={n.id} note={n} />
                ))}
              </div>
            </section>
          )}
          {others.length > 0 && (
            <section aria-labelledby="outras" className="grid gap-2">
              {pinned.length > 0 && (
                <h2 id="outras" className="eyebrow px-1">
                  Outras
                </h2>
              )}
              <div className="columns-1 gap-3 sm:columns-2 lg:columns-3 [&>*]:mb-3 [&>*]:break-inside-avoid">
                {others.map((n) => (
                  <NoteCard key={n.id} note={n} />
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </Page>
  );
}
