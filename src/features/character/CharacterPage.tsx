import { Flame, Gem, Lock, Settings, Trophy } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Page } from '../../components/layout/AppShell';
import { Button } from '../../components/ui/Button';
import { Field, ProgressBar } from '../../components/ui/controls';
import { Sheet } from '../../components/ui/Sheet';
import { ATTRIBUTES, CATEGORIES, NAME_MAX, type Attribute } from '../../domain/constants';
import { nextRank, RANKS } from '../../domain/game';
import type { CharacterLook } from '../../domain/types';
import { PixelAvatar } from '../../game/PixelAvatar';
import { formatShortDate } from '../../lib/dates';
import { updateCharacter } from '../../store/actions';
import { useStreak, useTotals } from '../../store/hooks';
import { useData } from '../../store/store';
import { CharacterCustomizer } from './CharacterCustomizer';

const nf = new Intl.NumberFormat('pt-BR');

function AppearanceSheet({ onClose }: { onClose: () => void }) {
  const character = useData((d) => d.character);
  const [name, setName] = useState(character.name);
  const [look, setLook] = useState<CharacterLook>(character.look);
  const save = () => {
    updateCharacter({ name, look });
    onClose();
  };
  return (
    <Sheet
      open
      onClose={onClose}
      title="Aparência"
      footer={
        <>
          <div className="flex-1" />
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={save} disabled={!name.trim()}>
            Salvar
          </Button>
        </>
      }
    >
      <div className="grid gap-5 sm:grid-cols-[180px_1fr] sm:items-start">
        <div className="overflow-hidden rounded-2xl border border-linha">
          <PixelAvatar look={look} variant="scene" className="block w-full" label="Prévia" />
        </div>
        <div className="grid gap-4">
          <Field label="Nome" htmlFor="pers-nome">
            <input id="pers-nome" className="field" value={name} maxLength={NAME_MAX} required onChange={(e) => setName(e.target.value)} />
          </Field>
          <CharacterCustomizer look={look} onChange={setLook} />
        </div>
      </div>
    </Sheet>
  );
}

