import { BellRing } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useData } from '../../store/store';
import { toast } from '../../store/toasts';
import { useAuth } from '../../sync/auth';
import { enablePush, fetchServerKey, usePush } from '../../sync/push';

const DISPENSADO = 'duna:aviso-lembretes-dispensado';

function wasDismissed(): boolean {
  try {
    return localStorage.getItem(DISPENSADO) === '1';
  } catch {
    return false;
  }
}

/** Convite para ligar os lembretes (com conta, rotina montada e o servidor pronto). */
export function RemindersBanner() {
  const user = useAuth((s) => s.user);
  const status = usePush((s) => s.status);
  const busy = usePush((s) => s.busy);
  const hasRoutine = useData((d) => Object.values(d.blocks).some((b) => !b.deletedAt));
  const [dismissed, setDismissed] = useState(wasDismissed);
  const [serverReady, setServerReady] = useState(false);

  const eligible = Boolean(user) && status === 'off' && hasRoutine && !dismissed;

  useEffect(() => {
    if (!eligible) return;
    let alive = true;
    void fetchServerKey().then((key) => {
      if (alive) setServerReady(typeof key === 'string' && key !== 'missing');
    });
    return () => {
      alive = false;
    };
  }, [eligible]);

  if (!eligible || !serverReady) return null;

  const dismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(DISPENSADO, '1');
    } catch {
      // sem armazenamento: o convite volta na próxima visita
    }
  };

  const enable = async () => {
    const r = await enablePush();
    toast(r.ok ? 'Pronto! O Duna vai avisar antes das tarefas. Os horários ficam em Configurações.' : r.message, {
      tone: r.ok ? 'info' : 'error',
      duration: 6000,
    });
  };

  return (
    <section className="card flex flex-wrap items-center gap-3 border-ouro/30 p-4" aria-label="Lembretes">
      <BellRing size={20} className="shrink-0 text-ouro" aria-hidden="true" />
      <p className="min-w-[200px] flex-1 text-[14px] text-texto-2">
        <strong className="text-texto">Quer um aviso antes de cada tarefa?</strong> Ligue os lembretes neste aparelho. Dá para mudar os
        horários depois.
      </p>
      <div className="flex items-center gap-3">
        <button
          type="button"
          disabled={busy}
          onClick={() => void enable()}
          className="inline-flex h-9 items-center rounded-[10px] bg-ouro px-3 text-[13px] font-semibold text-tinta hover:bg-ouro-claro disabled:opacity-50"
        >
          Ligar lembretes
        </button>
        <button type="button" onClick={dismiss} className="text-[13px] text-texto-3 hover:text-texto">
          Agora não
        </button>
      </div>
    </section>
  );
}
