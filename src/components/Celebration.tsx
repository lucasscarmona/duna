import { MapPin } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { landmarksBetween } from '../domain/journey';
import { openDialog } from '../lib/dialog';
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
  const navigate = useNavigate();
  const landmark = celebration ? landmarksBetween(celebration.from, celebration.level).at(-1) : undefined;

  useEffect(() => {
    const dlg = ref.current;
    if (!dlg) return;
    if (celebration && !dlg.open) openDialog(dlg);
    if (!celebration && dlg.open) dlg.close();
  }, [celebration]);

  return (
    <dialog
      ref={ref}
      className="sheet sheet-sm"
      aria-label="Você subiu de nível"
      tabIndex={-1}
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
          {landmark && (
            <button
              type="button"
              onClick={() => {
                dismissCelebration();
                navigate('/personagem/jornada');
              }}
              className="flex items-center gap-3 rounded-xl border border-ouro/40 bg-pedra-2 p-3 text-left hover:border-ouro"
            >
              <MapPin size={20} className="shrink-0 text-ouro" aria-hidden="true" />
              <span className="grid gap-0.5">
                <span className="text-[14px] font-semibold">Novo marco: {landmark.name}</span>
                <span className="text-[12.5px] text-texto-2">Ver no mapa da jornada</span>
              </span>
            </button>
          )}
          <p className="text-[14px] text-texto-2">
            Recompensa: <span className="font-semibold text-ouro">+{celebration.amber} Âmbar</span>
          </p>
          <Button variant="primary" onClick={dismissCelebration} data-autofocus>
            Continuar
          </Button>
        </div>
      )}
    </dialog>
  );
}
