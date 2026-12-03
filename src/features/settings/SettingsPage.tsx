import { CloudOff, Download, ExternalLink, Upload } from 'lucide-react';
import { useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Page } from '../../components/layout/AppShell';
import { Button } from '../../components/ui/Button';
import { Field, Segmented, Toggle } from '../../components/ui/controls';
import { Sheet } from '../../components/ui/Sheet';
import { backupFileName, downloadText } from '../../lib/download';
import { exportJSON, importJSON, resetAll, resetDataKeepAccount, updateSettings } from '../../store/actions';
import { useData } from '../../store/store';
import { toast } from '../../store/toasts';
import { useAuth } from '../../sync/auth';
import { deleteCloudData, syncBeforeRestore } from '../../sync/engine';
import { SyncStatusLine } from '../account/AccountPage';
import { PRIVACY_URL, TERMS_URL } from '../../lib/links';
import { NAME_MAX } from '../../domain/constants';
import { RemindersSection } from './RemindersSection';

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
  const [resetting, setResetting] = useState(false);
  const [importing, setImporting] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const user = useAuth((s) => s.user);

  const eraseEverything = async () => {
    if (!user) {
      resetAll();
      setConfirmReset(false);
      return;
    }
    setResetting(true);
    try {
      await deleteCloudData();
      resetDataKeepAccount();
    } catch {
      toast('Não foi possível apagar os dados da nuvem. Confira a internet e tente de novo.', { tone: 'error' });
    } finally {
      setResetting(false);
      setConfirmReset(false);
    }
  };

  const download = () => {
    downloadText(backupFileName(), exportJSON());
    toast('Backup baixado');
  };

  const onFile = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setImportText(String(reader.result ?? ''));
    reader.onerror = () => toast('Não foi possível ler o arquivo.', { tone: 'error' });
    reader.readAsText(file);
  };

  const closeImport = () => {
    setImportText(null);
    if (fileRef.current) fileRef.current.value = '';
  };

  const confirmImport = async () => {
    if (importText === null) return;
    setImporting(true);
    try {
      // Com a conta conectada, o backup também troca o que está na nuvem: precisa de internet.
      if (!(await syncBeforeRestore())) {
        toast('Sem conexão com a sua conta. Conecte-se à internet para restaurar o backup.', { tone: 'error' });
        return;
      }
      const r = importJSON(importText);
      closeImport();
      if (r.ok) toast('Backup restaurado');
      else toast(r.error, { tone: 'error' });
    } finally {
      setImporting(false);
    }
  };

  return (
    <Page title="Configurações">
      <div className="grid grid-cols-1 gap-4">
        <Section title="Perfil">
          <Field label="Seu nome" htmlFor="cfg-nome" hint={`Aparece na saudação da tela Hoje. Até ${NAME_MAX} caracteres.`}>
            <input
              id="cfg-nome"
              className="field"
              value={name}
              maxLength={NAME_MAX}
              required
              onChange={(e) => setName(e.target.value)}
              onBlur={() => {
                // O nome é obrigatório: se ficar vazio, volta ao que era.
                if (name.trim()) updateSettings({ displayName: name.trim() });
                else setName(settings.displayName);
              }}
            />
          </Field>
        </Section>

        <Section title="Lembretes">
          <RemindersSection />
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

        <Section title="Conta na nuvem">
          {user ? (
            <div className="grid gap-3 text-[14px]">
              <p className="break-all text-texto-2">
                Conectado como <strong className="text-texto">{user.email}</strong>
              </p>
              <SyncStatusLine />
              <Link
                to="/conta"
                className="inline-flex h-9 w-fit items-center rounded-[10px] border border-linha bg-pedra-2 px-3 text-[13px] font-medium hover:border-linha-forte"
              >
                Gerenciar conta
              </Link>
            </div>
          ) : (
            <div className="grid gap-3">
              <p className="flex items-start gap-3 text-[14px] text-texto-2">
                <CloudOff size={20} className="mt-0.5 shrink-0 text-poente" aria-hidden="true" />
                Seus dados estão só neste aparelho. Crie uma conta grátis para guardar tudo na nuvem e usar o Duna em qualquer aparelho.
              </p>
              <Link
                to="/conta"
                className="inline-flex h-11 w-fit items-center rounded-xl bg-ouro px-4 text-[14.5px] font-semibold text-tinta hover:bg-ouro-claro"
              >
                Criar conta ou entrar
              </Link>
            </div>
          )}
        </Section>

        <Section title="Seus dados">
          <p className="text-[14px] text-texto-2">
            {user
              ? 'Tudo é salvo neste aparelho e na sua conta. O backup em arquivo é opcional, para guardar uma cópia sua.'
              : 'Tudo fica salvo neste aparelho, no navegador. Faça um backup de vez em quando e guarde o arquivo num lugar seguro.'}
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
                <span className="text-[14px] text-texto-2">
                  {user ? 'Apagar tudo deste aparelho, da sua conta na nuvem e dos outros aparelhos conectados?' : 'Apagar tudo deste aparelho?'} Não dá para desfazer.
                </span>
                <Button variant="danger" disabled={resetting} onClick={() => void eraseEverything()}>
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

        <Section title="Sobre">
          <p className="text-[14px] text-texto-2">Versão {__APP_VERSION__}</p>
          <a
            href="https://github.com/lucasscarmona/duna"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 text-[14px] text-ouro hover:underline"
          >
            Código no GitHub <ExternalLink size={14} aria-hidden="true" />
          </a>
          <a
            href={PRIVACY_URL}
            target="_blank"
            rel="noopener"
            className="inline-flex items-center gap-1.5 text-[14px] text-ouro hover:underline"
          >
            Política de privacidade <ExternalLink size={14} aria-hidden="true" />
          </a>
          <a
            href={TERMS_URL}
            target="_blank"
            rel="noopener"
            className="inline-flex items-center gap-1.5 text-[14px] text-ouro hover:underline"
          >
            Termos de uso <ExternalLink size={14} aria-hidden="true" />
          </a>
        </Section>
      </div>

      {importText !== null && (
        <Sheet
          open
          size="sm"
          onClose={closeImport}
          title="Restaurar backup?"
          footer={
            <>
              <div className="flex-1" />
              <Button variant="ghost" onClick={closeImport}>
                Cancelar
              </Button>
              <Button variant="danger" disabled={importing} onClick={() => void confirmImport()}>
                {importing ? 'Restaurando…' : 'Substituir dados'}
              </Button>
            </>
          }
        >
          <p className="text-[14px] text-texto-2">
            {user
              ? 'Os dados deste aparelho e da sua conta serão substituídos pelos do arquivo, também nos outros aparelhos conectados.'
              : 'Os dados deste aparelho serão substituídos pelos do arquivo.'}{' '}
            Se quiser guardar o que tem agora, baixe um backup antes.
          </p>
        </Sheet>
      )}
    </Page>
  );
}
