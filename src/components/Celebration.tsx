import { useEffect, useRef } from 'react';
import { PixelAvatar } from '../game/PixelAvatar';
import { dismissCelebration } from '../store/actions';
import { useCharacterLook } from '../store/hooks';
import { useDuna } from '../store/store';
import { Button } from './ui/Button';

/** Comemoração de subida de nível. */
export function Celebration() {
  const celebration = useDuna((s) => s.celebration);
  const look = useCharacterLook();
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dlg = ref.current;
    if (!dlg) return;
    if (celebration && !dlg.open) dlg.showModal();
    if (!celebration && dlg.open) dlg.close();
  }, [celebration]);

  return (
    <dialog
      ref={ref}
      className="sheet sheet-sm"
      aria-label="Você subiu de nível"
      onCancel={(e) => {
        e.preventDefault();
        dismissCelebration();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) dismissCelebration();
      }}
    >
      {celebration && (
        <div className="grid gap-4 p-5 pb-[calc(20px+env(safe-area-inset-bottom))] text-center">
          <div className="overflow-hidden rounded-2xl border border-linha">
            <PixelAvatar look={look} variant="scene" className="block w-full" />
          </div>
          <div className="grid gap-1">
            <p className="eyebrow text-crepusculo">Você subiu de nível</p>
            <p className="font-game text-[44px] leading-none text-crepusculo">NÍVEL {celebration.level}</p>
            {celebration.newRank ? (
              <p className="text-[15px]">
                Novo título: <strong className="text-ouro">{celebration.rank}</strong>
              </p>
            ) : (
              <p className="text-[15px] text-texto-2">{celebration.rank}</p>
            )}
          </div>
          <p className="text-[14px] text-texto-2">
            Recompensa: <span className="font-semibold text-ouro">+{celebration.amber} Âmbar</span>
          </p>
          <Button variant="primary" onClick={dismissCelebration} autoFocus>
            Continuar
          </Button>
        </div>
      )}
    </dialog>
  );
}