export function CharacterPage() {
  const character = useData((d) => d.character);
  const ledger = useData((d) => d.ledger);
  const logs = useData((d) => d.logs);
  const totals = useTotals();
  const streak = useStreak();
  const [editing, setEditing] = useState(false);
  const upcoming = nextRank(totals.level);

  const attributes = useMemo(() => {
    const byAttr = new Map<Attribute, number>(ATTRIBUTES.map((a) => [a, 0]));
    for (const e of Object.values(ledger)) {
      if (e.deletedAt || !e.category) continue;
      const attr = CATEGORIES.find((c) => c.id === e.category)?.attribute;
      if (attr) byAttr.set(attr, (byAttr.get(attr) ?? 0) + e.xp);
    }
    return ATTRIBUTES.map((a) => ({ name: a, xp: byAttr.get(a) ?? 0 }));
  }, [ledger]);
  const maxAttr = Math.max(1, ...attributes.map((a) => a.xp));

  const doneCount = useMemo(() => Object.values(logs).filter((l) => !l.deletedAt && l.status === 'done').length, [logs]);
  const history = useMemo(
    () =>
      Object.values(ledger)
        .filter((e) => !e.deletedAt)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, 25),
    [ledger],
  );

  return (
    <Page
      title={character.name}
      subtitle="Personagem"
      actions={
        <Link
          to="/configuracoes"
          className="inline-flex h-11 items-center gap-2 rounded-xl px-3 text-[14px] text-texto-2 hover:bg-pedra-2 hover:text-texto lg:hidden"
        >
          <Settings size={17} aria-hidden="true" /> Configurações
        </Link>
      }
    >
      <div className="grid grid-cols-1 gap-4 md:grid-cols-[minmax(0,340px)_minmax(0,1fr)] md:items-start">
        <section className="card min-w-0 overflow-hidden">
          <PixelAvatar look={character.look} variant="scene" className="block w-full" label={`${character.name} no deserto`} />
          <div className="grid gap-3 p-4">
            <div className="flex flex-wrap items-baseline gap-x-2">
              <span className="font-game text-[24px] leading-none text-crepusculo">NÍVEL {totals.level}</span>
              <span className="text-texto-2">{totals.rank.name}</span>
            </div>
            <ProgressBar
              value={totals.progress.pct}
              className="h-2.5"
              color="linear-gradient(90deg, var(--color-crepusculo), var(--color-crepusculo-claro))"
              label="Progresso do nível"
            />
            <p className="text-[13px] text-texto-2">
              Faltam <span className="font-game text-crepusculo">{nf.format(totals.progress.toNext)} XP</span> para o nível {totals.level + 1}.
              {upcoming && ` Próximo título: ${upcoming.name}, no nível ${upcoming.min}.`}
            </p>
            <Button onClick={() => setEditing(true)}>Editar aparência</Button>
          </div>
        </section>

        <div className="grid min-w-0 grid-cols-1 gap-4">
          <section className="grid grid-cols-2 gap-3 sm:grid-cols-4" aria-label="Números">
            {[
              { icon: <Flame size={17} className="text-poente" />, label: 'Sequência', value: `${streak.current} ${streak.current === 1 ? 'dia' : 'dias'}` },
              { icon: <Trophy size={17} className="text-ouro" />, label: 'Melhor sequência', value: `${streak.best} ${streak.best === 1 ? 'dia' : 'dias'}` },
              { icon: <Gem size={17} className="text-ouro" />, label: 'Âmbar', value: nf.format(totals.amber) },
              { icon: <span className="font-game text-[13px] text-crepusculo">XP</span>, label: 'XP total', value: nf.format(totals.xp) },
            ].map((s) => (
              <div key={s.label} className="card grid gap-1 p-3">
                <span className="flex items-center gap-1.5 text-[12px] text-texto-3">
                  {s.icon}
                  {s.label}
                </span>
                <span className="font-game text-[20px]">{s.value}</span>
              </div>
            ))}
          </section>

          <section className="card grid gap-3 p-4" aria-labelledby="attr-titulo">
            <div className="flex items-baseline justify-between gap-3">
              <h2 id="attr-titulo" className="text-[15px] font-semibold">
                Atributos
              </h2>
              <span className="text-[12.5px] text-texto-3">{doneCount} tarefas concluídas</span>
            </div>
            <p className="text-[13px] text-texto-3">Cada categoria de tarefa alimenta um atributo. Mostra se a vida está equilibrada.</p>
            <ul className="grid gap-2.5">
              {attributes.map((a) => (
                <li key={a.name} className="grid grid-cols-[88px_1fr_56px] items-center gap-3 text-[13.5px]">
                  <span>{a.name}</span>
                  <ProgressBar value={a.xp / maxAttr} color="var(--color-ouro)" className="h-2" />
                  <span className="text-right font-game text-[12.5px] text-texto-2">{nf.format(a.xp)}</span>
                </li>
              ))}
            </ul>
          </section>

          <section className="card grid gap-3 p-4" aria-labelledby="titulos">
            <h2 id="titulos" className="text-[15px] font-semibold">
              Títulos
            </h2>
            <ol className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {RANKS.map((r) => {
                const unlocked = totals.level >= r.min;
                const isCurrent = totals.rank.name === r.name;
                return (
                  <li
                    key={r.name}
                    className={`grid gap-0.5 rounded-xl border p-2.5 ${
                      isCurrent ? 'border-crepusculo/60 bg-crepusculo/10' : 'border-linha bg-pedra-2'
                    } ${unlocked ? '' : 'opacity-60'}`}
                  >
                    <span className="flex items-center gap-1 font-game text-[12px] text-texto-3">
                      {!unlocked && <Lock size={11} aria-label="Bloqueado" />}
                      Nível {r.min}+
                    </span>
                    <span className="text-[13.5px] font-medium">{r.name}</span>
                  </li>
                );
              })}
            </ol>
          </section>

          <section className="card grid gap-2 p-4" aria-labelledby="extrato">
            <h2 id="extrato" className="text-[15px] font-semibold">
              Extrato
            </h2>
            {history.length ? (
              <ul className="grid">
                {history.map((e) => (
                  <li key={e.id} className="flex items-center gap-3 border-t border-linha py-2 text-[13.5px] first:border-t-0">
                    <span className="w-12 shrink-0 text-[12px] text-texto-3">{formatShortDate(e.date)}</span>
                    <span className="min-w-0 flex-1 truncate">{e.label}</span>
                    <span className="font-game text-[13px] text-crepusculo">+{e.xp} XP</span>
                    {e.amber > 0 && <span className="w-14 text-right text-[12.5px] text-ouro">+{e.amber} ◆</span>}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[13.5px] text-texto-3">Conclua tarefas para ver seu XP aparecer aqui.</p>
            )}
          </section>
        </div>
      </div>

      {editing && <AppearanceSheet onClose={() => setEditing(false)} />}
    </Page>
  );
}
