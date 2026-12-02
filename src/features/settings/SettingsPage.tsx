import { Cloud, Download, ExternalLink, Upload } from 'lucide-react';
import { useRef, useState, type ReactNode } from 'react';
import { Page } from '../../components/layout/AppShell';
import { Button } from '../../components/ui/Button';
import { Field, Segmented, Toggle } from '../../components/ui/controls';
import { Sheet } from '../../components/ui/Sheet';
import { toISODate } from '../../lib/dates';
import { exportJSON, importJSON, resetAll, updateSettings } from '../../store/actions';
import { useData } from '../../store/store';
import { toast } from '../../store/toasts';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="card grid gap-4 p-4 sm:p-5">
      <h2 className="text-[16px] font-semibold">{title}</h2>
      {children}
    </section>
  );
}

const pad = (n: number) => String(n).padStart(2, '0');

export function SettingsPage() {
  const settings = useData((d) => d.settings);
  const [name, setName] = useState(settings.displayName);
  const [importText, setImportText] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const download = () => {
    const blob = new Blob([exportJSON()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `duna-backup-${toISODate(new Date())}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast('Backup baixado');
  };

  const onFile = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setImportText(String(reader.result ?? ''));
    reader.onerror = () => toast('Não foi possível ler o arquivo.', { tone: 'error' });
    reader.readAsText(file);
  };

  const confirmImport = () => {
    if (importText === null) return;
    const r = importJSON(importText);
    setImportText(null);
    if (fileRef.current) fileRef.current.value = '';
    if (r.ok) toast('Backup restaurado');
    else toast(r.error, { tone: 'error' });
  };

  return (
    <Page title="Configurações">
      <div className="grid grid-cols-1 gap-4">
        <Section title="Perfil">
          <Field label="Seu nome" htmlFor="cfg-nome" hint="Aparece na saudação da tela Hoje.">
            <input
              id="cfg-nome"
              className="field"
              value={name}
              maxLength={32}
              onChange={(e) => setName(e.target.value)}
              onBlur={() => updateSettings({ displayName: name.trim() })}
            />
          </Field>
        </Section>

        <Section title="Dia e semana">
          <Field label="O dia vira às" htmlFor="cfg-virada" hint="Antes desse horário, o Duna ainda considera o dia anterior. Bom para quem dorme tarde.">
            <select
              id="cfg-virada"
              className="field"
              value={settings.dayStartHour}
              onChange={(e) => updateSettings({ dayStartHour: Number(e.target.value) })}
            >
              {[0, 1, 2, 3, 4, 5, 6].map((h) => (
                <option key={h} value={h}>
                  {pad(h)}:00{h === 0 ? ' (meia-noite)' : ''}
                </option>
              ))}
            </select>
          </Field>
          <div className="grid gap-1.5">
            <span className="text-[13px] font-medium text-texto-2">A semana começa</span>
            <Segmented
              label="Início da semana"
              value={settings.weekStartsOn}
              onChange={(v) => updateSettings({ weekStartsOn: v })}
              options={[
                { value: 1, label: 'Segunda' },
                { value: 0, label: 'Domingo' },
              ]}
            />
          </div>
        </Section>

        <Section title="Grade da rotina">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Começa às" htmlFor="cfg-ini">
              <select
                id="cfg-ini"
                className="field"
                value={settings.gridStartHour}
                onChange={(e) => updateSettings({ gridStartHour: Number(e.target.value) })}
              >
                {Array.from({ length: 13 }, (_, h) => h).map((h) => (
                  <option key={h} value={h} disabled={h >= settings.gridEndHour - 4}>
                    {pad(h)}:00
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Termina às" htmlFor="cfg-fim" hint="Pode passar da meia-noite. Assim as tarefas da madrugada aparecem no fim do dia.">
              <select
                id="cfg-fim"
                className="field"
                value={settings.gridEndHour}
                onChange={(e) => updateSettings({ gridEndHour: Number(e.target.value) })}
              >
                {Array.from({ length: 17 }, (_, i) => 14 + i).map((h) => (
                  <option key={h} value={h} disabled={h <= settings.gridStartHour + 4}>
                    {h < 24 ? `${pad(h)}:00` : h === 24 ? '24:00 (meia-noite)' : `${pad(h - 24)}:00 do dia seguinte`}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <div className="grid gap-1.5">
            <span className="text-[13px] font-medium text-texto-2">Encaixe ao arrastar</span>
            <Segmented
              label="Encaixe ao arrastar"
              value={settings.snapMinutes}
              onChange={(v) => updateSettings({ snapMinutes: v })}
              options={[5, 10, 15, 30].map((m) => ({ value: m as 5 | 10 | 15 | 30, label: `${m} min` }))}
            />
          </div>
        </Section>

        <Section title="Acessibilidade">
          <Toggle
            checked={settings.reduceMotion}
            onChange={(v) => updateSettings({ reduceMotion: v })}
            label="Reduzir animações"
            hint="O Duna também segue a preferência do sistema."
          />
        </Section>

        <Section title="Seus dados">
          <p className="text-[14px] text-texto-2">
            Por enquanto, tudo fica salvo neste aparelho, no navegador. Faça um backup de vez em quando e guarde o arquivo num lugar seguro.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button icon={<Download size={16} />} onClick={download}>
              Baixar backup
            </Button>
            <Button icon={<Upload size={16} />} onClick={() => fileRef.current?.click()}>
              Restaurar backup
            </Button>
            <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
          </div>
          <div className="border-t border-linha pt-4">
            {confirmReset ? (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[14px] text-texto-2">Apagar tudo deste aparelho? Não dá para desfazer.</span>
                <Button
                  variant="danger"
                  onClick={() => {
                    resetAll();
                    setConfirmReset(false);
                  }}
                >
                  Apagar tudo
                </Button>
                <Button variant="ghost" onClick={() => setConfirmReset(false)}>
                  Cancelar
                </Button>
              </div>
            ) : (
              <Button variant="ghost" className="text-brasa hover:text-brasa" onClick={() => setConfirmReset(true)}>
                Apagar todos os dados
              </Button>
            )}
          </div>
        </Section>

        <Section title="Conta na nuvem">
          <p className="flex items-start gap-3 text-[14px] text-texto-2">
            <Cloud size={20} className="mt-0.5 shrink-0 text-brisa" aria-hidden="true" />
            Em breve: crie sua conta para sincronizar entre aparelhos e receber lembretes no celular. Os dados deste aparelho poderão ser enviados
            para a conta.
          </p>
        </Section>

        <Section title="Sobre">
          <p className="text-[14px] text-texto-2">Duna {__APP_VERSION__}</p>
          <a
            href="https://github.com/lucasscarmona/duna"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 text-[14px] text-ouro hover:underline"
          >
            Código no GitHub <ExternalLink size={14} aria-hidden="true" />
          </a>
        </Section>
      </div>

      {importText !== null && (
        <Sheet
          open
          size="sm"
          onClose={() => setImportText(null)}
          title="Restaurar backup?"
          footer={
            <>
              <div className="flex-1" />
              <Button variant="ghost" onClick={() => setImportText(null)}>
                Cancelar
              </Button>
              <Button variant="danger" onClick={confirmImport}>
                Substituir dados
              </Button>
            </>
          }
        >
          <p className="text-[14px] text-texto-2">
            Os dados deste aparelho serão substituídos pelos do arquivo. Se quiser guardar o que tem agora, baixe um backup antes.
          </p>
        </Sheet>
      )}
    </Page>
  );
}
