import { BellOff, BellRing, Send, Share, SquarePlus } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { Field, Toggle } from '../../components/ui/controls';
import { MORNING_OPTIONS, reminderPrefs, STREAK_OPTIONS, TASK_LEAD_OPTIONS } from '../../domain/reminders';
import type { ReminderPrefs } from '../../domain/types';
import { updateSettings } from '../../store/actions';
import { useData } from '../../store/store';
import { toast } from '../../store/toasts';
import { useAuth } from '../../sync/auth';
import { checkDelivery, disablePush, enablePush, fetchServerKey, refreshPushState, sendTestReminder, usePush } from '../../sync/push';

function Notice({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <div className="flex items-start gap-3 rounded-xl border border-linha bg-pedra-2 p-3 text-[13.5px] text-texto-2">
      <span className="mt-0.5 shrink-0 text-poente" aria-hidden="true">
        {icon}
      </span>
      <div className="grid gap-1">{children}</div>
    </div>
  );
}

const OFF = 'off';

function leadLabel(min: number): string {
  return min === 0 ? 'Na hora' : `${min} min antes`;
}

/** Os três horários. Valem para todos os aparelhos da conta. */
function Preferences() {
  const settings = useData((d) => d.settings);
  const prefs = reminderPrefs(settings);
  const set = (patch: Partial<ReminderPrefs>) => updateSettings({ reminders: { ...prefs, ...patch } });

  return (
    <div className="grid items-start gap-3 sm:grid-cols-3">
      <Field label="Antes de cada tarefa" htmlFor="lem-tarefa" hint="Vale também para compromissos da agenda com horário.">
        <select
          id="lem-tarefa"
          className="field"
          value={prefs.taskLead ?? OFF}
          onChange={(e) => set({ taskLead: e.target.value === OFF ? null : Number(e.target.value) })}
        >
          <option value={OFF}>Desligado</option>
          {TASK_LEAD_OPTIONS.map((m) => (
            <option key={m} value={m}>
              {leadLabel(m)}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Resumo do dia" htmlFor="lem-manha" hint="Quantas tarefas tem e o que vem na agenda.">
        <select
          id="lem-manha"
          className="field"
          value={prefs.morning ?? OFF}
          onChange={(e) => set({ morning: e.target.value === OFF ? null : e.target.value })}
        >
          <option value={OFF}>Desligado</option>
          {MORNING_OPTIONS.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Aviso da sequência" htmlFor="lem-sequencia" hint="Só chega se o dia ainda estiver abaixo de 70%.">
        <select
          id="lem-sequencia"
          className="field"
          value={prefs.streak ?? OFF}
          onChange={(e) => set({ streak: e.target.value === OFF ? null : e.target.value })}
        >
          <option value={OFF}>Desligado</option>
          {STREAK_OPTIONS.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
      </Field>
    </div>
  );
}

export function RemindersSection() {
  const user = useAuth((s) => s.user);
  const status = usePush((s) => s.status);
  const busy = usePush((s) => s.busy);
  const [testing, setTesting] = useState(false);
  const checkTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    void refreshPushState();
    // Já deixa a chave do servidor guardada: no toque, o app pede a permissão na hora.
    if (user) void fetchServerKey();
    return () => window.clearTimeout(checkTimer.current);
  }, [user]);

  const toggle = async (on: boolean) => {
    const r = on ? await enablePush() : await disablePush();
    toast(r.message, { tone: r.ok ? 'info' : 'error', duration: r.ok ? 4000 : 6000 });
  };

  const test = async () => {
    setTesting(true);
    try {
      const r = await sendTestReminder();
      toast(r.message, { tone: r.ok ? 'info' : 'error', duration: 6000 });
      if (r.ok) {
        window.clearTimeout(checkTimer.current);
        checkTimer.current = window.setTimeout(async () => {
          const problem = await checkDelivery();
          if (problem) toast(problem, { tone: 'error', duration: 10000 });
        }, 10_000);
      }
    } finally {
      setTesting(false);
    }
  };

  if (!user) {
    return (
      <div className="grid gap-3">
        <p className="text-[14px] text-texto-2">
          O Duna avisa antes de cada tarefa, manda um resumo de manhã e lembra da sequência à noite. Os lembretes passam pela sua conta, então
          é preciso entrar primeiro.
        </p>
        <Link
          to="/conta"
          className="inline-flex h-11 w-fit items-center rounded-xl bg-ouro px-4 text-[14.5px] font-semibold text-tinta hover:bg-ouro-claro"
        >
          Criar conta ou entrar
        </Link>
      </div>
    );
  }

  return (
    <div className="grid gap-4">
      {status === 'ios-install' && (
        <Notice icon={<SquarePlus size={18} />}>
          <p className="font-medium text-texto">No iPhone, os lembretes só funcionam com o Duna na tela de início.</p>
          <p>
            No Safari, toque em <Share size={14} className="inline align-[-2px]" aria-label="Compartilhar" /> Compartilhar e depois em
            &ldquo;Adicionar à Tela de Início&rdquo;. Abra o Duna pelo ícone novo, entre na sua conta e volte aqui. Precisa do iOS 16.4 ou mais
            novo.
          </p>
        </Notice>
      )}
      {status === 'unsupported' && (
        <Notice icon={<BellOff size={18} />}>
          <p>Este navegador não recebe notificações. Tente pelo Chrome, Edge, Firefox ou Safari atualizados.</p>
        </Notice>
      )}
      {status === 'denied' && (
        <Notice icon={<BellOff size={18} />}>
          <p className="font-medium text-texto">As notificações estão bloqueadas para o Duna neste aparelho.</p>
          <p>Libere nas configurações do navegador (ou do celular, na parte de notificações) e volte aqui.</p>
        </Notice>
      )}
      {(status === 'on' || status === 'off' || status === 'checking') && (
        <div className="grid gap-3">
          <Toggle
            checked={status === 'on'}
            disabled={busy || status === 'checking'}
            onChange={(v) => void toggle(v)}
            label="Lembretes neste aparelho"
            hint="Cada aparelho liga os seus. Os horários abaixo valem para todos."
          />
          {status === 'on' && (
            <Button size="sm" className="w-fit" icon={<Send size={15} />} disabled={testing} onClick={() => void test()}>
              Mandar um teste
            </Button>
          )}
        </div>
      )}
      <div className="grid gap-2 border-t border-linha pt-4">
        <p className="flex items-center gap-2 text-[13px] font-medium text-texto-2">
          <BellRing size={15} className="text-ouro" aria-hidden="true" />
          Quando avisar
        </p>
        <Preferences />
      </div>
    </div>
  );
}
