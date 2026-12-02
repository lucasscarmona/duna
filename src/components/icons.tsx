import {
  Activity,
  Apple,
  Bath,
  Bed,
  Bell,
  Bike,
  BookMarked,
  BookOpen,
  Brain,
  Briefcase,
  Bus,
  CalendarClock,
  Camera,
  Car,
  ChefHat,
  ClipboardList,
  Code,
  Coffee,
  Dog,
  Droplets,
  Dumbbell,
  Footprints,
  Gamepad2,
  GraduationCap,
  Guitar,
  HeartPulse,
  House,
  Languages,
  Laptop,
  Leaf,
  ListChecks,
  type LucideIcon,
  Music,
  Palette,
  PenLine,
  Phone,
  Pill,
  Send,
  ShoppingCart,
  Sparkles,
  Stethoscope,
  Sun,
  Tv,
  Users,
  Utensils,
  Wallet,
} from 'lucide-react';
import { createElement } from 'react';

export interface IconOption {
  id: string;
  label: string;
  Icon: LucideIcon;
}

/** Ícones disponíveis para as tarefas (chave estável salva nos dados). */
export const TASK_ICONS: IconOption[] = [
  { id: 'book-open', label: 'Estudo', Icon: BookOpen },
  { id: 'graduation-cap', label: 'Aula', Icon: GraduationCap },
  { id: 'pen-line', label: 'Escrever', Icon: PenLine },
  { id: 'languages', label: 'Idiomas', Icon: Languages },
  { id: 'brain', label: 'Mente', Icon: Brain },
  { id: 'briefcase', label: 'Trabalho', Icon: Briefcase },
  { id: 'laptop', label: 'Computador', Icon: Laptop },
  { id: 'code', label: 'Programar', Icon: Code },
  { id: 'phone', label: 'Ligação', Icon: Phone },
  { id: 'dumbbell', label: 'Treino', Icon: Dumbbell },
  { id: 'footprints', label: 'Caminhada', Icon: Footprints },
  { id: 'bike', label: 'Bicicleta', Icon: Bike },
  { id: 'activity', label: 'Esporte', Icon: Activity },
  { id: 'heart-pulse', label: 'Saúde', Icon: HeartPulse },
  { id: 'pill', label: 'Remédio', Icon: Pill },
  { id: 'stethoscope', label: 'Consulta', Icon: Stethoscope },
  { id: 'droplets', label: 'Água', Icon: Droplets },
  { id: 'apple', label: 'Alimentação', Icon: Apple },
  { id: 'utensils', label: 'Refeição', Icon: Utensils },
  { id: 'coffee', label: 'Café', Icon: Coffee },
  { id: 'chef-hat', label: 'Cozinhar', Icon: ChefHat },
  { id: 'bed', label: 'Dormir', Icon: Bed },
  { id: 'bath', label: 'Banho', Icon: Bath },
  { id: 'sun', label: 'Manhã', Icon: Sun },
  { id: 'house', label: 'Casa', Icon: House },
  { id: 'sparkles', label: 'Limpeza', Icon: Sparkles },
  { id: 'shopping-cart', label: 'Compras', Icon: ShoppingCart },
  { id: 'wallet', label: 'Finanças', Icon: Wallet },
  { id: 'list-checks', label: 'Planejar', Icon: ListChecks },
  { id: 'dog', label: 'Pet', Icon: Dog },
  { id: 'leaf', label: 'Plantas', Icon: Leaf },
  { id: 'users', label: 'Pessoas', Icon: Users },
  { id: 'book-marked', label: 'Leitura', Icon: BookMarked },
  { id: 'music', label: 'Música', Icon: Music },
  { id: 'guitar', label: 'Instrumento', Icon: Guitar },
  { id: 'palette', label: 'Arte', Icon: Palette },
  { id: 'camera', label: 'Foto', Icon: Camera },
  { id: 'gamepad-2', label: 'Jogos', Icon: Gamepad2 },
  { id: 'tv', label: 'Série', Icon: Tv },
  { id: 'car', label: 'Carro', Icon: Car },
  { id: 'bus', label: 'Trajeto', Icon: Bus },
];

const EXTRA: Record<string, LucideIcon> = {
  'calendar-clock': CalendarClock,
  'clipboard-list': ClipboardList,
  send: Send,
  bell: Bell,
};

const BY_ID = new Map<string, LucideIcon>([...TASK_ICONS.map((i) => [i.id, i.Icon] as const), ...Object.entries(EXTRA)]);

export function iconFor(id: string): LucideIcon {
  return BY_ID.get(id) ?? BookOpen;
}

export function TaskIcon({ id, size = 16, className, strokeWidth = 2 }: { id: string; size?: number; className?: string; strokeWidth?: number }) {
  return createElement(iconFor(id), { size, className, strokeWidth, 'aria-hidden': true });
}
