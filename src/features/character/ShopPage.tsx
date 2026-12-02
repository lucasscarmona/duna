import { Check, Gem, Lock, Pencil, Plus, Shield, ShieldCheck } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Page } from '../../components/layout/AppShell';
import { Button, IconButton } from '../../components/ui/Button';
import { Field, FieldGroup } from '../../components/ui/controls';
import { Sheet } from '../../components/ui/Sheet';
import {
  clampRewardPrice,
  REWARD_EMOJIS,
  REWARD_PRICE_MAX,
  REWARD_PRICE_MIN,
  REWARD_SUGGESTIONS,
  REWARD_TITLE_MAX,
  SHIELD_MAX,
  SHIELD_PRICE,
  SHOP_ITEMS,
  SHOP_SLOTS,
  type ShopItem,
  type ShopSlot,
} from '../../domain/shop';
import type { CharacterLook, Reward } from '../../domain/types';
import { PixelAvatar } from '../../game/PixelAvatar';
import { sceneTheme } from '../../game/sprites';
import { addDays, formatShortDate } from '../../lib/dates';
import {
  buyItem,
  buyShield,
  deleteReward,
  equipItem,
  redeemReward,
  restoreReward,
  saveReward,
  undoSpend,
  type ShopResult,
} from '../../store/actions';
import { useCharacterLook, useOwnedItems, useRewards, useStreak, useToday, useTotals } from '../../store/hooks';
import { useData } from '../../store/store';
import { toast } from '../../store/toasts';
import { CharacterTabs } from './CharacterTabs';

const nf = new Intl.NumberFormat('pt-BR');

