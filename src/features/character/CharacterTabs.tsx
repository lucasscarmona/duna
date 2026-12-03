import { BarChart3, Map as MapIcon, Medal, ShoppingBag, UserRound, type LucideIcon } from 'lucide-react';
import { NavLink } from 'react-router-dom';

const TABS: { to: string; label: string; Icon: LucideIcon; end?: boolean }[] = [
  { to: '/personagem', label: 'Resumo', Icon: UserRound, end: true },
  { to: '/personagem/jornada', label: 'Jornada', Icon: MapIcon },
  { to: '/personagem/loja', label: 'Loja', Icon: ShoppingBag },
  { to: '/personagem/conquistas', label: 'Conquistas', Icon: Medal },
  { to: '/personagem/estatisticas', label: 'Estatísticas', Icon: BarChart3 },
];

/** Abas do personagem: resumo, jornada, loja, conquistas e estatísticas. */
export function CharacterTabs() {
  return (
    <nav aria-label="Personagem" className="mb-4">
      <div className="grid grid-cols-5 gap-1 rounded-xl border border-linha bg-pedra p-1 sm:flex sm:w-max">
        {TABS.map(({ to, label, Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `flex h-12 min-w-0 flex-col items-center justify-center gap-0.5 rounded-[9px] px-0.5 text-[11px] font-medium whitespace-nowrap transition-colors sm:h-9 sm:flex-row sm:gap-1.5 sm:px-3 sm:text-[13.5px] ${
                isActive ? 'bg-pedra-3 text-texto shadow-[0_0_0_1px_var(--color-linha-forte)]' : 'text-texto-2 hover:text-texto'
              }`
            }
          >
            <Icon size={16} aria-hidden="true" className="shrink-0" />
            <span className="max-w-full truncate">{label}</span>
          </NavLink>
        ))}
      </div>
    </nav>
  );
}
