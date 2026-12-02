import { CalendarClock, CalendarDays, Check, NotebookPen, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { LogoMark, Wordmark } from '../../components/Logo';
import { TaskIcon } from '../../components/icons';
import { Button } from '../../components/ui/Button';
import { Field } from '../../components/ui/controls';
import { colorHex, NAME_MAX } from '../../domain/constants';
import { ROUTINE_TEMPLATES, templateTiming } from '../../domain/templates';
import type { CharacterLook } from '../../domain/types';
import { PixelAvatar } from '../../game/PixelAvatar';
import { formatMinutes } from '../../lib/dates';
import { cssVars } from '../../lib/style';
import { completeOnboarding } from '../../store/actions';
import { requestPersistentStorage } from '../../store/storage';
import { useData } from '../../store/store';
import { useAuth } from '../../sync/auth';
import { useSync } from '../../sync/engine';
import { CharacterCustomizer } from '../character/CharacterCustomizer';

const STEPS = ['Boas-vindas', 'Seu nome', 'Personagem', 'Rotina', 'Pronto'];

/** Dica do campo de nome com o contador de caracteres. */
function NameHint({ value, text }: { value: string; text: string }) {
  return (
    <span className="flex justify-between gap-3">
      <span>{text}</span>
      <span className="tabular-nums" aria-hidden="true">
        {value.length}/{NAME_MAX}
      </span>
    </span>
  );
}

export function Onboarding() {
  const navigate = useNavigate();
  const onboarded = useData((d) => d.settings.onboarded);
  const savedLook = useData((d) => d.character.look);
  const [step, setStep] = useState(0);
  const [displayName, setDisplayName] = useState('');
  const [characterName, setCharacterName] = useState('');
  const [look, setLook] = useState<CharacterLook>(savedLook);
  const [templateId, setTemplateId] = useState('estudante');
  const user = useAuth((s) => s.user);
  const synced = useSync((s) => s.lastSyncAt !== null);

  if (onboarded) return <Navigate to="/" replace />;

  /** Seu nome (etapa 1) e o do personagem (etapa 2) são obrigatórios. */
  const canContinue = (step !== 1 || displayName.trim() !== '') && (step !== 2 || characterName.trim() !== '');
  const next = () => {
    if (!canContinue) return;
    setStep((s) => Math.min(s + 1, STEPS.length - 1));
  };
  const back = () => setStep((s) => Math.max(s - 1, 0));
  const finish = () => {
    completeOnboarding({ displayName, characterName, look, templateId });
    void requestPersistentStorage();
    navigate('/', { replace: true });
  };

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[600px] flex-col px-5 pt-[calc(24px+env(safe-area-inset-top))] pb-[calc(24px+env(safe-area-inset-bottom))]">
      <ol className="mb-8 flex items-center gap-1.5" aria-label="Etapas">
        {STEPS.map((name, i) => (
          <li
            key={name}
            aria-current={i === step ? 'step' : undefined}
            className={`h-1.5 flex-1 rounded-full transition-colors ${i <= step ? 'bg-ouro' : 'bg-pedra-3'}`}
          >
            <span className="sr-only">{name}</span>
          </li>
        ))}
      </ol>

      <div className="flex-1">
        {step === 0 && (
          <section className="grid gap-7 pt-4">
            <div className="flex items-center gap-4">
              <LogoMark size={76} />
              <Wordmark className="text-[64px] leading-none" />
            </div>
            <div className="grid gap-3">
              <h1 className="text-[28px] leading-tight font-semibold">Sua rotina, sua jornada.</h1>
              <p className="max-w-[48ch] text-[16px] text-texto-2">
                Organize o dia, a agenda e as notas num lugar só. Cada tarefa concluída rende XP e faz seu personagem evoluir.
              </p>
            </div>
            <ul className="grid gap-3">
              {[
                [CalendarDays, 'Rotina por horário', 'Monte a semana arrastando tarefas e marque o que fez.'],
                [CalendarClock, 'Agenda por urgência', 'Provas, projetos e compromissos, os mais urgentes primeiro.'],
                [NotebookPen, 'Notas sempre à mão', 'Blocos de nota com cor, etiqueta e checklist.'],
                [Sparkles, 'XP, níveis e recompensas', 'Suba de nível, ganhe Âmbar e desbloqueie títulos.'],
              ].map(([Icon, title, text]) => {
                const I = Icon as typeof CalendarDays;
                return (
                  <li key={title as string} className="flex items-start gap-3">
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-pedra-2 text-ouro">
                      <I size={19} aria-hidden="true" />
                    </span>
                    <span className="grid gap-0.5">
                      <span className="font-semibold">{title as string}</span>
                      <span className="text-[14px] text-texto-2">{text as string}</span>
                    </span>
                  </li>
                );
              })}
            </ul>
            {user ? (
              <div className="card grid gap-1.5 border-brisa/40 p-4 text-[14px]" role="status">
                <strong>Você está na conta {user.email}, mas ela ainda não tem dados na nuvem.</strong>
                <span className="text-texto-2">
                  {synced
                    ? 'Se você já usa o Duna em outro aparelho, abra o Duna nele e entre nesta mesma conta: os dados sobem e este aparelho recebe tudo sozinho, sem precisar continuar aqui. Se este é seu primeiro aparelho, é só começar.'
                    : 'Buscando seus dados na nuvem…'}
                </span>
              </div>
            ) : (
              <p className="text-[14px] text-texto-2">
                Já usa o Duna em outro aparelho?{' '}
                <Link to="/conta" className="font-semibold text-ouro hover:underline">
                  Entrar na sua conta
                </Link>
              </p>
            )}
          </section>
        )}

        {step === 1 && (
          <section className="grid gap-5 pt-4">
            <h1 className="text-[26px] font-semibold">Como podemos te chamar?</h1>
            <Field label="Seu nome" htmlFor="ob-nome" hint={<NameHint value={displayName} text="Aparece na saudação da tela Hoje." />}>
              <input
                id="ob-nome"
                className="field"
                value={displayName}
                maxLength={NAME_MAX}
                required
                aria-required="true"
                autoComplete="given-name"
                autoFocus
                onChange={(e) => setDisplayName(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && next()}
                placeholder="Ex.: Ana"
              />
            </Field>
          </section>
        )}

        {step === 2 && (
          <section className="grid gap-5">
            <h1 className="text-[26px] font-semibold">Crie seu personagem</h1>
            <div className="grid gap-5 sm:grid-cols-[220px_1fr] sm:items-start">
              <div className="overflow-hidden rounded-2xl border border-linha">
                <PixelAvatar look={look} variant="scene" className="block w-full" label="Prévia do personagem" />
              </div>
              <div className="grid gap-4">
                <Field
                  label="Nome do personagem"
                  htmlFor="ob-personagem"
                  hint={<NameHint value={characterName} text="Pode mudar depois, na aba Personagem." />}
                >
                  <input
                    id="ob-personagem"
                    className="field"
                    value={characterName}
                    maxLength={NAME_MAX}
                    required
                    aria-required="true"
                    onChange={(e) => setCharacterName(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && next()}
                    placeholder="Ex.: Zahra"
                  />
                </Field>
                <CharacterCustomizer look={look} onChange={setLook} />
              </div>
            </div>
          </section>
        )}

        {step === 3 && (
          <section className="grid gap-5">
            <div className="grid gap-1.5">
              <h1 className="text-[26px] font-semibold">Monte sua rotina</h1>
              <p className="text-texto-2">Escolha um ponto de partida. Dá para mudar tudo depois, na aba Rotina.</p>
            </div>
            <div role="radiogroup" aria-label="Modelo de rotina" className="grid gap-3">
              {ROUTINE_TEMPLATES.map((t) => {
                const active = t.id === templateId;
                return (
                  <button
                    key={t.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setTemplateId(t.id)}
                    className={`card grid gap-3 p-4 text-left transition-colors ${active ? 'border-ouro/70 bg-ouro/6' : 'hover:border-linha-forte'}`}
                  >
                    <span className="flex items-start justify-between gap-3">
                      <span className="grid gap-0.5">
                        <span className="text-[16px] font-semibold">{t.name}</span>
                        <span className="text-[13.5px] text-texto-2">{t.description}</span>
                      </span>
                      <span
                        className={`grid size-6 shrink-0 place-items-center rounded-full border-2 ${active ? 'border-ouro bg-ouro text-tinta' : 'border-linha-forte'}`}
                      >
                        {active && <Check size={14} strokeWidth={3} />}
                      </span>
                    </span>
                    {t.blocks.length > 0 && (
                      <span className="flex flex-wrap gap-1.5">
                        {t.blocks.slice(0, 6).map((b, i) => (
                          <span
                            key={i}
                            className="tint inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[12px]"
                            style={cssVars({ '--c': colorHex(b.color) })}
                          >
                            <TaskIcon id={b.icon} size={13} />
                            {formatMinutes(templateTiming(b).startMin)} {b.title}
                          </span>
                        ))}
                        {t.blocks.length > 6 && <span className="px-1 py-1 text-[12px] text-texto-3">+{t.blocks.length - 6}</span>}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {step === 4 && (
          <section className="grid gap-5 pt-2">
            <div className="mx-auto w-full max-w-[280px] overflow-hidden rounded-2xl border border-linha">
              <PixelAvatar look={look} variant="scene" className="block w-full" />
            </div>
            <h1 className="text-center text-[26px] font-semibold">Tudo pronto, {characterName.trim()}!</h1>
            <ul className="card grid gap-3 p-4 text-[14.5px] text-texto-2">
              <li>
                <strong className="text-texto">Marque as tarefas</strong> na tela Hoje ou na tabela da semana. Cada uma rende XP
                conforme a duração e a dificuldade.
              </li>
              <li>
                <strong className="text-texto">Esqueceu de marcar?</strong> Dá para marcar até o fim do dia seguinte.
              </li>
              <li>
                <strong className="text-texto">Ninguém perde XP.</strong> Dias com 70% da rotina já contam para a sequência.
              </li>
              <li>
                <strong className="text-texto">Usa mais de um aparelho?</strong> Crie uma conta grátis em Configurações e tudo
                fica salvo na nuvem.
              </li>
            </ul>
          </section>
        )}
      </div>

      <div className="mt-8 flex items-center gap-3">
        {step > 0 && (
          <Button variant="ghost" onClick={back}>
            Voltar
          </Button>
        )}
        <div className="flex-1" />
        {step < STEPS.length - 1 ? (
          <Button variant="primary" onClick={next} disabled={!canContinue} className="min-w-[140px]">
            {step === 0 ? 'Começar' : 'Continuar'}
          </Button>
        ) : (
          <Button variant="primary" onClick={finish} className="min-w-[160px]">
            Começar a jornada
          </Button>
        )}
      </div>
    </div>
  );
}
