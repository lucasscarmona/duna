import { Copy, Eye, EyeOff, Flame, Plus, Share2, UserPlus, Users } from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Page } from '../../components/layout/AppShell';
import { Button } from '../../components/ui/Button';
import { Field } from '../../components/ui/controls';
import { EmptyState } from '../../components/ui/feedback';
import { Sheet } from '../../components/ui/Sheet';
import {
  challengeState,
  challengeTotal,
  formatFriendCode,
  inviteUrl,
  isFriendCode,
  rankEntries,
  type Challenge,
  type ChallengeState,
  type RankedEntry,
  type SocialCard,
} from '../../domain/social';
import { addDays, formatRange } from '../../lib/dates';
import { PRIVACY_URL, TERMS_URL } from '../../lib/links';
import { useToday } from '../../store/hooks';
import { useData } from '../../store/store';
import { toast } from '../../store/toasts';
import { useAuth } from '../../sync/auth';
import { siteUrl } from '../../sync/client';
import {
  activateSocial,
  answerChallenge,
  answerFriend,
  blockPerson,
  deactivateSocial,
  dismissInvite,
  findByCode,
  refreshSocial,
  removeFriend,
  requestFriend,
  unblockPerson,
  useSocial,
  type SocialResult,
} from '../../sync/social';
import { ChallengeSheet, NewChallengeSheet, stateLabel } from './ChallengeSheets';
import { ChallengeProgress, FriendAvatar, MemberStack, pctText, RankingRow } from './parts';

function notify(r: SocialResult): boolean {
  if (r.message) toast(r.message, { tone: r.ok ? 'info' : 'error', duration: r.ok ? 4000 : 6000 });
  return r.ok;
}

