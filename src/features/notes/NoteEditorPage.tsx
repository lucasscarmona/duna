import { TaskItem, TaskList } from '@tiptap/extension-list';
import { Placeholder } from '@tiptap/extensions';
import { EditorContent, useEditor, useEditorState, type Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { Bold, ChevronLeft, Heading2, Italic, List, ListTodo, Palette, Pin, Trash2, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Page } from '../../components/layout/AppShell';
import { Button, IconButton } from '../../components/ui/Button';
import { ColorPicker, FieldGroup } from '../../components/ui/controls';
import { Sheet } from '../../components/ui/Sheet';
import { colorHex, NOTE_EMOJIS } from '../../domain/constants';
import { normalizeTag } from '../../domain/notes';
import type { NoteDoc } from '../../domain/types';
import { cssVars } from '../../lib/style';
import { discardIfEmpty, restoreNote, trashNote, updateNote } from '../../store/actions';
import { useData } from '../../store/store';
import { toast } from '../../store/toasts';

type Pending = { content?: NoteDoc; text?: string; title?: string };

function Toolbar({ editor }: { editor: Editor | null }) {
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e?.isActive('bold') ?? false,
      italic: e?.isActive('italic') ?? false,
      h2: e?.isActive('heading', { level: 2 }) ?? false,
      bullet: e?.isActive('bulletList') ?? false,
      task: e?.isActive('taskList') ?? false,
    }),
  });
  if (!editor || !s) return null;
  const items = [
    { label: 'Negrito', Icon: Bold, active: s.bold, run: () => editor.chain().focus().toggleBold().run() },
    { label: 'Itálico', Icon: Italic, active: s.italic, run: () => editor.chain().focus().toggleItalic().run() },
    { label: 'Título', Icon: Heading2, active: s.h2, run: () => editor.chain().focus().toggleHeading({ level: 2 }).run() },
    { label: 'Lista', Icon: List, active: s.bullet, run: () => editor.chain().focus().toggleBulletList().run() },
    { label: 'Checklist', Icon: ListTodo, active: s.task, run: () => editor.chain().focus().toggleTaskList().run() },
  ];
  return (
    <div className="flex flex-wrap gap-1" role="toolbar" aria-label="Formatação">
      {items.map(({ label, Icon, active, run }) => (
        <IconButton key={label} label={label} size="sm" tone={active ? 'active' : 'default'} onClick={run} aria-pressed={active}>
          <Icon size={17} />
        </IconButton>
      ))}
    </div>
  );
}

