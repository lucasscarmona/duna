import { ChevronLeft, Cloud, CloudOff, LoaderCircle, LogOut, RefreshCw, TriangleAlert } from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Lockup } from '../../components/Logo';
import { Button } from '../../components/ui/Button';
import { Field, Segmented } from '../../components/ui/controls';
import { useData } from '../../store/store';
import {
  authErrorMessage,
  clearAuthNotice,
  resendConfirmation,
  sendPasswordReset,
  setNewPassword,
  signIn,
  signOutFromAccount,
  signUp,
  useAuth,
  type AuthNotice,
} from '../../sync/auth';
import { clearLocalAfterSignOut, flushBeforeSignOut, syncNow, useSync } from '../../sync/engine';

const MIN_PASSWORD = 8;

function Shell({ children }: { children: ReactNode }) {
  const onboarded = useData((d) => d.settings.onboarded);
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[460px] flex-col px-5 pt-[calc(20px+env(safe-area-inset-top))] pb-[calc(24px+env(safe-area-inset-bottom))]">
      <Link
        to={onboarded ? '/configuracoes' : '/boas-vindas'}
        className="mb-6 inline-flex w-fit items-center gap-1 text-[14px] text-texto-2 hover:text-texto"
      >
        <ChevronLeft size={17} /> Voltar
      </Link>
      <div className="mb-6">
        <Lockup size={36} />
      </div>
      {children}
    </div>
  );
}

function Notice({ tone, children }: { tone: 'ok' | 'error' | 'info'; children: ReactNode }) {
  const cls =
    tone === 'ok'
      ? 'border-oasis/45 bg-oasis/10'
      : tone === 'error'
        ? 'border-brasa/45 bg-brasa/10'
        : 'border-linha bg-pedra-2';
  return (
    <p role={tone === 'error' ? 'alert' : 'status'} className={`rounded-xl border p-3 text-[14px] ${cls}`}>
      {children}
    </p>
  );
}