function Section({ title, action, children, label }: { title: string; action?: ReactNode; children: ReactNode; label?: string }) {
  return (
    <section className="card grid gap-3 p-4 sm:p-5" aria-label={label ?? title}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[16px] font-semibold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Antes de ativar                                                     */
/* ------------------------------------------------------------------ */

function WhatFriendsSee({ name }: { name: string }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="grid content-start gap-2 rounded-xl border border-linha bg-pedra-2/60 p-3">
        <p className="flex items-center gap-2 text-[13.5px] font-semibold">
          <Eye size={16} className="text-oasis" aria-hidden="true" /> Seus amigos veem
        </p>
        <ul className="grid list-disc gap-1 pl-5 text-[13.5px] text-texto-2">
          <li>
            Seu nome (<strong className="text-texto">{name}</strong>) e seu personagem, com nível e sequência
          </li>
          <li>A porcentagem da rotina cumprida na semana e quantos dias chegaram a 70%</li>
          <li>Nos desafios: quantas tarefas, minutos de foco ou hábitos você somou</li>
        </ul>
      </div>
      <div className="grid content-start gap-2 rounded-xl border border-linha bg-pedra-2/60 p-3">
        <p className="flex items-center gap-2 text-[13.5px] font-semibold">
          <EyeOff size={16} className="text-texto-3" aria-hidden="true" /> Ninguém vê
        </p>
        <ul className="grid list-disc gap-1 pl-5 text-[13.5px] text-texto-2">
          <li>Nomes e horários das suas tarefas e hábitos</li>
          <li>Sua agenda e suas notas</li>
          <li>Seu e-mail</li>
        </ul>
      </div>
    </div>
  );
}

function Intro({ hasInvite }: { hasInvite: boolean }) {
  const name = useData((d) => d.settings.displayName || d.character.name);
  const [busy, setBusy] = useState(false);
  const activate = async () => {
    setBusy(true);
    notify(await activateSocial());
    setBusy(false);
  };
  return (
    <section className="card grid gap-4 p-5 sm:p-6" aria-label="Ativar amigos e desafios">
      {hasInvite && (
        <p className="rounded-xl border border-ouro/40 bg-ouro/8 px-3 py-2.5 text-[14px]">
          Você recebeu um convite de amizade. Ative o social para responder.
        </p>
      )}
      <div className="flex items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-pedra-2 text-ouro">
          <Users size={22} aria-hidden="true" />
        </span>
        <div className="grid gap-1">
          <h2 className="text-[18px] font-semibold">Caminhar junto é mais fácil</h2>
          <p className="text-[14px] text-texto-2">
            Compare a constância da semana com seus amigos e criem desafios em grupo. O ranking mede a porcentagem da rotina cumprida, não quem faz
            mais coisas: quem tem 3 tarefas e faz as 3 fica na frente de quem tem 10 e faz 5.
          </p>
        </div>
      </div>
      <WhatFriendsSee name={name} />
      <p className="text-[13px] text-texto-3">
        Só aparece para quem você aceitar como amigo e para quem estiver nos mesmos desafios que você. Dá para sair quando quiser, e tudo do social é
        apagado. Detalhes na{' '}
        <a href={PRIVACY_URL} target="_blank" rel="noreferrer" className="text-ouro underline-offset-2 hover:underline">
          política de privacidade
        </a>{' '}
        e, sobre as regras do social, nos{' '}
        <a href={TERMS_URL} target="_blank" rel="noreferrer" className="text-ouro underline-offset-2 hover:underline">
          termos de uso
        </a>
        .
      </p>
      <div>
        <Button variant="primary" size="lg" disabled={busy} onClick={() => void activate()} icon={<Users size={18} aria-hidden="true" />}>
          {busy ? 'Ativando…' : 'Ativar amigos e desafios'}
        </Button>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Convite por link                                                    */
/* ------------------------------------------------------------------ */

function InviteCard({ code }: { code: string }) {
  const [card, setCard] = useState<(SocialCard & { eu: boolean }) | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    void findByCode(code).then((r) => {
      if (!alive) return;
      setCard(r.card);
      setError(r.error);
    });
    return () => {
      alive = false;
    };
  }, [code]);

  const send = async () => {
    setBusy(true);
    const ok = notify(await requestFriend(code));
    setBusy(false);
    if (ok) dismissInvite();
  };

  let body: ReactNode;
  if (card === undefined && !error) body = <p className="text-[14px] text-texto-3">Procurando quem te convidou…</p>;
  else if (error) body = <p className="text-[14px] text-texto-2">{error}</p>;
  else if (!card) body = <p className="text-[14px] text-texto-2">Esse convite não vale mais: a pessoa saiu do social do Duna.</p>;
  else if (card.eu) body = <p className="text-[14px] text-texto-2">Esse é o seu próprio link de convite. Mande para um amigo!</p>;
  else
    body = (
      <div className="flex items-center gap-3">
        <FriendAvatar card={card} className="size-12" />
        <p className="min-w-0 flex-1 text-[14px] text-texto-2">
          <strong className="text-texto">{card.nome}</strong> (nível {card.nivel}) chamou você para ser amigo no Duna.
        </p>
      </div>
    );

  return (
    <section className="card grid gap-3 border-ouro/40 p-4" aria-label="Convite de amizade">
      {body}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={dismissInvite}>
          {card && !card.eu ? 'Agora não' : 'Ok'}
        </Button>
        {card && !card.eu && (
          <Button variant="primary" size="sm" disabled={busy} onClick={() => void send()} icon={<UserPlus size={16} aria-hidden="true" />}>
            Enviar pedido
          </Button>
        )}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Adicionar amigo pelo código                                         */
/* ------------------------------------------------------------------ */

function AddFriendSheet({ open, onClose, myCode }: { open: boolean; onClose: () => void; myCode: string }) {
  return (
    <Sheet open={open} onClose={onClose} title="Adicionar amigo" size="sm">
      {open && <AddFriendForm onClose={onClose} myCode={myCode} />}
    </Sheet>
  );
}

function AddFriendForm({ onClose, myCode }: { onClose: () => void; myCode: string }) {
  const [code, setCode] = useState('');
  const [found, setFound] = useState<(SocialCard & { eu: boolean }) | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const valid = isFriendCode(code);

  const search = async () => {
    if (!valid) return;
    setBusy(true);
    const r = await findByCode(code);
    setBusy(false);
    if (r.error) {
      toast(r.error, { tone: 'error' });
      return;
    }
    setFound(r.card);
  };

  const send = async () => {
    setBusy(true);
    const ok = notify(await requestFriend(code));
    setBusy(false);
    if (ok) onClose();
  };

  return (
    <form
      className="grid gap-4 pb-2"
      onSubmit={(e) => {
        e.preventDefault();
        void search();
      }}
    >
      <Field label="Código do amigo" htmlFor="codigo-amigo" hint="São 8 letras e números. Seu amigo encontra o dele na tela Amigos.">
        <div className="flex gap-2">
          <input
            id="codigo-amigo"
            className="field min-w-0 flex-1 font-game text-[17px] tracking-[0.12em] uppercase"
            value={code}
            maxLength={12}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            placeholder="ABCD-EFGH"
            onChange={(e) => {
              setCode(e.target.value);
              setFound(undefined);
            }}
          />
          <Button type="submit" disabled={!valid || busy}>
            Procurar
          </Button>
        </div>
      </Field>

      {found === null && <p className="text-[14px] text-texto-2">Não achamos ninguém com esse código. Confira as letras.</p>}
      {found?.eu && <p className="text-[14px] text-texto-2">Esse é o seu próprio código.</p>}
      {found && !found.eu && (
        <div className="flex items-center gap-3 rounded-xl border border-linha p-3">
          <FriendAvatar card={found} className="size-12" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[15px] font-semibold">{found.nome}</span>
            <span className="font-game text-[13px] text-crepusculo-claro">NÍVEL {found.nivel}</span>
          </span>
          <Button variant="primary" size="sm" disabled={busy} onClick={() => void send()}>
            Enviar pedido
          </Button>
        </div>
      )}

      <p className="text-[12.5px] text-texto-3">
        Seu código: <span className="font-game text-[13px] text-texto-2">{formatFriendCode(myCode)}</span>
      </p>
    </form>
  );
}

/* ------------------------------------------------------------------ */
/* Detalhe de alguém do ranking                                        */
/* ------------------------------------------------------------------ */

function FriendSheet({ entry, onClose }: { entry: RankedEntry | null; onClose: () => void }) {
  const [confirm, setConfirm] = useState<'remover' | 'bloquear' | null>(null);
  const [busy, setBusy] = useState(false);
  const close = () => {
    setConfirm(null);
    onClose();
  };
  const remove = async () => {
    if (!entry) return;
    setBusy(true);
    const r = confirm === 'bloquear' ? await blockPerson(entry.codigo, entry.nome) : await removeFriend(entry.codigo);
    setBusy(false);
    if (notify(r.ok && confirm === 'remover' ? { ok: true, message: `${entry.nome} saiu da sua lista de amigos.` } : r)) close();
  };
  return (
    <Sheet open={entry !== null} onClose={close} title={entry?.nome ?? ''} size="sm">
      {entry && (
        <div className="grid gap-4 pb-2">
          <FriendAvatar card={entry} variant="scene" className="aspect-[4/3] w-full" />
          <dl className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-pedra-2 px-2 py-2.5">
              <dt className="text-[12px] text-texto-3">Nível</dt>
              <dd className="font-game text-[20px] text-crepusculo-claro">{entry.nivel}</dd>
            </div>
            <div className="rounded-xl bg-pedra-2 px-2 py-2.5">
              <dt className="text-[12px] text-texto-3">Sequência</dt>
              <dd className="flex items-center justify-center gap-1 font-game text-[20px] text-poente">
                <Flame size={16} aria-hidden="true" />
                {entry.sequencia ?? 0}
              </dd>
            </div>
            <div className="rounded-xl bg-pedra-2 px-2 py-2.5">
              <dt className="text-[12px] text-texto-3">Semana</dt>
              <dd className="font-game text-[20px]">{pctText(entry.pct)}</dd>
            </div>
          </dl>
          <p className="text-[13.5px] text-texto-2">
            {entry.pct === null
              ? 'Ainda sem rotina nesta semana.'
              : `${entry.dias === 1 ? '1 dia' : `${entry.dias} dias`} com rotina nesta semana, ${entry.bons === 1 ? '1 deles' : `${entry.bons} deles`} com pelo menos 70%.`}
          </p>
          {!entry.eu &&
            (confirm ? (
              <div className="grid gap-2 rounded-xl border border-brasa/40 bg-brasa/8 p-3">
                <p className="text-[13.5px]">
                  {confirm === 'bloquear'
                    ? `Bloquear ${entry.nome}? A amizade é desfeita e essa pessoa não consegue mais achar você nem mandar pedidos. Ela não é avisada.`
                    : `Desfazer a amizade com ${entry.nome}? Vocês deixam de se ver no ranking.`}
                </p>
                <div className="flex justify-end gap-2">
                  <Button variant="ghost" size="sm" onClick={() => setConfirm(null)}>
                    Cancelar
                  </Button>
                  <Button variant="danger" size="sm" disabled={busy} onClick={() => void remove()}>
                    {confirm === 'bloquear' ? 'Bloquear' : 'Desfazer amizade'}
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap gap-x-5 gap-y-2">
                <button type="button" onClick={() => setConfirm('remover')} className="text-[13px] text-texto-3 hover:text-brasa">
                  Desfazer amizade
                </button>
                <button type="button" onClick={() => setConfirm('bloquear')} className="text-[13px] text-texto-3 hover:text-brasa">
                  Bloquear
                </button>
              </div>
            ))}
        </div>
      )}
    </Sheet>
  );
}

/* ------------------------------------------------------------------ */
/* Seu código, pedidos enviados e sair                                 */
/* ------------------------------------------------------------------ */

function MyCode({ code }: { code: string }) {
  const link = inviteUrl(code, siteUrl());
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      toast('Link copiado. Agora é só mandar para o seu amigo.');
    } catch {
      toast(`Seu código é ${formatFriendCode(code)}`, { duration: 8000 });
    }
  };
  const share = async () => {
    try {
      await navigator.share({ title: 'Duna', text: 'Vem ser meu amigo no Duna! A gente compara a constância da semana e faz desafios juntos.', url: link });
    } catch {
      // a pessoa fechou o compartilhamento
    }
  };
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-linha bg-pedra-2/60 px-4 py-3">
        <span className="grid gap-0.5">
          <span className="text-[12px] text-texto-3">Seu código de amigo</span>
          <span className="font-game text-[24px] leading-none tracking-[0.12em] text-ouro">{formatFriendCode(code)}</span>
        </span>
        <span className="flex gap-2">
          <Button size="sm" onClick={() => void copy()} icon={<Copy size={15} aria-hidden="true" />}>
            Copiar link
          </Button>
          {canShare && (
            <Button size="sm" variant="primary" onClick={() => void share()} icon={<Share2 size={15} aria-hidden="true" />}>
              Compartilhar
            </Button>
          )}
        </span>
      </div>
      <p className="text-[13px] text-texto-3">Mande o link para um amigo. Quando ele abrir, o pedido de amizade chega aqui para você aceitar.</p>
    </div>
  );
}

