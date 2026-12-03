import type { ButtonHTMLAttributes, ReactNode } from 'react';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
type Size = 'sm' | 'md' | 'lg';

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-ouro text-tinta hover:bg-ouro-claro border border-transparent font-semibold',
  secondary: 'bg-pedra-2 text-texto border border-linha hover:bg-pedra-3 hover:border-linha-forte',
  ghost: 'bg-transparent text-texto-2 border border-transparent hover:bg-pedra-2 hover:text-texto',
  danger: 'bg-brasa/12 text-brasa border border-brasa/40 hover:bg-brasa/22',
};

const SIZES: Record<Size, string> = {
  sm: 'h-9 px-3 text-[13px] gap-1.5 rounded-[10px]',
  md: 'h-11 px-4 text-[14.5px] gap-2 rounded-xl',
  lg: 'h-13 px-5 text-[16px] gap-2 rounded-2xl',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  icon?: ReactNode;
}

export function Button({ variant = 'secondary', size = 'md', icon, className = '', children, type = 'button', ...rest }: ButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex shrink-0 items-center justify-center whitespace-nowrap font-medium transition-colors disabled:opacity-50 ${VARIANTS[variant]} ${SIZES[size]} ${className}`}
      {...rest}
    >
      {icon}
      {children}
    </button>
  );
}

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  tone?: 'default' | 'active';
  size?: 'sm' | 'md';
}

export function IconButton({ label, tone = 'default', size = 'md', className = '', children, type = 'button', ...rest }: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={`inline-grid shrink-0 place-items-center rounded-xl border transition-colors disabled:opacity-40 ${
        size === 'sm' ? 'size-9' : 'size-11'
      } ${
        tone === 'active'
          ? 'border-ouro/60 bg-ouro/12 text-ouro'
          : 'border-transparent text-texto-2 hover:bg-pedra-2 hover:text-texto'
      } ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}