function SignInForm({ notice }: { notice: AuthNotice | null }) {
  const navigate = useNavigate();
  const [mode, setMode] = useState<'entrar' | 'criar'>('entrar');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  /** Conta criada mas ainda não confirmada: dá para pedir o e-mail de novo. */
  const [unconfirmed, setUnconfirmed] = useState(false);
  const offerResend = mode === 'entrar' && (unconfirmed || !!notice?.offerResend);

  const reset = () => {
    setError('');
    setInfo('');
    clearAuthNotice();
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    reset();
    if (!email.trim()) return setError('Digite seu e-mail.');
    if (password.length < MIN_PASSWORD) return setError(`A senha precisa ter pelo menos ${MIN_PASSWORD} caracteres.`);
    setBusy(true);
    try {
      if (mode === 'entrar') {
        await signIn(email, password);
        await syncNow();
        navigate('/', { replace: true });
      } else {
        const needsConfirmation = await signUp(email, password);
        if (needsConfirmation) {
          setInfo(
            `Enviamos um link de confirmação para ${email.trim()} (olhe também no spam). Ao tocar em "Confirmar e-mail", o Duna abre já com a sua conta. Se confirmar em outro aparelho, entre aqui depois para trazer os dados deste.`,
          );
          setUnconfirmed(true);
          setMode('entrar');
        } else {
          await syncNow();
          navigate('/', { replace: true });
        }
      }
    } catch (err) {
      if (/email not confirmed/i.test(err instanceof Error ? err.message : '')) setUnconfirmed(true);
      setError(authErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    reset();
    if (!email.trim()) return setError('Digite seu e-mail acima e clique de novo em "Reenviar e-mail de confirmação".');
    setBusy(true);
    try {
      await resendConfirmation(email);
      setInfo(`Se a conta de ${email.trim()} ainda não foi confirmada, enviamos um novo link. Olhe também a caixa de spam.`);
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const forgot = async () => {
    reset();
    if (!email.trim()) return setError('Digite seu e-mail acima e clique de novo em "Esqueci minha senha".');
    setBusy(true);
    try {
      await sendPasswordReset(email);
      setInfo('Se existir uma conta com esse e-mail, enviamos um link para criar uma nova senha. Abra o link neste mesmo navegador.');
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid gap-5">
      <div className="grid gap-1.5">
        <h1 className="text-[26px] font-semibold">{mode === 'entrar' ? 'Entrar na sua conta' : 'Criar sua conta'}</h1>
        <p className="text-[14.5px] text-texto-2">
          Com uma conta, sua rotina, agenda, notas e personagem ficam salvos na nuvem e aparecem em qualquer aparelho. É grátis.
        </p>
      </div>
      <Segmented
        label="Entrar ou criar conta"
        value={mode}
        onChange={(m) => {
          setMode(m);
          setError('');
          setInfo('');
        }}
        options={[
          { value: 'entrar', label: 'Entrar' },
          { value: 'criar', label: 'Criar conta' },
        ]}
      />
      <form className="grid gap-4" onSubmit={submit} noValidate>
        <Field label="E-mail" htmlFor="conta-email">
          <input
            id="conta-email"
            type="email"
            className="field"
            autoComplete="email"
            inputMode="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="voce@exemplo.com"
          />
        </Field>
        <Field label="Senha" htmlFor="conta-senha" hint={mode === 'criar' ? `Pelo menos ${MIN_PASSWORD} caracteres.` : undefined}>
          <input
            id="conta-senha"
            type="password"
            className="field"
            autoComplete={mode === 'entrar' ? 'current-password' : 'new-password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </Field>
        {error && <Notice tone="error">{error}</Notice>}
        {info && <Notice tone="ok">{info}</Notice>}
        <Button type="submit" variant="primary" disabled={busy} icon={busy ? <LoaderCircle size={17} className="animate-spin" /> : undefined}>
          {mode === 'entrar' ? 'Entrar' : 'Criar conta'}
        </Button>
        {mode === 'entrar' && (
          <div className="flex flex-wrap justify-center gap-x-5 gap-y-2">
            <button type="button" onClick={forgot} disabled={busy} className="text-[14px] text-ouro hover:underline disabled:opacity-50">
              Esqueci minha senha
            </button>
            {offerResend && (
              <button type="button" onClick={resend} disabled={busy} className="text-[14px] text-ouro hover:underline disabled:opacity-50">
                Reenviar e-mail de confirmação
              </button>
            )}
          </div>
        )}
      </form>
      <p className="text-[12.5px] text-texto-3">
        O que você já tem neste aparelho vai junto para a conta. Seus dados ficam protegidos: só você consegue ver.
      </p>
    </div>
  );
}

function NewPasswordForm() {
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (password.length < MIN_PASSWORD) return setError(`A senha precisa ter pelo menos ${MIN_PASSWORD} caracteres.`);
    setBusy(true);
    setError('');
    try {
      await setNewPassword(password);
      navigate('/', { replace: true });
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="grid gap-4" onSubmit={submit} noValidate>
      <h1 className="text-[26px] font-semibold">Crie uma nova senha</h1>
      <Field label="Nova senha" htmlFor="nova-senha" hint={`Pelo menos ${MIN_PASSWORD} caracteres.`}>
        <input
          id="nova-senha"
          type="password"
          className="field"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoFocus
        />
      </Field>
      {error && <Notice tone="error">{error}</Notice>}
      <Button type="submit" variant="primary" disabled={busy}>
        Salvar nova senha
      </Button>
    </form>
  );
}

export function SyncStatusLine() {
  const { status, lastSyncAt, error, pending } = useSync();
  const time = lastSyncAt ? new Date(lastSyncAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : null;
  if (status === 'syncing') {
    return (
      <span className="inline-flex items-center gap-2 text-texto-2">
        <LoaderCircle size={16} className="animate-spin" /> Sincronizando…
      </span>
    );
  }
  if (status === 'offline') {
    return (
      <span className="inline-flex items-center gap-2 text-poente">
        <CloudOff size={16} /> Sem conexão.{pending ? ` ${pending} alterações serão enviadas quando a internet voltar.` : ''}
      </span>
    );
  }
  if (status === 'error') {
    return (
      <span className="inline-flex items-start gap-2 text-brasa">
        <TriangleAlert size={16} className="mt-0.5 shrink-0" /> Não foi possível sincronizar{error ? `: ${error}` : '.'}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-2 text-oasis">
      <Cloud size={16} /> {time ? `Tudo salvo na nuvem (${time})` : 'Conectado'}
      {pending ? <span className="text-texto-3"> · {pending} para enviar</span> : null}
    </span>
  );
}

function AccountPanel({ email }: { email: string }) {
  const navigate = useNavigate();
  const onboarded = useData((d) => d.settings.onboarded);
  const syncing = useSync((s) => s.status === 'syncing');
  const [leaving, setLeaving] = useState(false);
  const [unsent, setUnsent] = useState(0);

  const signOut = async (force = false) => {
    setLeaving(true);
    try {
      const pending = force ? 0 : await flushBeforeSignOut();
      if (pending > 0) {
        setUnsent(pending);
        return;
      }
      await signOutFromAccount();
      clearLocalAfterSignOut();
      navigate('/boas-vindas', { replace: true });
    } finally {
      setLeaving(false);
    }
  };

  return (
    <div className="grid gap-5">
      <div className="grid gap-1.5">
        <h1 className="text-[26px] font-semibold">Sua conta</h1>
        <p className="text-[14.5px] break-all text-texto-2">{email}</p>
      </div>
      <div className="card grid gap-3 p-4 text-[14px]">
        <SyncStatusLine />
        <Button size="sm" className="justify-self-start" icon={<RefreshCw size={15} />} disabled={syncing} onClick={() => void syncNow()}>
          Sincronizar agora
        </Button>
      </div>
      <Button variant="primary" onClick={() => navigate('/')}>
        {onboarded ? 'Ir para Hoje' : 'Continuar'}
      </Button>
      {unsent > 0 ? (
        <div className="grid gap-3">
          <Notice tone="error">
            {unsent} alterações deste aparelho ainda não chegaram à nuvem (parece que está sem internet). Se sair agora, elas se perdem.
          </Notice>
          <div className="flex flex-wrap gap-2">
            <Button variant="danger" onClick={() => void signOut(true)}>
              Sair mesmo assim
            </Button>
            <Button variant="ghost" onClick={() => setUnsent(0)}>
              Cancelar
            </Button>
          </div>
        </div>
      ) : (
        <Button variant="ghost" icon={<LogOut size={16} />} disabled={leaving} onClick={() => void signOut()}>
          Sair da conta
        </Button>
      )}
      <p className="text-[12.5px] text-texto-3">
        Ao sair, os dados deste aparelho são apagados daqui, mas continuam guardados na sua conta. É só entrar de novo para vê-los.
      </p>
    </div>
  );
}

export function AccountPage() {
  const { ready, user, recovery, verifyingLink, notice } = useAuth();
  if (!ready || verifyingLink) {
    return (
      <Shell>
        <p className="flex items-center gap-2 text-texto-2" role="status">
          <LoaderCircle size={17} className="animate-spin" /> {verifyingLink ? 'Abrindo o link do e-mail…' : 'Carregando…'}
        </p>
      </Shell>
    );
  }
  if (recovery && user) {
    return (
      <Shell>
        <NewPasswordForm />
      </Shell>
    );
  }
  return (
    <Shell>
      {notice && (
        <div className="mb-5">
          <Notice tone={notice.tone}>{notice.text}</Notice>
        </div>
      )}
      {user ? <AccountPanel email={user.email} /> : <SignInForm notice={notice} />}
    </Shell>
  );
}