function LeaveSocial() {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const leave = async () => {
    setBusy(true);
    const ok = notify(await deactivateSocial());
    setBusy(false);
    if (ok) setOpen(false);
  };
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="justify-self-start text-[13px] text-texto-3 hover:text-brasa">
        Sair do social
      </button>
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title="Sair do social?"
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button variant="danger" className="ml-auto" disabled={busy} onClick={() => void leave()}>
              {busy ? 'Saindo…' : 'Sair e apagar'}
            </Button>
          </>
        }
      >
        <p className="text-[14px] text-texto-2">
          Seu código, seus amigos, os pedidos, os resumos da semana e sua participação nos desafios são apagados do servidor. Sua rotina, seu
          personagem e tudo o mais continuam como estão. Dá para ativar de novo depois (com um código novo).
        </p>
      </Sheet>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Página                                                              */
/* ------------------------------------------------------------------ */

const CHALLENGE_ORDER: Record<ChallengeState, number> = { convite: 0, andamento: 1, 'em-breve': 2, concluido: 3, encerrado: 4 };

function ChallengeCard({ challenge: c, today, onOpen }: { challenge: Challenge; today: string; onOpen: () => void }) {
  const label = stateLabel(c, today);
  const [busy, setBusy] = useState(false);
  const answer = async (accept: boolean) => {
    setBusy(true);
    notify(await answerChallenge(c.id, accept));
    setBusy(false);
  };
  return (
    <li className="grid gap-3 rounded-2xl border border-linha bg-pedra p-3.5">
      <button type="button" onClick={onOpen} className="grid gap-3 text-left">
        <span className="flex items-start justify-between gap-2">
          <span className="grid min-w-0 gap-0.5">
            <span className="truncate text-[15px] font-semibold">{c.titulo}</span>
            <span className="text-[12.5px] text-texto-3">
              {formatRange(c.inicio, c.fim)}
              {!c.aceito && c.criador ? ` · convite de ${c.criador}` : ''}
            </span>
          </span>
          <span className={`shrink-0 rounded-full px-2 py-0.5 text-[12px] font-medium ${label.tone}`}>{label.text}</span>
        </span>
        <ChallengeProgress challenge={c} total={challengeTotal(c)} />
        <MemberStack members={c.membros} />
      </button>
      {!c.aceito && (
        <span className="flex justify-end gap-2">
          <Button variant="ghost" size="sm" disabled={busy} onClick={() => void answer(false)}>
            Recusar
          </Button>
          <Button variant="primary" size="sm" disabled={busy} onClick={() => void answer(true)}>
            Entrar
          </Button>
        </span>
      )}
    </li>
  );
}

