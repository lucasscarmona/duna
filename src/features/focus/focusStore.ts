import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import {
  advanceFocus,
  nextCycle,
  pauseFocus,
  resumeFocus,
  startFocus,
  stopFocus,
  type FocusEvent,
  type FocusRun,
  type StartFocus,
} from '../../domain/focus';
import type { LogStatus } from '../../domain/types';
import { uid } from '../../lib/id';
import { recordFocusSession, setTaskStatus } from '../../store/actions';

/** Resumo do que o foco rendeu, mostrado no fim. */
export interface FocusSummary {
  minutes: number;
  cycles: number;
  amber: number;
  task: { title: string; status: LogStatus; xp: number } | null;
}

interface FocusState {
  run: FocusRun | null;
  summary: FocusSummary;
}

const emptySummary = (): FocusSummary => ({ minutes: 0, cycles: 0, amber: 0, task: null });

/** O cronômetro fica só neste aparelho (as sessões concluídas é que sincronizam). */
export const useFocus = create<FocusState>()(
  persist(() => ({ run: null as FocusRun | null, summary: emptySummary() }), {
    name: 'duna-foco',
    storage: createJSONStorage(() => localStorage),
  }),
);

export const isActive = (run: FocusRun | null): run is FocusRun => Boolean(run && run.phase !== 'fim');

/* Aviso de fim de trecho: som e vibração com o app aberto, notificação com ele em segundo plano. */

let audio: AudioContext | null = null;

function prepareSound(): void {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!audio && Ctx) audio = new Ctx();
    void audio?.resume();
  } catch {
    audio = null;
  }
}

function chime(): void {
  try {
    if (!audio) return;
    const t = audio.currentTime;
    for (const [i, freq] of [660, 880].entries()) {
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, t + i * 0.18);
      gain.gain.exponentialRampToValueAtTime(0.18, t + i * 0.18 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.18 + 0.5);
      osc.connect(gain).connect(audio.destination);
      osc.start(t + i * 0.18);
      osc.stop(t + i * 0.18 + 0.55);
    }
  } catch {
    // sem som: segue só com a vibração
  }
}

function notify(title: string, body: string): void {
  if (document.visibilityState === 'visible') {
    chime();
    navigator.vibrate?.([180, 80, 180]);
    return;
  }
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
  void navigator.serviceWorker
    ?.getRegistration()
    .then((reg) =>
      reg?.showNotification(title, {
        body,
        tag: 'duna-foco',
        icon: 'icons/icon-192.png',
        badge: 'icons/badge-96.png',
        lang: 'pt-BR',
        data: { url: '#/foco' },
      }),
    )
    .catch(() => undefined);
}

function markTask(run: FocusRun, status: LogStatus, summary: FocusSummary): FocusSummary {
  if (!run.seriesId) return summary;
  const r = setTaskStatus(run.seriesId, run.date, status);
  if (!r.ok) return summary;
  return { ...summary, task: { title: run.title, status, xp: r.xp } };
}

function handle(run: FocusRun, events: FocusEvent[], summary: FocusSummary): FocusSummary {
  let s = summary;
  for (const e of events) {
    if (e.type === 'foco-fim') {
      const amber = recordFocusSession({ date: run.date, startedAt: e.startedAt, minutes: e.minutes, seriesId: run.seriesId, title: run.title, completed: true });
      s = { ...s, minutes: s.minutes + e.minutes, cycles: s.cycles + 1, amber: s.amber + amber };
      if (e.last) {
        if (run.markDone) s = markTask(run, 'done', s);
        notify('Foco concluído', run.seriesId && run.markDone ? `"${run.title}" foi marcada como feita.` : 'Bom trabalho! Hora de descansar.');
      } else {
        notify('Hora da pausa', `Ciclo ${e.cycle} de ${run.cycles} concluído. Pausa de ${run.breakMin} min.`);
      }
    } else {
      notify('Pausa encerrada', `Pronto para o ciclo ${run.cycle + 1}?`);
    }
  }
  return s;
}

/** Alcança o tempo atual: registra os ciclos que terminaram e avisa. */
export function tickFocus(): void {
  const { run, summary } = useFocus.getState();
  if (!isActive(run)) return;
  const step = advanceFocus(run, Date.now());
  if (!step.events.length) return;
  // Grava o novo estado antes de registrar, para nunca registrar o mesmo ciclo duas vezes.
  useFocus.setState({ run: step.run });
  useFocus.setState({ summary: handle(run, step.events, summary) });
}

export function beginFocus(opts: Omit<StartFocus, 'id'>): void {
  prepareSound();
  useFocus.setState({ run: startFocus({ ...opts, id: uid() }, Date.now()), summary: emptySummary() });
}

export function togglePause(): void {
  prepareSound();
  const { run } = useFocus.getState();
  if (!isActive(run)) return;
  const now = Date.now();
  useFocus.setState({ run: run.pausedAt === null ? pauseFocus(run, now) : resumeFocus(run, now) });
}

export function startNextCycle(): void {
  prepareSound();
  const { run } = useFocus.getState();
  if (run) useFocus.setState({ run: nextCycle(run, Date.now()) });
}

/** Termina antes da hora: guarda os minutos do ciclo interrompido e, se pedido, marca a tarefa. */
export function finishFocus(mark: LogStatus | null): void {
  tickFocus();
  const { run, summary } = useFocus.getState();
  if (!isActive(run)) return;
  const stopped = stopFocus(run, Date.now());
  useFocus.setState({ run: stopped.run });
  let s = summary;
  if (stopped.partialMin >= 1) {
    recordFocusSession({ date: run.date, startedAt: stopped.startedAt, minutes: stopped.partialMin, seriesId: run.seriesId, title: run.title, completed: false });
    s = { ...s, minutes: s.minutes + stopped.partialMin };
  }
  if (mark) s = markTask(run, mark, s);
  useFocus.setState({ summary: s });
}

export function closeFocus(): void {
  useFocus.setState({ run: null, summary: emptySummary() });
}

/** Relógio de 1 s enquanto o foco está ativo; alcança o tempo ao voltar para o app. */
export function useFocusClock(): number {
  const active = useFocus((s) => isActive(s.run));
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const tick = () => {
      tickFocus();
      setNow(Date.now());
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') tick();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [active]);
  return now;
}
