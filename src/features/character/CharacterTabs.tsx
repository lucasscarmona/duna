import { BarChart3, Medal, ShoppingBag, UserRound, type LucideIcon } from 'lucide-react';
import { NavLink } from 'react-router-dom';

const TABS: { to: string; label: string; Icon: LucideIcon; end?: boolean }[] = [
  { to: '/personagem', label: 'Resumo', Icon: UserRound, end: true },
  { to: '/personagem/loja', label: 'Loja', Icon: ShoppingBag },
  { to: '/personagem/conquistas', label: 'Conquistas', Icon: Medal },
  { to: '/personagem/estatisticas', label: 'Estatísticas', Icon: BarChart3 },
];

/** Abas do personagem: resumo, loja, conquistas e estatísticas. */
export function CharacterTabs() {
  return (
    <nav aria-label="Personagem" className="mb-4">
      <div className="grid grid-cols-4 gap-1 rounded-xl border border-linha bg-pedra p-1 sm:flex sm:w-max">
        {TABS.map(({ to, label, Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `flex h-9 items-center justify-center gap-1.5 rounded-[9px] px-1 text-[13px] font-medium whitespace-nowrap transition-colors sm:px-3 sm:text-[13.5px] ${
                isActive ? 'bg-pedra-3 text-texto shadow-[0_0_0_1px_var(--color-linha-forte)]' : 'text-texto-2 hover:text-texto'
              }`
            }
          >
            <Icon size={15} aria-hidden="true" className="hidden sm:block" />
            {label}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}
