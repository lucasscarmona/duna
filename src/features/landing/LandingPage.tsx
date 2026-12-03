import {
  ArrowRight,
  Bell,
  CalendarDays,
  CalendarRange,
  Check,
  ChevronDown,
  Cloud,
  Coffee,
  Droplet,
  FileDown,
  Flame,
  Lock,
  NotebookPen,
  Percent,
  Repeat,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Swords,
  Target,
  Timer,
  Users,
  WifiOff,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useLayoutEffect, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { LogoMark, Lockup, Wordmark } from '../../components/Logo';
import { TaskIcon } from '../../components/icons';
import { ProgressBar } from '../../components/ui/controls';
import { colorHex } from '../../domain/constants';
import { LANDMARKS } from '../../domain/journey';
import { useSocial } from '../../sync/social';
import type { CharacterLook, TaskColorId } from '../../domain/types';
import { landmarkRects } from '../../game/landmarks';
import { Mascot } from '../../game/Mascot';
import { PixelAvatar } from '../../game/PixelAvatar';
import { useData } from '../../store/store';
import { LandingDemo } from './LandingDemo';

const PRIVACY_URL = `${import.meta.env.BASE_URL}privacidade/`;
const TERMS_URL = `${import.meta.env.BASE_URL}termos/`;
const CONTACT = 'contato.meuduna@proton.me';

/* ------------------------------------------------------------------ */
/* Peças                                                               */
/* ------------------------------------------------------------------ */

const CTA_BASE = 'inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap font-semibold transition-colors';
const CTA = {
  primary: `${CTA_BASE} bg-ouro text-tinta hover:bg-ouro-claro`,
  secondary: `${CTA_BASE} border border-linha-forte bg-pedra/60 text-texto hover:bg-pedra-2`,
};

function Section({ id, children, className = '' }: { id?: string; children: ReactNode; className?: string }) {
  return (
    <section id={id} className={`mx-auto w-full max-w-[1120px] px-5 py-16 sm:px-8 sm:py-24 ${className}`}>
      {children}
    </section>
  );
}

function Heading({ eyebrow, title, text, center = false }: { eyebrow: string; title: ReactNode; text?: ReactNode; center?: boolean }) {
  return (
    <div className={`mb-10 grid gap-3 sm:mb-12 ${center ? 'mx-auto max-w-[640px] text-center' : 'max-w-[640px]'}`}>
      <p className="eyebrow text-ouro">{eyebrow}</p>
      <h2 className="text-[30px] leading-[1.12] font-semibold tracking-[-0.02em] sm:text-[40px]">{title}</h2>
      {text && <p className="text-[16px] leading-relaxed text-texto-2 sm:text-[17px]">{text}</p>}
    </div>
  );
}

/** Estrelas fixas (mesma posição sempre). */
const STARS = (() => {
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  return Array.from({ length: 70 }, () => ({ x: rnd() * 100, y: rnd() * 70, r: rnd() < 0.15 ? 1.4 : 0.8, o: 0.25 + rnd() * 0.55 }));
})();

function NightSky() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_75%_-10%,rgba(166,133,236,0.18),transparent_55%),radial-gradient(ellipse_at_10%_30%,rgba(233,184,92,0.07),transparent_45%),linear-gradient(180deg,#0a0c12_0%,#101420_60%,#0f1117_100%)]" />
      <svg className="absolute inset-0 size-full">
        {STARS.map((s, i) => (
          <circle key={i} cx={`${s.x}%`} cy={`${s.y}%`} r={s.r} fill="#f3ebdd" opacity={s.o} />
        ))}
      </svg>
      <svg
        viewBox="0 0 100 100"
        className="absolute top-3 right-4 size-11 sm:top-6 sm:right-8 sm:size-16 lg:top-8 lg:right-[3%]"
        style={{ filter: 'drop-shadow(0 0 14px rgba(243,230,198,0.35))' }}
      >
        <defs>
          <mask id="lua-crescente">
            <rect width="100" height="100" fill="#fff" />
            <circle cx="68" cy="34" r="38" fill="#000" />
          </mask>
        </defs>
        <circle cx="50" cy="50" r="40" fill="#f3e6c6" mask="url(#lua-crescente)" />
      </svg>
      <svg viewBox="0 0 1440 260" preserveAspectRatio="none" className="absolute bottom-0 left-0 h-[150px] w-full sm:h-[230px]">
        <path d="M0 150 C 220 80 430 110 640 140 C 860 172 1040 84 1240 104 C 1340 114 1410 130 1440 138 L1440 260 L0 260 Z" fill="#191c28" />
        <path
          d="M0 150 C 220 80 430 110 640 140 C 860 172 1040 84 1240 104 C 1340 114 1410 130 1440 138"
          fill="none"
          stroke="#e9b85c"
          strokeOpacity="0.22"
          strokeWidth="2"
        />
        <path d="M0 214 C 210 166 400 176 590 204 C 790 234 1000 176 1200 186 C 1310 192 1390 204 1440 210 L1440 260 L0 260 Z" fill="#0f1117" />
        <path
          d="M0 214 C 210 166 400 176 590 204 C 790 234 1000 176 1200 186 C 1310 192 1390 204 1440 210"
          fill="none"
          stroke="#e9b85c"
          strokeOpacity="0.14"
          strokeWidth="2"
        />
      </svg>
    </div>
  );
}

