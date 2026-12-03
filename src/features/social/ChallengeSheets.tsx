import { Check, Minus, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { Field, FieldGroup, Segmented } from '../../components/ui/controls';
import { Sheet } from '../../components/ui/Sheet';
import {
  CHALLENGE_MAX_INVITES,
  CHALLENGE_REWARD,
  CHALLENGE_TITLE_MAX,
  CHALLENGE_TYPES,
  challengeDaysLeft,
  challengeState,
  challengeTotal,
  challengeType,
  formatChallengeValue,
  suggestGoal,
  type Challenge,
  type ChallengeType,
  type RankingEntry,
} from '../../domain/social';
import { addDays, diffDays, formatRange, isoWeekday } from '../../lib/dates';
import { toast } from '../../store/toasts';
import { answerChallenge, createChallenge, inviteToChallenge } from '../../sync/social';
import { ChallengeProgress, FriendAvatar } from './parts';

/** Lista de amigos para marcar (convites). */
function FriendPicker({
  friends,
  selected,
  onChange,
  max,
}: {
  friends: RankingEntry[];
  selected: string[];
  onChange: (codes: string[]) => void;
  max: number;
}) {
  const toggle = (code: string) =>
    onChange(selected.includes(code) ? selected.filter((c) => c !== code) : selected.length < max ? [...selected, code] : selected);
  return (
    <ul className="grid gap-1.5">
      {friends.map((f) => {
        const on = selected.includes(f.codigo);
        const blocked = !on && selected.length >= max;
        return (
          <li key={f.codigo}>
            <button
              type="button"
              role="checkbox"
              aria-checked={on}
              disabled={blocked}
              onClick={() => toggle(f.codigo)}
              className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2 text-left transition-colors disabled:opacity-40 ${
                on ? 'border-ouro/50 bg-ouro/8' : 'border-linha hover:border-linha-forte'
              }`}
            >
              <FriendAvatar card={f} className="size-8" />
              <span className="min-w-0 flex-1 truncate text-[14px] font-medium">{f.nome}</span>
              <span className={`grid size-5 place-items-center rounded-md border ${on ? 'border-ouro bg-ouro text-tinta' : 'border-linha-forte'}`}>
                {on && <Check size={14} strokeWidth={3} aria-hidden="true" />}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

const DURATIONS = [
  { value: 7, label: '1 semana' },
  { value: 14, label: '2 semanas' },
  { value: 30, label: '30 dias' },
];

export function NewChallengeSheet({ open, onClose, friends, today }: { open: boolean; onClose: () => void; friends: RankingEntry[]; today: string }) {
  return (
    <Sheet open={open} onClose={onClose} title="Novo desafio em grupo">
      {open && <NewChallengeForm onClose={onClose} friends={friends} today={today} />}
    </Sheet>
  );
}

function NewChallengeForm({ onClose, friends, today }: { onClose: () => void; friends: RankingEntry[]; today: string }) {
  const nextMonday = isoWeekday(today) === 1 ? today : addDays(today, 8 - isoWeekday(today));
  const [type, setType] = useState<ChallengeType>('dias_bons');
  const [title, setTitle] = useState(challengeType('dias_bons').title);
  const [titleEdited, setTitleEdited] = useState(false);
  const [start, setStart] = useState<string>(today);
  const [days, setDays] = useState(7);
  const [invite, setInvite] = useState<string[]>([]);
  const [goal, setGoal] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  const info = challengeType(type);
  const suggested = suggestGoal(type, invite.length + 1, days);
  const value = goal ?? suggested;
  const end = addDays(start, days - 1);

  const pickType = (t: ChallengeType) => {
    setType(t);
    setGoal(null);
    if (!titleEdited) setTitle(challengeType(t).title);
  };

  const step = (dir: 1 | -1) => setGoal(Math.min(100000, Math.max(info.step, value + dir * info.step)));

  const submit = async () => {
    if (!title.trim()) {
      toast('Dê um nome ao desafio.', { tone: 'error' });
      return;
    }
    setBusy(true);
    const r = await createChallenge({ title, type, goal: value, start, end, invite });
    setBusy(false);
    if (!r.ok) {
      toast(r.message, { tone: 'error', duration: 6000 });
      return;
    }
    toast(r.message ?? 'Desafio criado!');
    onClose();
  };

  return (
    <div className="grid gap-5 pb-2">
      <FieldGroup label="O que vamos somar">
        <div className="grid gap-2 sm:grid-cols-2">
          {CHALLENGE_TYPES.map((t) => (
            <button
              key={t.id}
              type="button"
              role="radio"
              aria-checked={type === t.id}
              onClick={() => pickType(t.id)}
              className={`grid gap-0.5 rounded-xl border px-3 py-2.5 text-left transition-colors ${
                type === t.id ? 'border-ouro/60 bg-ouro/8' : 'border-linha hover:border-linha-forte'
              }`}
            >
              <span className="text-[14px] font-semibold">{t.name}</span>
              <span className="text-[12.5px] text-texto-3">{t.description}</span>
            </button>
          ))}
        </div>
      </FieldGroup>

      <Field label="Nome do desafio" htmlFor="desafio-nome">
        <input
          id="desafio-nome"
          className="field"
          value={title}
          maxLength={CHALLENGE_TITLE_MAX}
          onChange={(e) => {
            setTitle(e.target.value);
            setTitleEdited(true);
          }}
        />
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <FieldGroup label="Começa">
          <Segmented
            label="Começa"
            value={start}
            onChange={setStart}
            options={
              nextMonday === today
                ? [{ value: today, label: 'Hoje' }]
                : [
                    { value: today, label: 'Hoje' },
                    { value: nextMonday, label: 'Segunda' },
                  ]
            }
          />
        </FieldGroup>
        <FieldGroup label="Duração" hint={formatRange(start, end)}>
          <Segmented label="Duração" value={days} onChange={setDays} options={DURATIONS} />
        </FieldGroup>
      </div>

      <FieldGroup label={`Convidar amigos (até ${CHALLENGE_MAX_INVITES})`} hint="Só quem aceitar entra na soma.">
        {friends.length ? (
          <FriendPicker friends={friends} selected={invite} onChange={setInvite} max={CHALLENGE_MAX_INVITES} />
        ) : (
          <p className="text-[13.5px] text-texto-3">Você ainda não tem amigos no Duna. Dá para criar e convidar depois.</p>
        )}
      </FieldGroup>

      <FieldGroup label="Meta do grupo" hint={goal === null ? 'Sugestão pelo tamanho do grupo e pela duração.' : undefined}>
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="md" onClick={() => step(-1)} aria-label="Diminuir meta" className="w-11 px-0">
            <Minus size={18} aria-hidden="true" />
          </Button>
          <output className="min-w-0 flex-1 rounded-xl border border-linha bg-pedra-2 px-3 py-2.5 text-center text-[15px] font-semibold" aria-live="polite">
            {formatChallengeValue(type, value)}
          </output>
          <Button variant="secondary" size="md" onClick={() => step(1)} aria-label="Aumentar meta" className="w-11 px-0">
            <Plus size={18} aria-hidden="true" />
          </Button>
        </div>
      </FieldGroup>

      <p className="rounded-xl bg-pedra-2 px-3 py-2.5 text-[13px] text-texto-2">
        Se o grupo chegar à meta, cada participante ganha <strong className="text-texto">{CHALLENGE_REWARD.amber} Âmbar</strong> e{' '}
        <strong className="text-texto">{CHALLENGE_REWARD.xp} XP</strong>.
      </p>

      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="ghost" onClick={onClose}>
          Cancelar
        </Button>
        <Button variant="primary" disabled={busy} onClick={() => void submit()}>
          {busy ? 'Criando…' : 'Criar desafio'}
        </Button>
      </div>
    </div>
  );
}

export function stateLabel(c: Challenge, today: string): { text: string; tone: string } {
  const s = challengeState(c, today);
  if (s === 'convite') return { text: 'Convite', tone: 'bg-ouro/15 text-ouro' };
  if (s === 'concluido') return { text: 'Cumprido!', tone: 'bg-oasis/15 text-oasis' };
  if (s === 'encerrado') return { text: 'Encerrado', tone: 'bg-pedra-3 text-texto-3' };
  if (s === 'em-breve') {
    const wait = diffDays(today, c.inicio);
    return { text: wait === 1 ? 'Começa amanhã' : `Começa em ${wait} dias`, tone: 'bg-brisa/15 text-brisa' };
  }
  const left = challengeDaysLeft(c, today);
  return { text: left === 1 ? 'Último dia' : `Faltam ${left} dias`, tone: 'bg-crepusculo/15 text-crepusculo-claro' };
}

export function ChallengeSheet({
  challenge,
  onClose,
  friends,
  today,
}: {
  challenge: Challenge | null;
  onClose: () => void;
  friends: RankingEntry[];
  today: string;
}) {
  return (
    <Sheet open={challenge !== null} onClose={onClose} title={challenge?.titulo ?? 'Desafio'}>
      {challenge && <ChallengeDetail key={challenge.id} challenge={challenge} onClose={onClose} friends={friends} today={today} />}
    </Sheet>
  );
}

function ChallengeDetail({ challenge: c, onClose, friends, today }: { challenge: Challenge; onClose: () => void; friends: RankingEntry[]; today: string }) {
  const [busy, setBusy] = useState(false);
  const [inviting, setInviting] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [leaving, setLeaving] = useState(false);
  const total = challengeTotal(c);
  const state = challengeState(c, today);
  const label = stateLabel(c, today);
  const memberCodes = useMemo(() => new Set(c.membros.map((m) => m.codigo)), [c.membros]);
  const invitable = friends.filter((f) => !memberCodes.has(f.codigo));
  const room = Math.max(0, 10 - c.membros.length);
  const canInvite = c.aceito && (state === 'andamento' || state === 'em-breve') && invitable.length > 0 && room > 0;

  const run = async (fn: () => Promise<{ ok: boolean; message?: string }>, close = false) => {
    setBusy(true);
    const r = await fn();
    setBusy(false);
    if (r.message) toast(r.message, { tone: r.ok ? 'info' : 'error', duration: r.ok ? 4000 : 6000 });
    if (r.ok && close) onClose();
    return r.ok;
  };

  return (
    <div className="grid gap-5 pb-2">
      <div className="grid gap-2">
        <div className="flex flex-wrap items-center gap-2 text-[13px] text-texto-3">
          <span className={`rounded-full px-2 py-0.5 text-[12px] font-medium ${label.tone}`}>{label.text}</span>
          <span>{formatRange(c.inicio, c.fim)}</span>
          {c.criador && <span>· criado por {c.criador}</span>}
        </div>
        <p className="text-[13.5px] text-texto-2">{challengeType(c.tipo).description}</p>
        <ChallengeProgress challenge={c} total={total} />
      </div>

      <section className="grid gap-2" aria-label="Participantes">
        <h3 className="text-[13px] font-medium text-texto-2">Participantes</h3>
        <ul className="grid gap-1.5">
          {c.membros.map((m) => (
            <li key={m.codigo} className="flex items-center gap-3 rounded-xl border border-linha px-3 py-2">
              <FriendAvatar card={m} className={`size-8 ${m.aceito ? '' : 'opacity-50'}`} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px] font-medium">
                  {m.nome}
                  {m.eu && <span className="ml-1.5 text-[12px] font-normal text-ouro">você</span>}
                </span>
                {!m.aceito && <span className="text-[12px] text-texto-3">Convidado</span>}
              </span>
              {m.aceito && <span className="shrink-0 text-[13.5px] font-semibold">{formatChallengeValue(c.tipo, m.valor)}</span>}
            </li>
          ))}
        </ul>
      </section>

      <p className="rounded-xl bg-pedra-2 px-3 py-2.5 text-[13px] text-texto-2">
        Chegando à meta, cada participante ganha {CHALLENGE_REWARD.amber} Âmbar e {CHALLENGE_REWARD.xp} XP. Quem está no desafio vê o nome, o personagem e
        quanto cada um somou.
      </p>

      {inviting && (
        <FieldGroup label={`Convidar (cabem mais ${room})`}>
          <FriendPicker friends={invitable} selected={picked} onChange={setPicked} max={room} />
        </FieldGroup>
      )}

      {leaving && (
        <p className="rounded-xl border border-brasa/40 bg-brasa/8 px-3 py-2.5 text-[13.5px] text-texto-2">
          Sair do desafio? O que você somou deixa de contar para o grupo.
        </p>
      )}

      <div className="flex flex-wrap justify-end gap-2">
        {!c.aceito ? (
          <>
            <Button variant="ghost" disabled={busy} onClick={() => void run(() => answerChallenge(c.id, false), true)}>
              Recusar
            </Button>
            <Button variant="primary" disabled={busy} onClick={() => void run(() => answerChallenge(c.id, true))}>
              Entrar no desafio
            </Button>
          </>
        ) : leaving ? (
          <>
            <Button variant="ghost" onClick={() => setLeaving(false)}>
              Ficar
            </Button>
            <Button variant="danger" disabled={busy} onClick={() => void run(() => answerChallenge(c.id, false), true)}>
              Sair do desafio
            </Button>
          </>
        ) : inviting ? (
          <>
            <Button variant="ghost" onClick={() => setInviting(false)}>
              Cancelar
            </Button>
            <Button
              variant="primary"
              disabled={busy || !picked.length}
              onClick={() =>
                void run(() => inviteToChallenge(c.id, picked)).then((ok) => {
                  if (ok) {
                    setInviting(false);
                    setPicked([]);
                  }
                })
              }
            >
              Enviar convites
            </Button>
          </>
        ) : (
          <>
            <Button variant="ghost" className="mr-auto text-brasa hover:text-brasa" onClick={() => setLeaving(true)}>
              Sair
            </Button>
            {canInvite && <Button onClick={() => setInviting(true)}>Convidar amigos</Button>}
            <Button variant="primary" onClick={onClose}>
              Fechar
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