function Requests() {
  const received = useSocial((s) => s.state?.recebidos ?? []);
  const [busy, setBusy] = useState<string | null>(null);
  const [blocking, setBlocking] = useState<{ codigo: string; nome: string } | null>(null);
  if (!received.length) return null;
  const answer = async (code: string, accept: boolean) => {
    setBusy(code);
    notify(await answerFriend(code, accept));
    setBusy(null);
  };
  const block = async () => {
    if (!blocking) return;
    setBusy(blocking.codigo);
    if (notify(await blockPerson(blocking.codigo, blocking.nome))) setBlocking(null);
    setBusy(null);
  };
  return (
    <Section title={received.length === 1 ? 'Pedido de amizade' : `Pedidos de amizade (${received.length})`}>
      <ul className="grid gap-2">
        {received.map((r) => (
          <li key={r.codigo} className="flex flex-wrap items-center gap-3 rounded-xl border border-ouro/30 bg-ouro/5 px-3 py-2.5">
            <FriendAvatar card={r} />
            {/* Sem espaço para nome e botões na mesma linha (celular), os botões descem. */}
            <span className="min-w-0 grow basis-32">
              <span className="block truncate text-[14.5px] font-semibold">{r.nome}</span>
              <span className="font-game text-[12.5px] text-crepusculo-claro">NÍVEL {r.nivel}</span>
            </span>
            <span className="ml-auto flex items-center gap-2">
              <button
                type="button"
                disabled={busy === r.codigo}
                onClick={() => setBlocking({ codigo: r.codigo, nome: r.nome })}
                className="px-1 text-[13px] text-texto-3 hover:text-brasa disabled:opacity-50"
              >
                Bloquear
              </button>
              <Button variant="ghost" size="sm" disabled={busy === r.codigo} onClick={() => void answer(r.codigo, false)}>
                Recusar
              </Button>
              <Button variant="primary" size="sm" disabled={busy === r.codigo} onClick={() => void answer(r.codigo, true)}>
                Aceitar
              </Button>
            </span>
          </li>
        ))}
      </ul>
      <Sheet
        open={blocking !== null}
        onClose={() => setBlocking(null)}
        title={`Bloquear ${blocking?.nome ?? ''}?`}
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setBlocking(null)}>
              Cancelar
            </Button>
            <Button variant="danger" className="ml-auto" disabled={busy !== null} onClick={() => void block()}>
              Bloquear
            </Button>
          </>
        }
      >
        <p className="text-[14px] text-texto-2">
          O pedido some e essa pessoa não consegue mais achar você nem mandar pedidos. Ela não é avisada. Dá para desbloquear depois, em Chamar
          amigos.
        </p>
      </Sheet>
    </Section>
  );
}