function FeatureCard({ Icon, title, text, children, className = '' }: { Icon: LucideIcon; title: string; text: string; children?: ReactNode; className?: string }) {
  return (
    <article className={`card flex flex-col gap-4 overflow-hidden p-5 ${className}`}>
      <div className="grid gap-1.5">
        <h3 className="flex items-center gap-2 text-[17px] font-semibold">
          <span className="grid size-8 place-items-center rounded-lg bg-pedra-2 text-ouro">
            <Icon size={17} aria-hidden="true" />
          </span>
          {title}
        </h3>
        <p className="text-[14.5px] leading-relaxed text-texto-2">{text}</p>
      </div>
      {children && <div className="mt-auto">{children}</div>}
    </article>
  );
}

/* ------------------------------------------------------------------ */
/* Miniaturas das telas                                                */
/* ------------------------------------------------------------------ */

const WEEK: { color: TaskColorId; start: number; end: number; days: number[] }[] = [
  { color: 'ceu', start: 8, end: 9.5, days: [0, 1, 2, 3, 4] },
  { color: 'anil', start: 10, end: 14, days: [0, 1, 2, 3, 4] },
  { color: 'poente', start: 10, end: 11, days: [5] },
  { color: 'palmeira', start: 18, end: 19, days: [0, 2, 4] },
  { color: 'cacto', start: 16, end: 17.5, days: [1, 3, 6] },
  { color: 'crepusculo', start: 21.5, end: 22.5, days: [0, 1, 2, 3, 4, 5, 6] },
];