function Price({ value, className = '' }: { value: number; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1 font-game ${className}`}>
      <Gem size={13} aria-hidden="true" />
      {nf.format(value)}
      <span className="sr-only"> Âmbar</span>
    </span>
  );
}

function failed(result: ShopResult): result is { ok: false; message: string } {
  if (result.ok) return false;
  toast(result.message, { tone: 'error' });
  return true;
}

/* ------------------------------------------------------------------ */
/* Saldo                                                               */
/* ------------------------------------------------------------------ */

function Balance() {
  const { amber } = useTotals();
  return (
    <section className="card grid gap-3 p-4" aria-label="Seu saldo">
      <div className="flex items-center gap-4">
        <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-ouro/12 text-ouro">
          <Gem size={24} aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[13px] text-texto-3">Seu saldo</p>
          <p className="text-[28px] leading-tight font-semibold text-ouro">{nf.format(amber)} Âmbar</p>
        </div>
      </div>
      <p className="text-[13px] text-texto-2">Você ganha Âmbar concluindo tarefas, subindo de nível e desbloqueando conquistas.</p>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Escudos                                                             */
/* ------------------------------------------------------------------ */

function ShieldsCard() {
  const streak = useStreak();
  const today = useToday();
  const { amber } = useTotals();
  const yesterday = addDays(today, -1);
  const holding = streak.protectedDays.includes(yesterday);
  const past = streak.protectedDays.filter((d) => d < yesterday).slice(-3).reverse();
  const full = streak.shieldsLeft >= SHIELD_MAX;
  const short = SHIELD_PRICE - amber;

  const buy = () => {
    const r = buyShield();
    if (failed(r)) return;
    toast('Escudo guardado. Sua sequência está mais protegida.', {
      tone: 'xp',
      action: { label: 'Desfazer', run: () => undoSpend('escudo', r.sourceId) },
    });
  };

  return (
    <section className="card grid gap-3 p-4" aria-labelledby="escudos-titulo">
      <div className="flex items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-oasis/15 text-oasis">
          <Shield size={22} aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="escudos-titulo" className="text-[16px] font-semibold">
            Escudos da sequência
          </h2>
          <p className="text-[13.5px] text-texto-2">
            Se um dia ficar abaixo de 70% da rotina, um escudo segura sua sequência. Dá para guardar até {SHIELD_MAX}.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex gap-1.5" role="img" aria-label={`${streak.shieldsLeft} de ${SHIELD_MAX} escudos guardados`}>
          {Array.from({ length: SHIELD_MAX }, (_, i) => (
            <span
              key={i}
              className={`grid size-10 place-items-center rounded-xl border ${
                i < streak.shieldsLeft ? 'border-oasis/50 bg-oasis/15 text-oasis' : 'border-dashed border-linha-forte text-texto-3'
              }`}
            >
              {i < streak.shieldsLeft ? <ShieldCheck size={20} /> : <Shield size={18} />}
            </span>
          ))}
        </div>
        <p className="min-w-[10ch] flex-1 text-[13.5px] text-texto-2">
          {streak.shieldsLeft} de {SHIELD_MAX} guardados
        </p>
        <Button variant="primary" onClick={buy} disabled={full || short > 0}>
          Comprar <Price value={SHIELD_PRICE} />
        </Button>
      </div>
      {(full || short > 0) && (
        <p className="text-[12.5px] text-texto-3">
          {full ? 'Você já tem o máximo de escudos.' : `Faltam ${nf.format(short)} Âmbar para o próximo escudo.`}
        </p>
      )}

      {holding && (
        <p className="rounded-xl border border-oasis/35 bg-oasis/10 p-3 text-[13px] text-texto-2">
          <strong className="text-texto">Ontem ficou abaixo de 70%</strong> e um escudo está segurando sua sequência. Se você marcar as
          tarefas de ontem até o fim de hoje, o escudo volta.
        </p>
      )}
      {past.length > 0 && (
        <p className="text-[12.5px] text-texto-3">Protegeram sua sequência em: {past.map(formatShortDate).join(', ')}.</p>
      )}
      <p className="text-[12.5px] text-texto-3">
        Um escudo vale para dias que ainda não fecharam quando você o compra. Se faltarem escudos para cobrir todos os dias de
        uma pausa, a sequência recomeça e os escudos continuam guardados.
      </p>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Recompensas pessoais                                                */
/* ------------------------------------------------------------------ */

interface RewardDraft {
  title: string;
  emoji: string;
  price: string;
}

function RewardSheet({ reward, onClose }: { reward: Reward | null; onClose: () => void }) {
  const [draft, setDraft] = useState<RewardDraft>(() =>
    reward ? { title: reward.title, emoji: reward.emoji, price: String(reward.price) } : { title: '', emoji: REWARD_EMOJIS[0], price: '80' },
  );
  const price = Number(draft.price);
  const priceOk = draft.price.trim() !== '' && Number.isFinite(price) && price >= REWARD_PRICE_MIN && price <= REWARD_PRICE_MAX;
  const canSave = draft.title.trim().length > 0 && priceOk;

  const save = () => {
    if (!canSave) return;
    saveReward(reward?.id ?? null, { title: draft.title, emoji: draft.emoji, price: clampRewardPrice(price) });
    onClose();
  };
  const remove = () => {
    if (!reward) return;
    deleteReward(reward.id);
    onClose();
    toast('Recompensa excluída.', { action: { label: 'Desfazer', run: () => restoreReward(reward.id) } });
  };

  return (
    <Sheet
      open
      onClose={onClose}
      title={reward ? 'Editar recompensa' : 'Nova recompensa'}
      footer={
        <>
          {reward && (
            <Button variant="danger" onClick={remove}>
              Excluir
            </Button>
          )}
          <div className="flex-1" />
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={save} disabled={!canSave}>
            Salvar
          </Button>
        </>
      }
    >
      <form
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <Field label="O que você vai ganhar" htmlFor="recompensa-nome" hint="Ex.: 1 episódio de série, um doce, uma hora de videogame.">
          <input
            id="recompensa-nome"
            className="field"
            value={draft.title}
            maxLength={REWARD_TITLE_MAX}
            required
            autoFocus={!reward}
            onChange={(e) => setDraft({ ...draft, title: e.target.value })}
          />
        </Field>
        <FieldGroup label="Ícone">
          <div role="radiogroup" aria-label="Ícone" className="flex flex-wrap gap-1.5">
            {REWARD_EMOJIS.map((e) => (
              <button
                key={e}
                type="button"
                role="radio"
                aria-checked={draft.emoji === e}
                onClick={() => setDraft({ ...draft, emoji: e })}
                className={`grid size-10 place-items-center rounded-xl border text-[20px] transition-colors ${
                  draft.emoji === e ? 'border-ouro bg-ouro/12' : 'border-linha bg-pedra-2 hover:border-linha-forte'
                }`}
              >
                {e}
              </button>
            ))}
          </div>
        </FieldGroup>
        <Field
          label="Preço em Âmbar"
          htmlFor="recompensa-preco"
          hint={`Entre ${REWARD_PRICE_MIN} e ${nf.format(REWARD_PRICE_MAX)}. Para ter uma ideia: um dia de rotina cheio rende uns 30 a 40 Âmbar.`}
        >
          <input
            id="recompensa-preco"
            className="field w-40"
            type="number"
            inputMode="numeric"
            min={REWARD_PRICE_MIN}
            max={REWARD_PRICE_MAX}
            step={5}
            value={draft.price}
            required
            aria-invalid={!priceOk}
            onChange={(e) => setDraft({ ...draft, price: e.target.value })}
          />
        </Field>
        <button type="submit" hidden />
      </form>
    </Sheet>
  );
}

function RewardsSection() {
  const rewards = useRewards();
  const { amber } = useTotals();
  const ledger = useData((d) => d.ledger);
  const [editing, setEditing] = useState<Reward | 'new' | null>(null);

  const recent = useMemo(
    () =>
      Object.values(ledger)
        .filter((e) => !e.deletedAt && e.source === 'recompensa')
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, 5),
    [ledger],
  );

  const redeem = (r: Reward) => {
    const res = redeemReward(r.id);
    if (failed(res)) return;
    toast(`Aproveite! ${r.emoji} ${r.title}`, {
      tone: 'xp',
      duration: 6000,
      action: { label: 'Desfazer', run: () => undoSpend('recompensa', res.sourceId) },
    });
  };

  return (
    <section className="grid gap-3" aria-labelledby="recompensas-titulo">
      <div className="flex flex-wrap items-end justify-between gap-3 px-1">
        <div>
          <h2 id="recompensas-titulo" className="text-[17px] font-semibold">
            Recompensas pessoais
          </h2>
          <p className="text-[13.5px] text-texto-2">Você escolhe o prêmio e o preço. Resgatou? Aproveite sem culpa.</p>
        </div>
        <Button icon={<Plus size={16} />} onClick={() => setEditing('new')}>
          Nova recompensa
        </Button>
      </div>

      {rewards.length ? (
        <ul className="grid gap-2 sm:grid-cols-2">
          {rewards.map((r) => (
            <li key={r.id} className="card flex items-center gap-3 p-3">
              <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-pedra-2 text-[22px]" aria-hidden="true">
                {r.emoji}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[14.5px] font-medium">{r.title}</p>
                <Price value={r.price} className="text-[13px] text-ouro" />
              </div>
              <IconButton label={`Editar ${r.title}`} size="sm" onClick={() => setEditing(r)}>
                <Pencil size={16} />
              </IconButton>
              <Button size="sm" variant={amber >= r.price ? 'primary' : 'secondary'} disabled={amber < r.price} onClick={() => redeem(r)}>
                Resgatar
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <div className="card grid gap-3 p-4">
          <p className="text-[14px] text-texto-2">Crie prêmios para você mesmo. Algumas ideias para começar:</p>
          <ul className="flex flex-wrap gap-2">
            {REWARD_SUGGESTIONS.map((s) => (
              <li key={s.title}>
                <button
                  type="button"
                  onClick={() => saveReward(null, s)}
                  className="flex items-center gap-2 rounded-xl border border-linha bg-pedra-2 px-3 py-2 text-[13.5px] hover:border-linha-forte"
                >
                  <span aria-hidden="true">{s.emoji}</span>
                  {s.title}
                  <Price value={s.price} className="text-[12.5px] text-ouro" />
                  <Plus size={14} className="text-texto-3" aria-label="Adicionar" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {recent.length > 0 && (
        <div className="px-1">
          <h3 className="eyebrow mb-1.5">Resgates recentes</h3>
          <ul className="grid">
            {recent.map((e) => (
              <li key={e.id} className="flex items-center gap-3 border-t border-linha py-2 text-[13.5px] first:border-t-0">
                <span className="w-12 shrink-0 text-[12px] text-texto-3">{formatShortDate(e.date)}</span>
                <span className="min-w-0 flex-1 truncate">{e.label}</span>
                <span className="font-game text-[13px] text-texto-2">−{nf.format(-e.amber)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {editing && <RewardSheet reward={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Itens do personagem                                                 */
/* ------------------------------------------------------------------ */

/** Cenário padrão, de graça: dá para voltar para ele a qualquer momento. */
const DEFAULT_SCENE: ShopItem = {
  id: 'crepusculo',
  slot: 'scene',
  name: 'Crepúsculo',
  description: 'O céu lilás do fim de tarde. O cenário de sempre.',
  price: 0,
  minLevel: 1,
};

const isDefault = (item: ShopItem) => item.id === DEFAULT_SCENE.id;

function previewLook(look: CharacterLook, item: ShopItem): CharacterLook {
  return { ...look, [item.slot]: isDefault(item) ? null : item.id };
}

function ItemPreview({ look, item, large = false }: { look: CharacterLook; item: ShopItem; large?: boolean }) {
  const preview = previewLook(look, item);
  // No cartão a prévia é só decoração: o nome do item já está no botão.
  const label = large ? `Prévia: ${item.name}` : undefined;
  if (large || item.slot === 'pet' || item.slot === 'scene') {
    return <PixelAvatar look={preview} variant="scene" className="block w-full" label={label} />;
  }
  if (item.slot === 'hat') return <PixelAvatar look={preview} variant="bust" className="block w-full" label={label} />;
  const [sky, low] = sceneTheme(look.scene).bust;
  return (
    <div className="grid place-items-center pt-2" style={{ background: `linear-gradient(${sky} 72%, ${low} 72%)` }}>
      <PixelAvatar look={preview} variant="full" className="block h-full w-[64%]" label={label} />
    </div>
  );
}

interface ItemStatus {
  owned: boolean;
  equipped: boolean;
  locked: boolean;
}

function ItemSheet({ item, status, onClose }: { item: ShopItem; status: ItemStatus; onClose: () => void }) {
  const look = useCharacterLook();
  const { amber } = useTotals();
  const short = item.price - amber;

  const buy = () => {
    const r = buyItem(item.id);
    if (failed(r)) return;
    // Fecha a janela para o "Desfazer" do aviso ficar ao alcance.
    onClose();
    toast(`${item.name} é seu! Já está no personagem.`, {
      tone: 'xp',
      action: { label: 'Desfazer', run: () => undoSpend('loja', item.id) },
    });
  };
  const use = () => equipItem(item.slot, isDefault(item) ? null : item.id);
  const takeOff = () => equipItem(item.slot, null);

  let action;
  if (status.equipped) {
    action = isDefault(item) ? (
      <span className="flex items-center gap-1.5 text-[14px] font-semibold text-oasis">
        <Check size={16} /> Em uso
      </span>
    ) : (
      <Button onClick={takeOff}>Tirar do personagem</Button>
    );
  } else if (status.owned) {
    action = (
      <Button variant="primary" onClick={use}>
        Usar
      </Button>
    );
  } else if (status.locked) {
    action = (
      <Button disabled icon={<Lock size={15} />}>
        Disponível no nível {item.minLevel}
      </Button>
    );
  } else {
    action = (
      <Button variant="primary" onClick={buy} disabled={short > 0}>
        Comprar <Price value={item.price} />
      </Button>
    );
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={item.name}
      footer={
        <>
          <div className="flex-1 text-[12.5px] text-texto-3">
            {!status.owned && !status.locked && short > 0 && `Faltam ${nf.format(short)} Âmbar.`}
          </div>
          {action}
        </>
      }
    >
      <div className="grid gap-4">
        <div className="overflow-hidden rounded-2xl border border-linha">
          <ItemPreview look={look} item={item} large />
        </div>
        <p className="text-[14.5px] text-texto-2">{item.description}</p>
        {status.equipped && !isDefault(item) && (
          <p className="flex items-center gap-1.5 text-[13.5px] font-semibold text-oasis">
            <Check size={15} /> No personagem agora
          </p>
        )}
      </div>
    </Sheet>
  );
}

function ItemsSection() {
  const [slot, setSlot] = useState<ShopSlot>('hat');
  const [openId, setOpenId] = useState<string | null>(null);
  const look = useCharacterLook();
  const owned = useOwnedItems();
  const { level } = useTotals();

  const items = useMemo(() => {
    const list = SHOP_ITEMS.filter((i) => i.slot === slot);
    return slot === 'scene' ? [DEFAULT_SCENE, ...list] : list;
  }, [slot]);

  const statusOf = (item: ShopItem): ItemStatus => {
    const own = isDefault(item) || owned.has(item.id);
    const equipped = isDefault(item) ? look.scene === null : look[item.slot] === item.id;
    return { owned: own, equipped, locked: !own && level < item.minLevel };
  };

  const openItem = items.find((i) => i.id === openId) ?? null;

  return (
    <section className="grid gap-3" aria-labelledby="itens-titulo">
      <div className="px-1">
        <h2 id="itens-titulo" className="text-[17px] font-semibold">
          Itens do personagem
        </h2>
        <p className="text-[13.5px] text-texto-2">Compre uma vez e use quando quiser. Alguns itens liberam com o nível.</p>
      </div>
      <div role="radiogroup" aria-label="Tipo de item" className="grid grid-cols-2 gap-1 rounded-xl border border-linha bg-pedra-2 p-1 sm:grid-cols-4">
        {SHOP_SLOTS.map((s) => (
          <button
            key={s.id}
            type="button"
            role="radio"
            aria-checked={slot === s.id}
            onClick={() => setSlot(s.id)}
            className={`min-h-9 rounded-[9px] px-3 text-[13.5px] font-medium transition-colors ${
              slot === s.id ? 'bg-pedra-3 text-texto shadow-[0_0_0_1px_var(--color-linha-forte)]' : 'text-texto-2 hover:text-texto'
            }`}
          >
            {s.name}
          </button>
        ))}
      </div>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {items.map((item) => {
          const st = statusOf(item);
          return (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => setOpenId(item.id)}
                className={`card grid w-full overflow-hidden text-left transition-colors hover:border-linha-forte ${
                  st.equipped ? 'border-oasis/60' : ''
                }`}
              >
                <span className={`block aspect-square overflow-hidden border-b border-linha [&>*]:h-full ${st.locked ? 'opacity-50 grayscale' : ''}`}>
                  <ItemPreview look={look} item={item} />
                </span>
                <span className="grid gap-0.5 p-2.5">
                  <span className="truncate text-[13.5px] font-medium">{item.name}</span>
                  <span className="text-[12.5px]">
                    {st.equipped ? (
                      <span className="flex items-center gap-1 font-semibold text-oasis">
                        <Check size={13} /> Em uso
                      </span>
                    ) : st.owned ? (
                      <span className="text-texto-2">{isDefault(item) ? 'Grátis' : 'Comprado'}</span>
                    ) : st.locked ? (
                      <span className="flex items-center gap-1 text-texto-3">
                        <Lock size={12} /> Nível {item.minLevel}
                      </span>
                    ) : (
                      <Price value={item.price} className="text-ouro" />
                    )}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {openItem && <ItemSheet item={openItem} status={statusOf(openItem)} onClose={() => setOpenId(null)} />}
    </section>
  );
}

export function ShopPage() {
  const name = useData((d) => d.character.name);
  return (
    <Page title="Loja" subtitle={name}>
      <CharacterTabs />
      <div className="grid gap-6">
        <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
          <Balance />
          <ShieldsCard />
        </div>
        <RewardsSection />
        <ItemsSection />
      </div>
    </Page>
  );
}