function BlockedList() {
  const blocked = useSocial((s) => s.state?.bloqueados ?? []);
  const [busy, setBusy] = useState<number | null>(null);
  if (!blocked.length) return null;
  const unblock = async (id: number) => {
    setBusy(id);
    notify(await unblockPerson(id));
    setBusy(null);
  };
  return (
    <details className="group">
      <summary className="cursor-pointer text-[13px] font-medium text-texto-2 hover:text-texto">
        Pessoas bloqueadas ({blocked.length})
      </summary>
      <ul className="mt-2 grid gap-1.5">
        {blocked.map((b) => (
          <li key={b.id} className="flex items-center gap-3 rounded-xl border border-linha px-3 py-2">
            {b.visual && <FriendAvatar card={{ nome: b.nome ?? '', visual: b.visual }} className="size-8" />}
            <span className="min-w-0 flex-1 truncate text-[14px]">{b.nome ?? 'Pessoa que saiu do social'}</span>
            <button
              type="button"
              disabled={busy === b.id}
              onClick={() => void unblock(b.id)}
              className="text-[13px] text-texto-3 hover:text-texto disabled:opacity-50"
            >
              Desbloquear
            </button>
          </li>
        ))}
      </ul>
    </details>
  );
}

function SentRequests() {
  const sent = useSocial((s) => s.state?.enviados ?? []);
  const [busy, setBusy] = useState<string | null>(null);
  if (!sent.length) return null;
  const cancel = async (code: string) => {
    setBusy(code);
    const r = await removeFriend(code);
    notify(r.ok ? { ok: true, message: 'Pedido cancelado.' } : r);
    setBusy(null);
  };
  return (
    <div className="grid gap-2">
      <h3 className="text-[13px] font-medium text-texto-2">Esperando resposta</h3>
      <ul className="grid gap-1.5">
        {sent.map((r) => (
          <li key={r.codigo} className="flex items-center gap-3 rounded-xl border border-linha px-3 py-2">
            <FriendAvatar card={r} className="size-8" />
            <span className="min-w-0 flex-1 truncate text-[14px]">{r.nome}</span>
            <button type="button" disabled={busy === r.codigo} onClick={() => void cancel(r.codigo)} className="text-[13px] text-texto-3 hover:text-brasa disabled:opacity-50">
              Cancelar
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Active({ adding, setAdding }: { adding: boolean; setAdding: (v: boolean) => void }) {
  const state = useSocial((s) => s.state);
  const invite = useSocial((s) => s.invite);
  const today = useToday();
  const [creating, setCreating] = useState(false);
  const [openEntry, setOpenEntry] = useState<string | null>(null);
  const [openChallenge, setOpenChallenge] = useState<string | null>(null);

  const ranking = useMemo(() => rankEntries(state?.ranking ?? []), [state?.ranking]);
  const friends = useMemo(() => ranking.filter((e) => !e.eu).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')), [ranking]);
  const challenges = useMemo(
    () =>
      [...(state?.desafios ?? [])].sort(
        (a, b) => CHALLENGE_ORDER[challengeState(a, today)] - CHALLENGE_ORDER[challengeState(b, today)] || a.fim.localeCompare(b.fim),
      ),
    [state?.desafios, today],
  );
  if (!state?.perfil) return null;
  const week = state.semana ?? today;
  const entry = ranking.find((e) => e.codigo === openEntry) ?? null;
  const challenge = challenges.find((c) => c.id === openChallenge) ?? null;

  return (
    <div className="grid gap-4">
      {invite && <InviteCard code={invite} />}
      <Requests />

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <Section
          title="Ranking da semana"
          action={<span className="text-[12.5px] text-texto-3">{formatRange(week, addDays(week, 6))}</span>}
        >
          <p className="-mt-1 text-[12.5px] text-texto-3">
            Porcentagem da rotina cumprida de segunda a domingo. Parcial e pulada com motivo valem meio, e hoje só entra o que já começou.
          </p>
          <ol className="grid gap-2">
            {ranking.map((e) => (
              <RankingRow key={e.codigo} entry={e} onOpen={() => setOpenEntry(e.codigo)} />
            ))}
          </ol>
          {!friends.length && (
            <div className="grid justify-items-start gap-2 rounded-xl border border-dashed border-linha-forte p-4">
              <p className="text-[14px] text-texto-2">Por enquanto é só você aqui. Chame alguém para dividir a jornada.</p>
              <Button size="sm" variant="primary" onClick={() => setAdding(true)} icon={<UserPlus size={15} aria-hidden="true" />}>
                Adicionar amigo
              </Button>
            </div>
          )}
        </Section>

        <div className="grid gap-4">
          <Section
            title="Desafios em grupo"
            action={
              <Button size="sm" onClick={() => setCreating(true)} icon={<Plus size={15} aria-hidden="true" />}>
                Novo desafio
              </Button>
            }
          >
            {challenges.length ? (
              <ul className="grid gap-2">
                {challenges.map((c) => (
                  <ChallengeCard key={c.id} challenge={c} today={today} onOpen={() => setOpenChallenge(c.id)} />
                ))}
              </ul>
            ) : (
              <p className="text-[14px] text-texto-2">
                Juntem forças numa meta: dias de 70%, tarefas feitas, horas de foco ou hábitos. Se o grupo chegar lá, todo mundo ganha Âmbar e XP.
              </p>
            )}
          </Section>

          <Section title="Chamar amigos">
            <MyCode code={state.perfil.codigo} />
            <SentRequests />
            <BlockedList />
            <LeaveSocial />
          </Section>
        </div>
      </div>

      <AddFriendSheet open={adding} onClose={() => setAdding(false)} myCode={state.perfil.codigo} />
      <NewChallengeSheet open={creating} onClose={() => setCreating(false)} friends={friends} today={today} />
      <FriendSheet entry={entry} onClose={() => setOpenEntry(null)} />
      <ChallengeSheet challenge={challenge} onClose={() => setOpenChallenge(null)} friends={friends} today={today} />
    </div>
  );
}

function Loading() {
  return (
    <div className="grid gap-4" aria-busy="true" aria-label="Carregando">
      <div className="card h-40 animate-pulse" />
      <div className="card h-56 animate-pulse" />
    </div>
  );
}

export function FriendsPage() {
  const user = useAuth((s) => s.user);
  const authReady = useAuth((s) => s.ready);
  const status = useSocial((s) => s.status);
  const state = useSocial((s) => s.state);
  const error = useSocial((s) => s.error);
  const invite = useSocial((s) => s.invite);
  const active = Boolean(state?.perfil);
  const navigate = useNavigate();
  const userId = user?.id;
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    if (!userId) return;
    void refreshSocial();
    const tick = () => {
      if (document.visibilityState === 'visible') void refreshSocial();
    };
    document.addEventListener('visibilitychange', tick);
    const timer = window.setInterval(tick, 60_000);
    return () => {
      document.removeEventListener('visibilitychange', tick);
      window.clearInterval(timer);
    };
  }, [userId]);

  let body: ReactNode;
  if (!authReady) body = <Loading />;
  else if (!user)
    body = (
      <EmptyState
        icon={<Users size={22} />}
        title="Amigos e desafios"
        action={
          <Button variant="primary" onClick={() => navigate('/conta')}>
            Entrar ou criar conta
          </Button>
        }
      >
        {invite ? 'Você recebeu um convite de amizade. ' : ''}Para ter amigos no Duna, entre na sua conta. Assim o ranking e os desafios funcionam em
        qualquer aparelho.
      </EmptyState>
    );
  else if (status === 'missing') body = <EmptyState icon={<Users size={22} />} title="Quase pronto">{error}</EmptyState>;
  else if (!state)
    body =
      status === 'error' ? (
        <EmptyState
          icon={<Users size={22} />}
          title="Sem conexão"
          action={
            <Button onClick={() => void refreshSocial()}>
              Tentar de novo
            </Button>
          }
        >
          {error}
        </EmptyState>
      ) : (
        <Loading />
      );
  else if (!active) body = <Intro hasInvite={Boolean(invite)} />;
  else body = <Active adding={adding} setAdding={setAdding} />;

  return (
    <Page
      title="Amigos"
      subtitle="Ranking da semana e desafios em grupo"
      actions={
        active ? (
          <Button variant="primary" onClick={() => setAdding(true)} icon={<UserPlus size={17} aria-hidden="true" />}>
            Adicionar
          </Button>
        ) : undefined
      }
    >
      {body}
    </Page>
  );
}
