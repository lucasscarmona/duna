import { create } from 'zustand';

export interface Toast {
  id: number;
  text: string;
  tone: 'info' | 'xp' | 'error';
  action?: { label: string; run: () => void };
}

export const useToasts = create<{ toasts: Toast[] }>(() => ({ toasts: [] }));

let seq = 0;

export function toast(
  text: string,
  opts: { tone?: Toast['tone']; action?: Toast['action']; duration?: number } = {},
): number {
  const id = ++seq;
  useToasts.setState((s) => ({ toasts: [...s.toasts.slice(-2), { id, text, tone: opts.tone ?? 'info', action: opts.action }] }));
  setTimeout(() => dismissToast(id), opts.duration ?? 4000);
  return id;
}

export function dismissToast(id: number): void {
  useToasts.setState((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
}