function RoutineMini() {
  const from = 7;
  const span = 16;
  return (
    <div className="rounded-xl border border-linha bg-pedra-2/60 p-2.5" aria-hidden="true">
      <div className="grid grid-cols-7 gap-1 text-center text-[10.5px] font-semibold text-texto-3">
        {['S', 'T', 'Q', 'Q', 'S', 'S', 'D'].map((d, i) => (
          <span key={i}>{d}</span>
        ))}
      </div>
      <div className="mt-1.5 grid h-[120px] grid-cols-7 gap-1">
        {Array.from({ length: 7 }, (_, day) => (
          <div key={day} className="relative rounded-md bg-pedra/70">
            {WEEK.filter((b) => b.days.includes(day)).map((b, i) => (
              <span
                key={i}
                className="absolute inset-x-0.5 rounded-[4px]"
                style={{
                  top: `${((b.start - from) / span) * 100}%`,
                  height: `${((b.end - b.start) / span) * 100}%`,
                  background: colorHex(b.color),
                  opacity: 0.9,
                }}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

function BossMini() {
  return (
    <div className="grid gap-2 rounded-xl border border-linha bg-pedra-2/60 p-3" aria-hidden="true">
      <div className="flex items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-2 text-[14px] font-medium">
          <TaskIcon id="graduation-cap" size={15} className="shrink-0 text-ouro" />
          <span className="truncate">Prova de Cálculo</span>
        </span>
        <span className="text-[12px] font-medium text-poente">Em 4 dias</span>
      </div>
      <span className="flex items-center gap-1.5 text-[12px] text-texto-2">
        <Swords size={13} className="text-brasa" /> Chefão · 2 de 5 etapas restantes
      </span>
      <ProgressBar value={0.4} color="var(--color-brasa)" className="h-2" />
      <span className="text-[11.5px] text-texto-3">Derrote no prazo: +20 XP e +20 Âmbar</span>
    </div>
  );
}

function MissionsMini() {
  const rows: [string, boolean, number][] = [
    ['Marque 3 tarefas da rotina', true, 15],
    ['Cumpra o hábito “Beber água”', true, 10],
    ['Faça 25 min de modo foco', false, 15],
  ];
  return (
    <ul className="grid gap-2 rounded-xl border border-linha bg-pedra-2/60 p-3" aria-hidden="true">
      {rows.map(([title, done, amber]) => (
        <li key={title} className="flex items-center gap-2.5 text-[13px]">
          <span
            className={`grid size-5 shrink-0 place-items-center rounded-full border-2 ${done ? 'border-oasis bg-oasis text-tinta' : 'border-linha-forte'}`}
          >
            {done && <Check size={11} strokeWidth={3.5} />}
          </span>
          <span className={`min-w-0 flex-1 truncate ${done ? 'text-texto-3 line-through' : 'font-medium'}`}>{title}</span>
          <span className="font-semibold text-ouro tabular-nums">+{amber} ◆</span>
        </li>
      ))}
    </ul>
  );
}

function HabitsMini() {
  return (
    <div className="grid grid-cols-2 gap-2" aria-hidden="true">
      <div className="grid gap-2 rounded-xl border border-linha bg-pedra-2/60 p-3">
        <span className="flex items-center gap-1.5 text-[13px] font-medium">
          <Droplet size={14} className="text-[#4CB8D6]" /> Beber água
        </span>
        <ProgressBar value={5 / 8} color="#4CB8D6" className="h-1.5" />
        <span className="text-[12px] text-texto-3 tabular-nums">5 de 8 copos</span>
      </div>
      <div className="grid gap-2 rounded-xl border border-oasis/50 bg-oasis/10 p-3">
        <span className="flex items-center gap-1.5 text-[13px] font-medium">
          <Check size={14} strokeWidth={3} className="text-oasis" /> Alongar
        </span>
        <span className="flex items-center gap-1 text-[12px] font-semibold text-poente">
          <Flame size={13} /> 12 dias
        </span>
        <span className="font-game text-[12px] text-crepusculo">+5 XP</span>
      </div>
    </div>
  );
}

function FocusMini() {
  const r = 46;
  const c = 2 * Math.PI * r;
  return (
    <div className="flex items-center gap-4 rounded-xl border border-linha bg-pedra-2/60 p-3" aria-hidden="true">
      <div className="relative size-[112px] shrink-0">
        <svg viewBox="0 0 104 104" className="absolute inset-0 size-full -rotate-90">
          <circle cx="52" cy="52" r={r} fill="none" stroke="var(--color-pedra-3)" strokeWidth="6" />
          <circle cx="52" cy="52" r={r} fill="none" stroke="#5E9BEA" strokeWidth="6" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * 0.27} />
        </svg>
        <div className="absolute inset-0 grid place-items-center">
          <div className="grid justify-items-center">
            <Mascot mood="foco" bob={false} className="size-9" />
            <span className="font-game text-[19px] leading-none">18:24</span>
          </div>
        </div>
      </div>
      <div className="grid gap-1 text-[13px] text-texto-2">
        <span className="font-medium text-texto">Estudar inglês</span>
        <span>Ciclo 2 de 3</span>
        <span className="text-ouro">+5 Âmbar por ciclo</span>
      </div>
    </div>
  );
}

function ReminderMini() {
  return (
    <div className="grid gap-2" aria-hidden="true">
      <div className="flex items-start gap-3 rounded-2xl border border-linha bg-[#1b1f2b]/90 p-3 shadow-[0_12px_30px_-12px_rgba(0,0,0,0.7)] backdrop-blur">
        <LogoMark size={34} />
        <div className="min-w-0 flex-1">
          <p className="flex justify-between gap-2 text-[12px] text-texto-3">
            <span className="font-semibold text-texto-2">Duna</span> agora
          </p>
          <p className="text-[13.5px] font-semibold">Estudar inglês começa em 10 min</p>
          <p className="text-[12.5px] text-texto-2">08:00–09:00 · vale +14 XP</p>
        </div>
      </div>
      <div className="flex items-start gap-3 rounded-2xl border border-linha bg-[#1b1f2b]/60 p-3 opacity-80">
        <LogoMark size={34} />
        <div className="min-w-0 flex-1">
          <p className="text-[13.5px] font-semibold">Sua sequência de 12 dias</p>
          <p className="text-[12.5px] text-texto-2">Faltam 2 tarefas para os 70% de hoje. Ainda dá!</p>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Personagens e mapa                                                  */
/* ------------------------------------------------------------------ */

const SHOWCASE: { look: CharacterLook; level: number; rank: string; items: string }[] = [
  {
    look: { skin: 0, hairStyle: 'curto', hairColor: 3, tunic: 0, scarf: 0, hat: 'chapeu-palha', accessory: null, pet: 'escaravelho', scene: null },
    level: 3,
    rank: 'Viajante',
    items: 'Chapéu de palha e escaravelho dourado',
  },
  {
    look: { skin: 2, hairStyle: 'longo', hairColor: 0, tunic: 2, scarf: 1, hat: 'coroa-flores', accessory: 'colar-ambar', pet: 'feneco', scene: 'amanhecer' },
    level: 12,
    rank: 'Nômade',
    items: 'Coroa de flores, feneco e amanhecer',
  },
  {
    look: { skin: 3, hairStyle: 'curto', hairColor: 0, tunic: 3, scarf: 4, hat: 'capacete-explorador', accessory: 'cajado', pet: 'falcao', scene: 'oasis' },
    level: 24,
    rank: 'Guia das Areias',
    items: 'Capacete, cajado, falcão e oásis',
  },
];

function LandmarkArt({ art, className = '' }: { art: (typeof LANDMARKS)[number]['art']; className?: string }) {
  return (
    <svg viewBox="0 0 16 10" className={className} shapeRendering="crispEdges" aria-hidden="true">
      {landmarkRects(art).map((r, i) => (
        <rect key={i} x={r.x} y={r.y} width={r.w} height={r.h} fill={r.fill} />
      ))}
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* Página                                                              */
/* ------------------------------------------------------------------ */

const FAQ: { q: string; a: ReactNode }[] = [
  { q: 'O Duna é grátis?', a: 'Sim. É grátis, sem anúncios e sem rastreadores.' },
  {
    q: 'Preciso criar uma conta?',
    a: 'Não. Dá para usar só neste aparelho, sem cadastro. Se quiser usar em mais de um aparelho e não perder nada, crie uma conta grátis com e-mail ou com o Google, quando quiser.',
  },
  {
    q: 'Funciona no iPhone?',
    a: 'Sim. Abra meuduna.com no Safari, toque em Compartilhar e depois em "Adicionar à Tela de Início". Já usa o Duna no Safari? Crie uma conta antes: o Duna da tela de início começa vazio e, ao entrar na conta, tudo aparece lá. As notificações funcionam com o Duna na tela de início, no iOS 16.4 ou mais novo.',
  },
  { q: 'E no Android e no computador?', a: 'Também. No Chrome ou no Edge, use a opção "Instalar app" (ou "Adicionar à tela inicial") e ele abre como um app.' },
  { q: 'Funciona sem internet?', a: 'Funciona. Você marca as tarefas normalmente e, com conta, tudo sincroniza quando a conexão volta.' },
  {
    q: 'E se eu não der conta de um dia?',
    a: 'Nada de punição: ninguém perde XP. A sequência conta os dias com 70% da rotina, tarefas puladas com motivo não quebram nada e os escudos seguram os dias mais difíceis.',
  },
  {
    q: 'Dá para usar com amigos?',
    a: 'Dá, se você quiser. Com uma conta, ative "Amigos" e mande o seu link: vocês comparam a constância da semana (a porcentagem da rotina cumprida, não quem faz mais) e criam desafios em grupo. Amigos nunca veem os nomes das suas tarefas, a agenda ou as notas.',
  },
  { q: 'Consigo levar minha agenda para o Google Agenda?', a: 'Sim. Na Agenda, use "Exportar" para gerar um arquivo .ics com a agenda e a rotina, que abre no Google Agenda, no Calendário do iPhone e no Outlook.' },
  {
    q: 'O que vocês fazem com os meus dados?',
    a: (
      <>
        Nada além de guardar para você. Não vendemos dados e não mostramos anúncios. Você pode baixar um backup ou excluir a conta a qualquer momento.
        Detalhes na{' '}
        <a href={PRIVACY_URL} className="font-semibold text-ouro hover:underline">
          política de privacidade
        </a>
        .
      </>
    ),
  },
];

export function LandingPage() {
  const onboarded = useData((d) => d.settings.onboarded);
  const invite = useSocial((s) => s.invite);
  const start = onboarded ? { to: '/', label: 'Abrir o Duna' } : { to: '/boas-vindas', label: 'Começar minha jornada' };

  useEffect(() => {
    document.title = 'Duna: sua rotina vira uma jornada';
    return () => {
      document.title = 'Duna';
    };
  }, []);
  // A página é longa: a próxima tela (cadastro, conta) abre do topo.
  useLayoutEffect(() => () => window.scrollTo(0, 0), []);

  return (
    <div className="min-h-dvh overflow-x-clip bg-noite">
      {/* Topo */}
      <header className="sticky top-0 z-30 border-b border-linha/60 bg-noite/75 pt-[env(safe-area-inset-top)] backdrop-blur-md">
        <div className="mx-auto flex h-16 w-full max-w-[1120px] items-center justify-between gap-3 px-5 sm:px-8">
          <button type="button" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} aria-label="Duna, voltar ao topo">
            <Lockup size={32} />
          </button>
          <nav className="flex items-center gap-1.5 sm:gap-3" aria-label="Conta">
            {!onboarded && (
              <Link to="/conta" className="rounded-[10px] px-3 py-2 text-[14px] font-medium text-texto-2 hover:text-texto">
                Entrar
              </Link>
            )}
            <Link to={start.to} className={`${CTA.primary} h-10 rounded-xl px-4 text-[14px]`}>
              {onboarded ? 'Abrir o Duna' : 'Começar'}
            </Link>
          </nav>
        </div>
      </header>

      <main>
        {/* Abertura */}
        <div className="relative">
          <NightSky />
          <div className="relative mx-auto grid w-full max-w-[1120px] gap-12 px-5 pt-12 pb-40 sm:px-8 sm:pt-20 sm:pb-44 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:items-center lg:gap-16">
            <div className="grid justify-items-start gap-6 animate-entra">
              {invite && (
                <p className="flex items-start gap-2.5 rounded-2xl border border-ouro/45 bg-[color-mix(in_srgb,var(--color-pedra)_90%,var(--color-ouro))] px-4 py-3 text-[14px] text-texto" role="status">
                  <Users size={18} className="mt-0.5 shrink-0 text-ouro" aria-hidden="true" />
                  <span>
                    <strong>Você recebeu um convite de amizade no Duna.</strong>{' '}
                    {onboarded ? 'Abra o Duna e responda na tela Amigos.' : 'Comece sua jornada (leva 1 minuto) e responda na tela Amigos.'}
                  </span>
                </p>
              )}
              <p className="inline-flex items-center gap-2 rounded-full border border-linha-forte bg-pedra/70 px-3 py-1 text-[12.5px] font-medium text-texto-2">
                <Sparkles size={14} className="text-ouro" aria-hidden="true" /> Grátis · sem anúncios · funciona offline
              </p>
              <h1 className="text-[42px] leading-[1.04] font-semibold tracking-[-0.035em] sm:text-[60px] lg:text-[68px]">
                Sua rotina vira uma{' '}
                <span className="bg-[linear-gradient(100deg,#f6d184_10%,#e9b85c_45%,#e7833f_95%)] bg-clip-text text-transparent">jornada</span>.
              </h1>
              <p className="max-w-[34rem] text-[17px] leading-relaxed text-texto-2 sm:text-[19px]">
                Rotina, agenda e notas num app só. Cada tarefa que você cumpre rende XP, sobe o seu nível e leva seu personagem mais longe pelo
                deserto.
              </p>
              <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
                <Link to={start.to} className={`${CTA.primary} h-13 rounded-2xl px-6 text-[16px]`}>
                  {start.label} <ArrowRight size={18} aria-hidden="true" />
                </Link>
                {!onboarded && (
                  <Link to="/conta" className={`${CTA.secondary} h-13 rounded-2xl px-6 text-[16px]`}>
                    Já tenho conta
                  </Link>
                )}
              </div>
              <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-texto-3">
                <span className="inline-flex items-center gap-1.5">
                  <Check size={14} className="text-oasis" aria-hidden="true" /> Começa em 1 minuto
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Check size={14} className="text-oasis" aria-hidden="true" /> Sem cadastro para testar
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Check size={14} className="text-oasis" aria-hidden="true" /> Celular e computador
                </span>
              </p>
            </div>
            <div className="mx-auto w-full max-w-[420px] lg:mr-0">
              <LandingDemo />
            </div>
          </div>
        </div>

        {/* Como funciona */}
        <Section className="!pt-4 sm:!pt-8">
          <Heading eyebrow="Como funciona" title="Três passos, todo dia" />
          <ol className="grid gap-4 md:grid-cols-3">
            {[
              {
                Icon: CalendarDays,
                title: 'Monte sua semana',
                text: 'Arraste tarefas numa grade por horário ou comece por um modelo pronto (estudos, trabalho, treino) e ajuste depois.',
              },
              {
                Icon: Check,
                title: 'Marque o que fez',
                text: 'Feita, parcial ou pulada com motivo. Cada tarefa rende XP pelo tempo e pela dificuldade.',
              },
              {
                Icon: Sparkles,
                title: 'Veja seu personagem evoluir',
                text: 'Suba de nível, ganhe Âmbar, compre itens na loja e avance pelo mapa do deserto.',
              },
            ].map(({ Icon, title, text }, i) => (
              <li key={title} className="card relative grid gap-3 p-5">
                <span className="font-game text-[44px] leading-none text-ouro/45" aria-hidden="true">
                  {i + 1}
                </span>
                <h3 className="flex items-center gap-2 text-[18px] font-semibold">
                  <Icon size={19} className="text-ouro" aria-hidden="true" /> {title}
                </h3>
                <p className="text-[14.5px] leading-relaxed text-texto-2">{text}</p>
              </li>
            ))}
          </ol>
        </Section>

        {/* Recursos */}
        <Section>
          <Heading
            eyebrow="Tudo num lugar só"
            title="O que o seu dia precisa, sem trocar de app"
            text="O Duna junta a rotina por horário, a agenda de provas e prazos, os hábitos e as notas. E transforma tudo isso em progresso que dá para ver."
          />
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            <FeatureCard Icon={CalendarDays} title="Rotina por horário" text="Uma grade semanal estilo calendário. Arraste, mude a duração e copie um dia para outro.">
              <RoutineMini />
            </FeatureCard>
            <FeatureCard Icon={Swords} title="Agenda com chefões" text="Provas e projetos com etapas viram chefões com barra de vida. Os mais urgentes aparecem primeiro.">
              <BossMini />
            </FeatureCard>
            <FeatureCard Icon={Target} title="Missões do dia" text="Três desafios novos por dia, sorteados entre o que dá para fazer hoje. Cada um rende Âmbar.">
              <MissionsMini />
            </FeatureCard>
            <FeatureCard Icon={Repeat} title="Hábitos" text="Beber água, ler, alongar: coisas sem horário, com meta de vezes por dia e sequência própria.">
              <HabitsMini />
            </FeatureCard>
            <FeatureCard Icon={Timer} title="Modo foco" text="Ciclos de foco e pausa ligados à tarefa de agora, com a tela limpa e sempre acesa.">
              <FocusMini />
            </FeatureCard>
            <FeatureCard Icon={Bell} title="Lembretes no celular" text="Aviso antes de cada tarefa, resumo do dia de manhã e um toque à noite se a sequência estiver em risco.">
              <ReminderMini />
            </FeatureCard>
          </div>
          <ul className="mt-6 flex flex-wrap gap-2" aria-label="E também">
            {[
              [NotebookPen, 'Notas com cor, etiqueta e checklist'],
              [CalendarRange, 'Calendário do mês'],
              [FileDown, 'Exporta para o Google Agenda'],
              [Percent, 'Estatísticas da semana e do mês'],
              [Users, 'Ranking e desafios com amigos'],
              [WifiOff, 'Funciona sem internet'],
            ].map(([Icon, label]) => {
              const I = Icon as LucideIcon;
              return (
                <li key={label as string} className="inline-flex items-center gap-2 rounded-full border border-linha bg-pedra px-3.5 py-2 text-[13.5px] text-texto-2">
                  <I size={15} className="text-ouro" aria-hidden="true" />
                  {label as string}
                </li>
              );
            })}
          </ul>
        </Section>

        {/* O jogo */}
        <div className="border-y border-linha/70 bg-[linear-gradient(180deg,#121520,#0f1117)]">
          <Section>
            <Heading
              eyebrow="O jogo"
              title="Um jogo em que a fase é o seu dia"
              text="Seu personagem em pixel art cresce com você. Os títulos vão de Viajante a Lenda das Dunas, e o Âmbar que você ganha compra chapéus, companheiros e cenários."
            />
            <ul className="grid gap-4 sm:grid-cols-3">
              {SHOWCASE.map((c) => (
                <li key={c.level} className="card overflow-hidden">
                  <PixelAvatar look={c.look} variant="scene" className="block w-full" />
                  <div className="grid gap-1 p-4">
                    <p className="flex items-baseline gap-2">
                      <span className="font-game text-[17px] text-crepusculo">NÍVEL {c.level}</span>
                      <span className="text-[14px] text-texto-2">{c.rank}</span>
                    </p>
                    <p className="text-[13px] text-texto-3">{c.items}</p>
                  </div>
                </li>
              ))}
            </ul>

            <div className="mt-14 grid gap-5">
              <div className="grid gap-2">
                <h3 className="text-[22px] font-semibold">Uma jornada com 10 marcos</h3>
                <p className="max-w-[40rem] text-[15px] text-texto-2">
                  Do Acampamento ao Coração das dunas: cada nível te leva mais longe no mapa. A Tâmara, a raposinha do deserto, vai junto e comenta o
                  seu dia.
                </p>
              </div>
              <ol className="no-scrollbar -mx-5 flex snap-x gap-3 overflow-x-auto px-5 pb-2 sm:mx-0 sm:grid sm:grid-cols-5 sm:overflow-visible sm:px-0">
                {LANDMARKS.map((l, i) => (
                  <li key={l.art} className="card grid w-[150px] shrink-0 snap-start gap-2 p-3 sm:w-auto">
                    <div className="grid h-[64px] place-items-center rounded-xl bg-pedra-2">
                      <LandmarkArt art={l.art} className="h-[48px] w-[77px]" />
                    </div>
                    <p className="text-[13.5px] leading-tight font-semibold">{l.name}</p>
                    <p className="text-[12px] text-texto-3">
                      {i === 0 ? 'Começo' : `Nível ${l.level}`}
                    </p>
                  </li>
                ))}
              </ol>
              <ul className="flex flex-wrap gap-2 text-[13.5px]">
                {['6 títulos', '28 conquistas', 'Loja com 14 itens', 'Recompensas que você mesmo cria', 'Escudos para a sequência'].map((t) => (
                  <li key={t} className="rounded-full border border-crepusculo/40 bg-crepusculo/10 px-3.5 py-1.5 text-crepusculo-claro">
                    {t}
                  </li>
                ))}
              </ul>
            </div>
          </Section>
        </div>

        {/* Sem culpa */}
        <Section>
          <div className="grid gap-10 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:items-center">
            <div>
              <Heading
                eyebrow="Do seu lado"
                title="Feito para te puxar para cima, não para te cobrar"
                text="Muito app de hábito pune quando a vida acontece. O Duna foi pensado para o contrário: constância sem culpa."
              />
              <div className="flex items-end gap-3">
                <Mascot mood="feliz" className="size-20 shrink-0" />
                <p className="mb-3 rounded-2xl rounded-bl-[4px] border border-linha bg-pedra-2 px-4 py-2.5 text-[15px]">
                  Hoje não deu tudo, e tudo bem. Amanhã a gente recomeça.
                </p>
              </div>
            </div>
            <ul className="grid gap-3 sm:grid-cols-2">
              {[
                [ShieldCheck, 'Ninguém perde XP', 'Desmarcou sem querer? Só volta o que aquela tarefa deu. Não existe castigo.'],
                [Percent, '70% já é um bom dia', 'A sequência conta os dias com 70% da rotina. Ninguém precisa ser perfeito.'],
                [Coffee, 'Pulou com motivo? Tudo bem', 'Ficou doente ou teve um imprevisto: marque como pulada com motivo e a sequência segue.'],
                [Flame, 'Escudos para os dias difíceis', 'Guarde até 2 escudos com Âmbar. Eles seguram a sequência quando o dia não rende.'],
              ].map(([Icon, title, text]) => {
                const I = Icon as LucideIcon;
                return (
                  <li key={title as string} className="card grid gap-2 p-5">
                    <I size={22} className="text-oasis" aria-hidden="true" />
                    <h3 className="text-[16.5px] font-semibold">{title as string}</h3>
                    <p className="text-[14px] leading-relaxed text-texto-2">{text as string}</p>
                  </li>
                );
              })}
            </ul>
          </div>
        </Section>

        {/* Plataforma e privacidade */}
        <Section className="!pt-0">
          <Heading eyebrow="Em qualquer lugar" title="Do seu jeito, em qualquer aparelho" />
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              [Smartphone, 'Instala como app', 'No celular e no computador, direto do navegador. Sem loja e sem download pesado.'],
              [WifiOff, 'Funciona sem internet', 'Marque tarefas no ônibus ou no avião. Tudo sincroniza quando a conexão volta.'],
              [Cloud, 'Conta só se quiser', 'Use só no aparelho ou crie uma conta grátis (e-mail ou Google) para usar em vários.'],
              [Lock, 'Seus dados são seus', 'Sem anúncios e sem rastreadores. Baixe um backup ou exclua tudo quando quiser.'],
            ].map(([Icon, title, text]) => {
              const I = Icon as LucideIcon;
              return (
                <li key={title as string} className="grid content-start gap-2">
                  <span className="grid size-11 place-items-center rounded-xl border border-linha bg-pedra text-ouro">
                    <I size={20} aria-hidden="true" />
                  </span>
                  <h3 className="mt-1 text-[16.5px] font-semibold">{title as string}</h3>
                  <p className="text-[14px] leading-relaxed text-texto-2">{text as string}</p>
                </li>
              );
            })}
          </ul>
        </Section>

        {/* Perguntas */}
        <Section className="!pt-0">
          <Heading eyebrow="Perguntas" title="Perguntas frequentes" />
          <div className="grid gap-2.5">
            {FAQ.map(({ q, a }) => (
              <details key={q} className="card group p-0 [&_summary::-webkit-details-marker]:hidden">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-[16px] font-medium">
                  {q}
                  <ChevronDown size={18} className="shrink-0 text-texto-3 transition-transform group-open:rotate-180" aria-hidden="true" />
                </summary>
                <p className="px-5 pb-5 text-[15px] leading-relaxed text-texto-2">{a}</p>
              </details>
            ))}
          </div>
        </Section>

        {/* Chamada final */}
        <Section className="!pt-0">
          <div className="relative overflow-hidden rounded-[28px] border border-ouro/30 bg-[radial-gradient(ellipse_at_50%_0%,rgba(233,184,92,0.16),transparent_60%),linear-gradient(180deg,#171b27,#12151f)] px-6 py-12 text-center sm:px-12 sm:py-16">
            <div className="mx-auto mb-6 flex items-end justify-center gap-1">
              <PixelAvatar
                look={{ skin: 1, hairStyle: 'curto', hairColor: 1, tunic: 2, scarf: 0, hat: null, accessory: null, pet: null, scene: null }}
                variant="full"
                className="h-[104px] w-[80px] sm:h-[132px] sm:w-[100px]"
              />
              <LandmarkArt art="acampamento" className="h-[66px] w-[106px] sm:h-[84px] sm:w-[134px]" />
              <Mascot mood="feliz" className="size-14 sm:size-[72px]" />
            </div>
            <h2 className="mx-auto max-w-[18ch] text-[32px] leading-[1.1] font-semibold tracking-[-0.02em] sm:text-[44px]">
              Sua jornada começa no Acampamento.
            </h2>
            <p className="mx-auto mt-4 max-w-[34rem] text-[16px] text-texto-2 sm:text-[17px]">
              Monte sua rotina em 1 minuto e comece a ganhar XP hoje mesmo.
            </p>
            <Link to={start.to} className={`${CTA.primary} mt-8 h-13 rounded-2xl px-7 text-[16px]`}>
              {onboarded ? 'Abrir o Duna' : 'Começar agora, é grátis'} <ArrowRight size={18} aria-hidden="true" />
            </Link>
          </div>
        </Section>
      </main>

      <footer className="border-t border-linha/70">
        <div className="mx-auto flex w-full max-w-[1120px] flex-col gap-6 px-5 py-10 pb-[calc(40px+env(safe-area-inset-bottom))] sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <div className="grid gap-2">
            <span className="inline-flex items-center gap-2.5">
              <LogoMark size={28} />
              <Wordmark className="text-[22px] leading-none" />
            </span>
            <p className="text-[13.5px] text-texto-3">Rotina, agenda e notas com cara de jogo.</p>
          </div>
          <nav className="flex flex-wrap gap-x-6 gap-y-2 text-[14px] text-texto-2" aria-label="Rodapé">
            <a href={PRIVACY_URL} className="hover:text-texto">
              Política de privacidade
            </a>
            <a href={TERMS_URL} className="hover:text-texto">
              Termos de uso
            </a>
            <a href={`mailto:${CONTACT}`} className="hover:text-texto">
              Contato
            </a>
            <span className="text-texto-3">© 2026 Duna</span>
          </nav>
        </div>
      </footer>
    </div>
  );
}
