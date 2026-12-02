import type { Note, NoteDoc } from './types';

export const TRASH_DAYS = 30;

export function normalizeText(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

export function matchesNote(note: Note, query: string, tag: string | null): boolean {
  if (tag && !note.tags.includes(tag)) return false;
  const q = normalizeText(query.trim());
  if (!q) return true;
  const haystack = normalizeText(`${note.title} ${note.text} ${note.tags.join(' ')}`);
  return q.split(/\s+/).every((word) => haystack.includes(word));
}

/** Fixadas primeiro; depois as editadas mais recentemente. */
export function compareNotes(a: Note, b: Note): number {
  return Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt);
}

export function collectTags(notes: Note[]): string[] {
  const set = new Set<string>();
  for (const n of notes) for (const t of n.tags) set.add(t);
  return [...set].sort((a, b) => a.localeCompare(b, 'pt-BR'));
}

export function normalizeTag(raw: string): string {
  return raw
    .trim()
    .replace(/^#+/, '')
    .replace(/\s+/g, '-')
    .toLowerCase()
    .slice(0, 24);
}

function textOf(node: NoteDoc): string {
  if (node.text) return node.text;
  return (node.content ?? []).map(textOf).join(node.type === 'doc' ? '\n' : '');
}

function firstParagraph(node: NoteDoc): string {
  const p = node.content?.find((c) => c.type === 'paragraph');
  return (p ? textOf(p) : textOf(node)).trim();
}

export function taskProgress(doc: NoteDoc | null): { done: number; total: number } {
  let done = 0;
  let total = 0;
  const walk = (n: NoteDoc) => {
    if (n.type === 'taskItem') {
      total++;
      if (n.attrs?.checked) done++;
    }
    n.content?.forEach(walk);
  };
  if (doc) walk(doc);
  return { done, total };
}

export interface PreviewLine {
  kind: 'text' | 'heading' | 'bullet' | 'task';
  text: string;
  checked?: boolean;
}

/** Primeiras linhas da nota, para o cartão da lista. */
export function previewLines(doc: NoteDoc | null, max = 6): PreviewLine[] {
  const out: PreviewLine[] = [];
  const visit = (n: NoteDoc) => {
    if (out.length >= max) return;
    switch (n.type) {
      case 'paragraph': {
        const t = textOf(n).trim();
        if (t) out.push({ kind: 'text', text: t });
        return;
      }
      case 'heading': {
        const t = textOf(n).trim();
        if (t) out.push({ kind: 'heading', text: t });
        return;
      }
      case 'taskItem':
        out.push({ kind: 'task', text: firstParagraph(n), checked: Boolean(n.attrs?.checked) });
        n.content?.filter((c) => c.type !== 'paragraph').forEach(visit);
        return;
      case 'listItem':
        out.push({ kind: 'bullet', text: firstParagraph(n) });
        n.content?.filter((c) => c.type !== 'paragraph').forEach(visit);
        return;
      default:
        n.content?.forEach(visit);
    }
  };
  if (doc) visit(doc);
  return out;
}

export function isEmptyNote(note: Pick<Note, 'title' | 'text'>): boolean {
  return !note.title.trim() && !note.text.trim();
}
