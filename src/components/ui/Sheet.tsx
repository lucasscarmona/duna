import { X } from 'lucide-react';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { openDialog } from '../../lib/dialog';
import { IconButton } from './Button';

interface SheetProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md';
}

/**
 * Janela modal acessível (dialog nativo): foco preso, Esc fecha, clique fora
 * fecha. No celular abre como folha inferior.
 *
 * A própria janela rola, com o título preso no alto e os botões presos embaixo.
 * Nada de flex com o miolo rolando sozinho: o Safari do iPhone calculava a
 * altura da janela sem o miolo, e só sobravam o título e os botões.
 */
export function Sheet({ open, onClose, title, children, footer, size = 'md' }: SheetProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dlg = ref.current;
    if (!dlg) return;
    if (open && !dlg.open) openDialog(dlg);
    if (!open && dlg.open) dlg.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className={`sheet ${size === 'sm' ? 'sheet-sm' : ''}`}
      aria-labelledby={titleId}
      tabIndex={-1}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {open && (
        <>
          <header className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-linha bg-pedra py-3 pr-3 pl-5">
            <h2 id={titleId} className="text-[17px] font-semibold">
              {title}
            </h2>
            <IconButton label="Fechar" onClick={onClose}>
              <X size={18} />
            </IconButton>
          </header>
          <div className="px-5 py-4">{children}</div>
          {footer && (
            <footer className="sticky bottom-0 z-10 flex flex-wrap items-center gap-2 border-t border-linha bg-pedra px-5 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))]">
              {footer}
            </footer>
          )}
        </>
      )}
    </dialog>
  );
}