function NoteEditor({ noteId }: { noteId: string }) {
  const navigate = useNavigate();
  const note = useData((d) => d.notes[noteId]);
  const [title, setTitle] = useState(note?.title ?? '');
  const [saved, setSaved] = useState(true);
  const [tagDraft, setTagDraft] = useState('');
  const [style, setStyle] = useState(false);
  const pending = useRef<Pending>({});
  const timer = useRef<number | null>(null);

  const flush = useCallback(() => {
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = null;
    const patch = pending.current;
    pending.current = {};
    if (Object.keys(patch).length) updateNote(noteId, patch);
    setSaved(true);
  }, [noteId]);

  const schedule = useCallback(
    (patch: Pending) => {
      Object.assign(pending.current, patch);
      setSaved(false);
      if (timer.current) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(flush, 500);
    },
    [flush],
  );

  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', flush);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', flush);
      flush();
      discardIfEmpty(noteId);
    };
  }, [flush, noteId]);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: { levels: [2, 3] }, link: { openOnClick: false, autolink: true } }),
      TaskList,
      TaskItem.configure({ nested: true }),
      Placeholder.configure({ placeholder: 'Escreva aqui… Comece uma linha com [ ] e espaço para criar um checklist.' }),
    ],
    content: note?.content ?? '',
    editorProps: { attributes: { class: 'prose-duna', 'aria-label': 'Conteúdo da nota' } },
    onUpdate: ({ editor: e }) => schedule({ content: e.getJSON() as NoteDoc, text: e.getText({ blockSeparator: '\n' }) }),
  });

  if (!note || note.deletedAt) return null;

  const addTag = () => {
    const t = normalizeTag(tagDraft);
    setTagDraft('');
    if (!t || note.tags.includes(t)) return;
    updateNote(noteId, { tags: [...note.tags, t] });
  };

  const toTrash = () => {
    flush();
    trashNote(noteId);
    toast('Nota movida para a lixeira', { action: { label: 'Desfazer', run: () => restoreNote(noteId) } });
    navigate('/notas');
  };

  return (
    <div className="mx-auto w-full max-w-[780px] px-4 pt-4 sm:px-6 lg:px-8 lg:pt-8">
      <div className="mb-4 flex items-center gap-1">
        <Link to="/notas" className="inline-flex h-10 items-center gap-1 rounded-xl pr-3 pl-1 text-[14px] text-texto-2 hover:text-texto">
          <ChevronLeft size={18} /> Notas
        </Link>
        <span className="ml-1 text-[12.5px] text-texto-3" aria-live="polite">
          {saved ? 'Salvo' : 'Salvando…'}
        </span>
        <div className="flex-1" />
        <IconButton
          label={note.pinned ? 'Desafixar' : 'Fixar no topo'}
          tone={note.pinned ? 'active' : 'default'}
          aria-pressed={note.pinned}
          onClick={() => updateNote(noteId, { pinned: !note.pinned })}
        >
          <Pin size={18} />
        </IconButton>
        <IconButton label="Cor e ícone" onClick={() => setStyle(true)}>
          <Palette size={18} />
        </IconButton>
        <IconButton label="Mover para a lixeira" onClick={toTrash}>
          <Trash2 size={18} />
        </IconButton>
      </div>

      {note.trashedAt && (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-poente/40 bg-poente/10 p-3 text-[14px]">
          <span className="flex-1">Esta nota está na lixeira.</span>
          <Button size="sm" onClick={() => restoreNote(noteId)}>
            Restaurar
          </Button>
        </div>
      )}

      <article className="tint grid gap-4 rounded-[22px] p-4 sm:p-6" style={cssVars({ '--c': colorHex(note.color) })}>
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={() => setStyle(true)}
            className="grid size-11 shrink-0 place-items-center rounded-xl bg-[color-mix(in_srgb,var(--c)_20%,transparent)] text-[24px]"
            aria-label="Trocar ícone"
          >
            {note.emoji}
          </button>
          <label className="min-w-0 flex-1">
            <span className="sr-only">Título</span>
            <input
              value={title}
              maxLength={120}
              placeholder="Título"
              autoFocus={!note.title && !note.text}
              onChange={(e) => {
                setTitle(e.target.value);
                schedule({ title: e.target.value });
              }}
              className="w-full bg-transparent font-display text-[24px] leading-tight font-semibold outline-none placeholder:text-texto-3 sm:text-[28px]"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {note.tags.map((t) => (
            <span key={t} className="inline-flex items-center gap-1 rounded-full bg-[color-mix(in_srgb,var(--c)_18%,transparent)] py-1 pr-1 pl-2.5 text-[12.5px]">
              #{t}
              <button
                type="button"
                aria-label={`Remover etiqueta ${t}`}
                onClick={() => updateNote(noteId, { tags: note.tags.filter((x) => x !== t) })}
                className="grid size-5 place-items-center rounded-full text-texto-2 hover:bg-pedra-3 hover:text-texto"
              >
                <X size={12} />
              </button>
            </span>
          ))}
          <input
            value={tagDraft}
            onChange={(e) => setTagDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ',') {
                e.preventDefault();
                addTag();
              }
            }}
            onBlur={addTag}
            placeholder="+ etiqueta"
            aria-label="Adicionar etiqueta"
            className="min-w-[110px] flex-1 bg-transparent py-1 text-[13px] outline-none placeholder:text-texto-3"
          />
        </div>

        <div className="border-t border-[color-mix(in_srgb,var(--c)_25%,transparent)] pt-3">
          <Toolbar editor={editor} />
        </div>
        <EditorContent editor={editor} />
      </article>

      {style && (
        <Sheet open onClose={() => setStyle(false)} size="sm" title="Cor e ícone">
          <div className="grid gap-5">
            <FieldGroup label="Ícone">
              <div className="grid grid-cols-8 gap-1.5" role="radiogroup" aria-label="Ícone da nota">
                {NOTE_EMOJIS.map((e) => (
                  <button
                    key={e}
                    type="button"
                    role="radio"
                    aria-checked={note.emoji === e}
                    onClick={() => updateNote(noteId, { emoji: e })}
                    className={`grid aspect-square place-items-center rounded-lg border text-[20px] ${
                      note.emoji === e ? 'border-ouro/70 bg-ouro/12' : 'border-linha bg-pedra-2'
                    }`}
                  >
                    {e}
                  </button>
                ))}
              </div>
            </FieldGroup>
            <FieldGroup label="Cor">
              <ColorPicker value={note.color} onChange={(c) => updateNote(noteId, { color: c })} />
            </FieldGroup>
          </div>
        </Sheet>
      )}
    </div>
  );
}

export default function NoteEditorPage() {
  const { id = '' } = useParams();
  const exists = useData((d) => Boolean(d.notes[id] && !d.notes[id].deletedAt));
  if (!exists) {
    return (
      <Page title="Nota não encontrada">
        <p className="mb-4 text-texto-2">Ela pode ter sido apagada.</p>
        <Link to="/notas" className="text-ouro hover:underline">
          Voltar para as notas
        </Link>
      </Page>
    );
  }
  return <NoteEditor key={id} noteId={id} />;
}
