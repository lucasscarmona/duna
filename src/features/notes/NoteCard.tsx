import { CheckSquare, Pin, Square } from 'lucide-react';
import { Link } from 'react-router-dom';
import { colorHex } from '../../domain/constants';
import { previewLines, taskProgress } from '../../domain/notes';
import type { Note } from '../../domain/types';
import { formatShortDate } from '../../lib/dates';
import { cssVars } from '../../lib/style';

export function timeAgo(iso: string, now = Date.now()): string {
  const diff = Math.max(0, now - Date.parse(iso));
  const min = Math.floor(diff / 60_000);
  if (min < 1) return 'agora';
  if (min < 60) return `há ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `há ${h} h`;
  const d = Math.floor(h / 24);
  if (d === 1) return 'ontem';
  if (d < 7) return `há ${d} dias`;
  const date = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return formatShortDate(`${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`);
}

export function NoteCard({ note }: { note: Note }) {
  const lines = previewLines(note.content, 7);
  const progress = taskProgress(note.content);
  return (
    <Link
      to={`/notas/${note.id}`}
      className="tint grid gap-2 rounded-[18px] p-4 transition-transform hover:-translate-y-0.5"
      style={cssVars({ '--c': colorHex(note.color) })}
    >
      <span className="flex items-start gap-2">
        <span className="text-[20px] leading-none" aria-hidden="true">
          {note.emoji}
        </span>
        <span className="min-w-0 flex-1 text-[15.5px] leading-snug font-semibold [overflow-wrap:anywhere]">{note.title || 'Sem título'}</span>
        {note.pinned && <Pin size={15} className="shrink-0 text-[var(--c)]" aria-label="Fixada" />}
      </span>
      {lines.length > 0 && (
        <span className="grid gap-1 text-[13px] text-texto-2">
          {lines.map((l, i) =>
            l.kind === 'task' ? (
              <span key={i} className={`flex items-start gap-1.5 ${l.checked ? 'text-texto-3 line-through' : ''}`}>
                {l.checked ? (
                  <CheckSquare size={14} className="mt-[2px] shrink-0 text-oasis" aria-hidden="true" />
                ) : (
                  <Square size={14} className="mt-[2px] shrink-0" aria-hidden="true" />
                )}
                <span className="line-clamp-1">{l.text}</span>
              </span>
            ) : (
              <span key={i} className={`line-clamp-2 ${l.kind === 'heading' ? 'font-semibold text-texto' : ''}`}>
                {l.kind === 'bullet' ? `• ${l.text}` : l.text}
              </span>
            ),
          )}
        </span>
      )}
      <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px] text-texto-3">
        {note.tags.map((t) => (
          <span key={t} className="rounded-full bg-[color-mix(in_srgb,var(--c)_18%,transparent)] px-2 py-0.5 text-texto-2">
            #{t}
          </span>
        ))}
        {progress.total > 0 && (
          <span>
            {progress.done}/{progress.total} feitos
          </span>
        )}
        <span className="ml-auto">{timeAgo(note.updatedAt)}</span>
      </span>
    </Link>
  );
}
