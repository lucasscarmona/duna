import { FieldGroup, Segmented } from '../../components/ui/controls';
import type { CharacterLook } from '../../domain/types';
import { HAIR_COLORS, HAIR_STYLES, SCARVES, SKINS, TUNICS } from '../../game/sprites';

interface SwatchOption {
  value: number;
  color: string;
  name: string;
}

function SwatchGroup({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: number;
  options: SwatchOption[];
  onChange: (v: number) => void;
}) {
  return (
    <FieldGroup label={label}>
      <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
        {options.map((o) => {
          const active = o.value === value;
          return (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={active}
              aria-label={o.name}
              title={o.name}
              onClick={() => onChange(o.value)}
              className="size-10 rounded-xl border-2 transition-transform hover:scale-105"
              style={{
                background: o.color,
                borderColor: active ? 'var(--color-texto)' : 'var(--color-linha)',
                boxShadow: 'inset 0 0 0 2px var(--color-pedra)',
              }}
            />
          );
        })}
      </div>
    </FieldGroup>
  );
}

export function CharacterCustomizer({ look, onChange }: { look: CharacterLook; onChange: (look: CharacterLook) => void }) {
  const set = <K extends keyof CharacterLook>(key: K, value: CharacterLook[K]) => onChange({ ...look, [key]: value });
  return (
    <div className="grid gap-4">
      <SwatchGroup
        label="Pele"
        value={look.skin}
        options={SKINS.map((s, i) => ({ value: i, color: s.s, name: `Tom de pele ${i + 1}` }))}
        onChange={(v) => set('skin', v)}
      />
      <FieldGroup label="Cabelo">
        <Segmented
          label="Estilo do cabelo"
          value={look.hairStyle}
          onChange={(v) => set('hairStyle', v)}
          options={HAIR_STYLES.map((h) => ({ value: h.id, label: h.name }))}
        />
      </FieldGroup>
      <SwatchGroup
        label="Cor do cabelo"
        value={look.hairColor}
        options={HAIR_COLORS.map((h, i) => ({ value: i, color: h.h, name: h.name }))}
        onChange={(v) => set('hairColor', v)}
      />
      <SwatchGroup
        label="Túnica"
        value={look.tunic}
        options={TUNICS.map((t, i) => ({ value: i, color: t.c, name: t.name }))}
        onChange={(v) => set('tunic', v)}
      />
      <SwatchGroup
        label={look.hairStyle === 'turbante' ? 'Lenço e turbante' : 'Lenço'}
        value={look.scarf}
        options={SCARVES.map((s, i) => ({ value: i, color: s.b, name: s.name }))}
        onChange={(v) => set('scarf', v)}
      />
    </div>
  );
}
