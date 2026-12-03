import { Check, Gem, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { TaskIcon } from '../../components/icons';
import { ProgressBar } from '../../components/ui/controls';
import { useXpFloats, XpFloats } from '../../components/ui/feedback';
import { colorHex } from '../../domain/constants';
import { DAY_BONUS, LEVEL_UP_AMBER, levelProgress, rankFor, taskXp } from '../../domain/game';
import type { MascotMood } from '../../domain/mascot';
import type { Difficulty, TaskColorId } from '../../domain/types';
import { Mascot } from '../../game/Mascot';
import { cssVars } from '../../lib/style';

/* Um "Hoje" de mentira para a pessoa sentir o jogo antes de começar. Nada é salvo. */

interface DemoTask {
  id: string;
  title: string;
  icon: string;
  color: TaskColorId;
  time: string;
  minutes: number;
  difficulty: Difficulty;
}

const TASKS: DemoTask[] = [
  { id: 'correr', title: 'Correr', icon: 'footprints', color: 'palmeira', time: '07:00–07:30', minutes: 30, difficulty: 'normal' },
  { id: 'ingles', title: 'Estudar inglês', icon: 'book-open', color: 'ceu', time: '08:00–09:00', minutes: 60, difficulty: 'normal' },
  { id: 'projeto', title: 'Projeto pessoal', icon: 'brain', color: 'crepusculo', time: '19:00–20:30', minutes: 90, difficulty: 'dificil' },
];

/** XP inicial escolhido para o nível subir junto com o dia perfeito. */
const START_XP = 5;

const nf = new Intl.NumberFormat('pt-BR');

function say(done: number): { mood: MascotMood; text: string } {
  if (done === 0) return { mood: 'feliz', text: 'Oi! Eu sou a Tâmara. Toque numa tarefa para marcar como feita.' };
  if (done === 1) return { mood: 'feliz', text: 'Isso! Cada tarefa rende XP pelo tempo e pela dificuldade.' };
  if (done === 2) return { mood: 'foco', text: 'Falta uma para o dia perfeito. Bora?' };
  return { mood: 'festa', text: `Dia perfeito! +${DAY_BONUS.xp} XP de bônus, e você subiu de nível.` };
}

function DemoRow({ task, done, onToggle }: { task: DemoTask; done: boolean; onToggle: (xp: number) => void }) {
  const { floats, spawn } = useXpFloats();
  const hex = colorHex(task.color);
  const xp = taskXp(task.minutes, task.difficulty);
  return (
    <li className="relative">
      <div className="flex items-center gap-3 rounded-2xl border border-linha bg-pedra py-2 pr-3 pl-2.5" style={cssVars({ '--c': hex })}>
        <button
          type="button"
          role="checkbox"
          aria-checked={done}
          aria-label={`Concluir ${task.title}`}
          onClick={() => {
            const delta = done ? -xp : xp;
            spawn(delta);
            onToggle(delta);
          }}
          className="grid size-8 shrink-0 place-items-center rounded-[10px] border-2 border-[var(--c)] transition-colors hover:bg-[color-mix(in_srgb,var(--c)_18%,transparent)]"
          style={done ? { background: hex } : undefined}
        >
          {done && <Check size={17} strokeWidth={3} className="text-tinta" aria-hidden="true" />}
        </button>
        <div className="min-w-0 flex-1">
          <p className={`flex items-center gap-1.5 text-[15px] font-medium ${done ? 'text-texto-2 line-through decoration-texto-3' : ''}`}>
            <TaskIcon id={task.icon} size={14} className="shrink-0 text-[var(--c)]" />
            <span className="truncate">{task.title}</span>
          </p>
          <p className="text-[12.5px] text-texto-3 tabular-nums">{task.time}</p>
        </div>
        <span className="font-game text-[13px] text-crepusculo">+{xp} XP</span>
      </div>
      <XpFloats floats={floats} />
    </li>
  );
}

export function LandingDemo() {
  const [done, setDone] = useState<Record<string, boolean>>({});
  const [xp, setXp] = useState(START_XP);
  const count = TASKS.filter((t) => done[t.id]).length;
  const perfect = count === TASKS.length;
  const total = xp + (perfect ? DAY_BONUS.xp : 0);
  const progress = levelProgress(total);
  const leveled = progress.level > levelProgress(START_XP).level;
  const line = say(count);

  return (
    <div className="relative">
      <div className="card grid gap-3 p-4 shadow-[0_30px_80px_-30px_rgba(0,0,0,0.8)] sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <p className="eyebrow text-ouro">Experimente</p>
          {count > 0 && (
            <button
              type="button"
              onClick={() => {
                setDone({});
                setXp(START_XP);
              }}
              className="inline-flex items-center gap-1 text-[12.5px] text-texto-3 hover:text-texto"
            >
              <RotateCcw size={13} aria-hidden="true" /> Recomeçar
            </button>
          )}
        </div>

        <div className="flex items-end gap-2">
          <Mascot mood={line.mood} className="-mb-1 size-[56px] shrink-0" />
          <p
            className="mb-2 min-w-0 flex-1 rounded-2xl rounded-bl-[4px] border border-linha bg-pedra-2 px-3 py-2 text-[14px] leading-snug"
            aria-live="polite"
          >
            {line.text}
          </p>
        </div>

        <div className="grid gap-2">
          <div className="flex flex-wrap items-baseline gap-x-2">
            <span className={`font-game text-[19px] leading-none text-crepusculo ${leveled ? 'animate-entra' : ''}`} key={progress.level}>
              NÍVEL {progress.level}
            </span>
            <span className="text-[13.5px] text-texto-2">{rankFor(progress.level).name}</span>
            <span className="ml-auto font-game text-[12.5px] text-texto-2">
              {nf.format(progress.intoLevel)} / {nf.format(progress.levelSize)} XP
            </span>
          </div>
          <ProgressBar
            value={progress.pct}
            className="h-2.5"
            color="linear-gradient(90deg, var(--color-crepusculo), var(--color-crepusculo-claro))"
            label="Progresso até o próximo nível"
          />
        </div>

        <ul className="grid gap-2">
          {TASKS.map((t) => (
            <DemoRow
              key={t.id}
              task={t}
              done={Boolean(done[t.id])}
              onToggle={(delta) => {
                setDone((d) => ({ ...d, [t.id]: !d[t.id] }));
                setXp((x) => x + delta);
              }}
            />
          ))}
        </ul>

        {leveled ? (
          <p className="flex items-center justify-center gap-2 rounded-xl border border-ouro/40 bg-ouro/10 px-3 py-2 text-[13.5px] font-semibold text-ouro animate-entra">
            <Gem size={15} aria-hidden="true" /> Subiu para o nível {progress.level}: +{LEVEL_UP_AMBER} Âmbar para gastar na loja
          </p>
        ) : (
          <p className="text-center text-[12px] text-texto-3">Demonstração: nada aqui é salvo.</p>
        )}
      </div>
    </div>
  );
}
