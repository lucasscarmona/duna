import { useId } from 'react';

/** Ícone do Duna: ampulheta cuja areia forma dunas. */
export function LogoMark({ size = 40, className = '', title }: { size?: number; className?: string; title?: string }) {
  const uid = useId().replace(/:/g, '');
  const tile = `tile-${uid}`;
  const glass = `vidro-${uid}`;
  const sky = `ceu-${uid}`;
  const dune = `duna-${uid}`;
  const glassPath =
    'M170 132 C170 214 230 236 246 256 C230 276 170 298 170 380 L342 380 C342 298 282 276 266 256 C282 236 342 214 342 132 Z';
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 512 512"
      className={className}
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      <defs>
        <clipPath id={tile}>
          <rect width="512" height="512" rx="116" />
        </clipPath>
        <clipPath id={glass}>
          <path d={glassPath} />
        </clipPath>
        <linearGradient id={sky} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1F2436" />
          <stop offset="1" stopColor="#11141C" />
        </linearGradient>
        <linearGradient id={dune} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#F6D184" />
          <stop offset="1" stopColor="#DC9C41" />
        </linearGradient>
      </defs>
      <g clipPath={`url(#${tile})`}>
        <rect width="512" height="512" fill={`url(#${sky})`} />
        <path d={glassPath} fill="#F3EBDD" fillOpacity=".06" />
        <g clipPath={`url(#${glass})`}>
          <path d="M150 206 Q256 234 362 206 L362 262 L150 262 Z" fill="#F2C76E" />
          <rect x="251" y="250" width="10" height="84" fill="#F2C76E" />
          <path d="M150 384 L150 350 C190 344 214 322 238 318 C262 314 290 336 362 352 L362 384 Z" fill="#C8643B" />
          <path d="M150 384 L150 366 C200 362 230 332 258 328 C292 324 320 352 362 366 L362 384 Z" fill={`url(#${dune})`} />
        </g>
        <path d={glassPath} fill="none" stroke="#F3EBDD" strokeOpacity=".6" strokeWidth="10" strokeLinejoin="round" />
        <rect x="142" y="104" width="228" height="30" rx="15" fill="#E9B85C" />
        <rect x="142" y="378" width="228" height="30" rx="15" fill="#E9B85C" />
      </g>
    </svg>
  );
}

export function Wordmark({ className = '' }: { className?: string }) {
  return <span className={`font-display font-bold tracking-[-0.045em] ${className}`}>duna</span>;
}

export function Lockup({ size = 36, className = '' }: { size?: number; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <LogoMark size={size} />
      <Wordmark className="text-[26px] leading-none" />
    </span>
  );
}
