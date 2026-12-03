import {
  BookOpen,
  Briefcase,
  CalendarCheck,
  CheckCheck,
  Flame,
  Gift,
  GraduationCap,
  HeartPulse,
  Lock,
  NotebookPen,
  Scale,
  ShieldCheck,
  ShoppingBag,
  Sun,
  Swords,
  Repeat,
  Target,
  Timer,
  type LucideIcon,
} from 'lucide-react';
import type { AchievementIcon, AchievementTier } from '../../domain/achievements';

const ICONS: Record<AchievementIcon, LucideIcon> = {
  flame: Flame,
  check: CheckCheck,
  sun: Sun,
  graduation: GraduationCap,
  swords: Swords,
  calendar: CalendarCheck,
  book: BookOpen,
  heart: HeartPulse,
  briefcase: Briefcase,
  scale: Scale,
  notebook: NotebookPen,
  bag: ShoppingBag,
  gift: Gift,
  shield: ShieldCheck,
  target: Target,
  repeat: Repeat,
  timer: Timer,
};

export const TIER_COLORS: Record<AchievementTier, string> = {
  bronze: '#D08C5C',
  prata: '#BAC3D0',
  ouro: '#E9B85C',
};

export const TIER_NAMES: Record<AchievementTier, string> = { bronze: 'Bronze', prata: 'Prata', ouro: 'Ouro' };

/** Medalha: anel na cor do nível (bronze, prata, ouro) com o ícone da conquista. */
export function AchievementBadge({
  icon,
  tier,
  unlocked,
  size = 52,
}: {
  icon: AchievementIcon;
  tier: AchievementTier;
  unlocked: boolean;
  size?: number;
}) {
  const Icon = ICONS[icon];
  const color = TIER_COLORS[tier];
  return (
    <span
      className="relative grid shrink-0 place-items-center rounded-full"
      style={{
        width: size,
        height: size,
        background: unlocked ? `color-mix(in srgb, ${color} 18%, var(--color-pedra-2))` : 'var(--color-pedra-2)',
        boxShadow: unlocked ? `inset 0 0 0 3px ${color}` : 'inset 0 0 0 2px var(--color-linha-forte)',
        color: unlocked ? color : 'var(--color-texto-3)',
      }}
      aria-hidden="true"
    >
      <Icon size={Math.round(size * 0.44)} strokeWidth={2.1} />
      {!unlocked && (
        <span className="absolute -right-0.5 -bottom-0.5 grid size-5 place-items-center rounded-full border border-linha bg-pedra-3 text-texto-3">
          <Lock size={11} />
        </span>
      )}
    </span>
  );
}
