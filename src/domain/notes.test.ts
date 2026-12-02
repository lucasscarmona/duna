import { describe, expect, it } from 'vitest';
import { collectTags, compareNotes, matchesNote, normalizeTag, previewLines, taskProgress } from './notes';
import type { Note, NoteDoc } from './types';

function note(partial: Partial<Note>): Note {
  return {
    id: 'n',
    title: '',
    content: null,
    text: '',
    color: 'ouro',
    emoji: '📝',
    tags: [],
    pinned: false,
    trashedAt: null,
    createdAt: '',
    updatedAt: '2026-12-01T10:00:00Z',
    deletedAt: null,
    ...partial,
  };
}

const doc: NoteDoc = {
  type: 'doc',
  content: [
    { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Mercado' }] },
    { type: 'paragraph', content: [{ type: 'text', text: 'Comprar no sábado' }] },
    {
      type: 'taskList',
      content: [
        { type: 'taskItem', attrs: { checked: true }, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Café' }] }] },
        { type: 'taskItem', attrs: { checked: false }, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Pão' }] }] },
      ],
    },
  ],
};

describe('notas', () => {
  it('busca ignora acentos e maiúsculas', () => {
    const n = note({ title: 'Ideias para o TCC', text: 'Comparar apps de hábitos', tags: ['faculdade'] });
    expect(matchesNote(n, 'habitos', null)).toBe(true);
    expect(matchesNote(n, 'tcc ideias', null)).toBe(true);
    expect(matchesNote(n, 'mercado', null)).toBe(false);
    expect(matchesNote(n, '', 'faculdade')).toBe(true);
    expect(matchesNote(n, '', 'casa')).toBe(false);
  });

  it('fixadas primeiro, depois as mais recentes', () => {
    const a = note({ id: 'a', updatedAt: '2026-12-02T10:00:00Z' });
    const b = note({ id: 'b', pinned: true, updatedAt: '2026-11-01T10:00:00Z' });
    const c = note({ id: 'c', updatedAt: '2026-11-20T10:00:00Z' });
    expect([a, b, c].sort(compareNotes).map((x) => x.id)).toEqual(['b', 'a', 'c']);
  });

  it('etiquetas normalizadas e únicas', () => {
    expect(normalizeTag('  #Faculdade Federal ')).toBe('faculdade-federal');
    expect(collectTags([note({ tags: ['casa', 'lazer'] }), note({ tags: ['casa'] })])).toEqual(['casa', 'lazer']);
  });

  it('conta o checklist e gera a prévia', () => {
    expect(taskProgress(doc)).toEqual({ done: 1, total: 2 });
    expect(previewLines(doc)).toEqual([
      { kind: 'heading', text: 'Mercado' },
      { kind: 'text', text: 'Comprar no sábado' },
      { kind: 'task', text: 'Café', checked: true },
      { kind: 'task', text: 'Pão', checked: false },
    ]);
  });
});
