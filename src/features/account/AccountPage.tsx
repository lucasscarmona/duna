import { ChevronLeft, CircleCheck, Cloud, CloudOff, LoaderCircle, LogOut, MailCheck, RefreshCw, TriangleAlert } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { GoogleLogo } from '../../components/GoogleLogo';
import { Lockup } from '../../components/Logo';
import { Button } from '../../components/ui/Button';
import { Field, PasswordInput, Segmented } from '../../components/ui/controls';
import { PRIVACY_URL } from '../../lib/links';
import { useData } from '../../store/store';
import {
  authErrorMessage,
  clearAuthNotice,
  CONFIRMED_TEXT,
  isEmailNotConfirmed,
  resendConfirmation,
  sendPasswordReset,
  setNewPassword,
  signIn,
  signInWithGoogle,
  signInWithGoogleIdToken,
  signOutFromAccount,
  signUp,
  useAuth,
  type AuthNotice,
} from '../../sync/auth';
import { clearLocalAfterSignOut, deleteAccount, flushBeforeSignOut, syncNow, useSync } from '../../sync/engine';
import { disablePushForSignOut } from '../../sync/push';
import { createNonce, GOOGLE_CLIENT_ID, loadGoogleIdentity, prefersRedirectLogin } from '../../sync/googleIdentity';
import { useWaitForConfirmation, type PendingCredentials } from './useWaitForConfirmation';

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

/**
 * "Continuar com o Google". Usa o botão do próprio Google, que mostra
 * "meuduna.com" na janela de login. Se ele não carregar (ou no app instalado
 * no iPhone), usa o login por redirecionamento, com um botão no mesmo padrão.
 */
function GoogleButton() {
  const navigate = useNavigate();
  const slot = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<'loading' | 'google' | 'redirect'>(() => (prefersRedirectLogin() ? 'redirect' : 'loading'));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const redirect = async () => {
    setError('');
    clearAuthNotice();
    setBusy(true);
    try {
      await signInWithGoogle(); // o navegador sai da página aqui
    } catch (err) {
      setError(authErrorMessage(err));
      setBusy(false);
    }
  };

  useEffect(() => {
    if (mode !== 'loading') return;
    let cancelled = false;

    const finish = async (credential: string, nonce: string) => {
      setError('');
      clearAuthNotice();
      setBusy(true);
      try {
        await signInWithGoogleIdToken(credential, nonce);
        await syncNow();
        navigate('/', { replace: true });
      } catch (err) {
        setError(authErrorMessage(err));
        setBusy(false);
      }
    };

    void (async () => {
      try {
        const google = await loadGoogleIdentity();
        const nonce = await createNonce();
        const el = slot.current;
        if (cancelled || !el) return;
        google.initialize({
          client_id: GOOGLE_CLIENT_ID,
          nonce: nonce.hashed,
          ux_mode: 'popup',
          auto_select: false,
          itp_support: true,
          use_fedcm_for_button: true,
          context: 'signin',
          callback: (res) => void finish(res.credential, nonce.raw),
          // Janela bloqueada pelo navegador: vai pelo redirecionamento.
          error_callback: (err) => {
            if (err?.type === 'popup_failed_to_open') setMode('redirect');
          },
        });
        const width = Math.round(Math.min(400, Math.max(220, el.parentElement?.clientWidth ?? 320)));
        google.renderButton(el, {
          type: 'standard',
          theme: 'filled_black',
          size: 'large',
          text: 'continue_with',
          shape: 'rectangular',
          logo_alignment: 'center',
          width,
          locale: 'pt-BR',
        });
        setMode('google');
      } catch {
        if (!cancelled) setMode('redirect');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [mode, navigate]);

  return (
    <div className="grid gap-2">
      {mode === 'redirect' ? (
        <button
          type="button"
          onClick={() => void redirect()}
          disabled={busy}
          className="inline-flex h-11 w-full items-center justify-center gap-3 rounded-xl border border-[#8e918f] bg-[#131314] px-4 text-[14.5px] font-medium text-[#e3e3e3] transition-colors hover:bg-[#1f1f21] disabled:opacity-60"
        >
          {busy ? <LoaderCircle size={18} className="animate-spin" /> : <GoogleLogo size={18} />}
          Continuar com o Google
        </button>
      ) : (
        <div className="relative flex min-h-11 items-center justify-center">
          {mode === 'loading' && <span className="absolute inset-0 animate-pulse rounded-xl bg-pedra-2" aria-hidden="true" />}
          <div ref={slot} className={busy ? 'pointer-events-none opacity-50' : undefined} />
          {busy && (
            <span className="absolute inset-0 grid place-items-center" role="status">
              <LoaderCircle size={20} className="animate-spin text-texto" />
              <span className="sr-only">Entrando…</span>
            </span>
          )}
        </div>
      )}
      {error && <Notice tone="error">{error}</Notice>}
    </div>
  );
}

/** Conta criada: esperando o e-mail ser confirmado (aqui ou em outro aparelho). */
function WaitingConfirmation({
  email,
  busy,
  error,
  info,
  onResend,
  onCancel,
}: {
  email: string;
  busy: boolean;
  error: string;
  info: string;
  onResend: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="grid gap-5">
      <div className="grid gap-3">
        <span className="grid size-12 place-items-center rounded-2xl bg-ouro/12 text-ouro">
          <MailCheck size={24} aria-hidden="true" />
        </span>
        <h1 className="text-[26px] font-semibold">Confirme seu e-mail</h1>
        <p className="text-[15px] text-texto-2">
          Enviamos um link para <strong className="break-all text-texto">{email}</strong>. Olhe também no spam.
        </p>
      </div>
      <p className="inline-flex items-center gap-2 text-[14px] text-texto-3" role="status">
        <LoaderCircle size={16} className="animate-spin" /> Esperando a confirmação…
      </p>
      {error && <Notice tone="error">{error}</Notice>}
      {info && <Notice tone="ok">{info}</Notice>}
      <div className="flex flex-wrap gap-x-5 gap-y-2">
        <button type="button" onClick={onResend} disabled={busy} className="text-[14px] text-ouro hover:underline disabled:opacity-50">
          Reenviar e-mail
        </button>
        <button type="button" onClick={onCancel} className="text-[14px] text-texto-2 hover:text-texto hover:underline">
          Usar outro e-mail
        </button>
      </div>
    </div>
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
  /** Conta criada mas ainda não confirmada: esta tela espera a confirmação. */
  const [waiting, setWaiting] = useState<PendingCredentials | null>(null);

  useWaitForConfirmation(
    waiting,
    () => {
      useAuth.setState({ notice: { tone: 'ok', text: CONFIRMED_TEXT } });
      void syncNow();
    },
    (err) => {
      setWaiting(null);
      setError(authErrorMessage(err));
    },
  );

  const reset = () => {
    setError('');
    setInfo('');
    clearAuthNotice();
  };

  const startWaiting = () => {
    setWaiting({ email: email.trim(), password });
    setMode('entrar');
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
        if (needsConfirmation) startWaiting();
        else {
          await syncNow();
          navigate('/', { replace: true });
        }
      }
    } catch (err) {
      if (isEmailNotConfirmed(err)) startWaiting();
      else setError(authErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    reset();
    const to = waiting?.email ?? email.trim();
    if (!to) return setError('Digite seu e-mail acima e clique de novo em "Reenviar e-mail de confirmação".');
    setBusy(true);
    try {
      await resendConfirmation(to);
      setInfo(`Enviamos um novo link para ${to}. Olhe também a caixa de spam.`);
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
      setInfo('Se existir uma conta com esse e-mail, enviamos um link para criar uma nova senha.');
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (waiting) {
    return (
      <WaitingConfirmation
        email={waiting.email}
        busy={busy}
        error={error}
        info={info}
        onResend={() => void resend()}
        onCancel={() => {
          setWaiting(null);
          setPassword('');
          reset();
        }}
      />
    );
  }

  return (
    <div className="grid gap-5">
      <div className="grid gap-1.5">
        <h1 className="text-[26px] font-semibold">{mode === 'entrar' ? 'Entrar na sua conta' : 'Criar sua conta'}</h1>
        <p className="text-[14.5px] text-texto-2">
          Com uma conta, sua rotina, agenda, notas e personagem ficam salvos na nuvem e aparecem em qualquer aparelho. É grátis.
        </p>
      </div>
      <GoogleButton />
      <div className="flex items-center gap-3 text-[12.5px] text-texto-3">
        <span className="h-px flex-1 bg-linha" aria-hidden="true" />
        ou com e-mail
        <span className="h-px flex-1 bg-linha" aria-hidden="true" />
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
          <PasswordInput
            id="conta-senha"
            autoComplete={mode === 'entrar' ? 'current-password' : 'new-password'}
            value={password}
            onChange={setPassword}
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
            {notice?.offerResend && (
              <button type="button" onClick={resend} disabled={busy} className="text-[14px] text-ouro hover:underline disabled:opacity-50">
                Reenviar e-mail de confirmação
              </button>
            )}
          </div>
        )}
      </form>
      <p className="text-[12.5px] text-texto-3">
        O que você já tem neste aparelho vai junto para a conta. Seus dados ficam protegidos: outras pessoas não têm acesso a eles. Ao criar uma
        conta, você concorda com a{' '}
        <a href={PRIVACY_URL} target="_blank" rel="noopener" className="text-texto-2 underline hover:text-texto">
          política de privacidade
        </a>
        .
      </p>
    </div>
  );
}

/** O link de confirmação foi aberto neste aparelho (sem entrar na conta aqui). */
function EmailConfirmed({ onSignInHere }: { onSignInHere: () => void }) {
  return (
    <div className="grid gap-5">
      <div className="grid gap-3">
        <span className="grid size-12 place-items-center rounded-2xl bg-oasis/14 text-oasis">
          <CircleCheck size={26} aria-hidden="true" />
        </span>
        <h1 className="text-[26px] font-semibold">E-mail confirmado!</h1>
        <p className="text-[15px] text-texto-2">
          Pode fechar esta página e voltar para o Duna onde você criou a conta: <strong className="text-texto">ele entra sozinho</strong>.
        </p>
        <p className="text-[14px] text-texto-3">Fechou aquela tela? Sem problema: é só entrar com seu e-mail e senha.</p>
      </div>
      <Button variant="ghost" className="justify-self-start" onClick={onSignInHere}>
        Entrar neste aparelho
      </Button>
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
        <PasswordInput id="nova-senha" autoComplete="new-password" value={password} onChange={setPassword} autoFocus />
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
      // Este aparelho para de receber os lembretes da conta.
      await disablePushForSignOut();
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
      <DeleteAccount />
    </div>
  );
}

const DELETE_WORD = 'EXCLUIR';

/** Excluir a conta (LGPD): pede para digitar EXCLUIR antes, porque não tem volta. */
function DeleteAccount() {
  const navigate = useNavigate();
  const onboarded = useData((d) => d.settings.onboarded);
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const confirmed = typed.trim().toUpperCase() === DELETE_WORD;

  const close = () => {
    setOpen(false);
    setTyped('');
    setError('');
  };

  const confirm = async () => {
    if (!confirmed) return;
    setBusy(true);
    setError('');
    try {
      await deleteAccount();
      await disablePushForSignOut();
      navigate('/boas-vindas', { replace: true });
    } catch (err) {
      setError(authErrorMessage(err));
      setBusy(false);
    }
  };

  if (!open) {
    return (
      <div className="border-t border-linha pt-4">
        <button type="button" onClick={() => setOpen(true)} className="text-[14px] text-brasa hover:underline">
          Excluir minha conta
        </button>
      </div>
    );
  }

  return (
    <section className="card grid gap-3 border-brasa/45 p-4" aria-labelledby="excluir-titulo">
      <h2 id="excluir-titulo" className="text-[17px] font-semibold">
        Excluir minha conta
      </h2>
      <p className="text-[14px] text-texto-2">
        Isso apaga sua conta e tudo o que está nela (rotina, histórico, agenda, notas, personagem e XP) na nuvem e neste aparelho.{' '}
        <strong className="text-texto">Não tem como desfazer.</strong>
      </p>
      {onboarded && (
        <p className="text-[14px] text-texto-2">
          Quer guardar uma cópia? Baixe o backup em{' '}
          <Link to="/configuracoes" className="text-ouro hover:underline">
            Configurações
          </Link>{' '}
          antes.
        </p>
      )}
      <Field label={`Para confirmar, digite ${DELETE_WORD}`} htmlFor="excluir-confirmacao">
        <input
          id="excluir-confirmacao"
          className="field"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && void confirm()}
        />
      </Field>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="flex flex-wrap gap-2">
        <Button
          variant="danger"
          disabled={!confirmed || busy}
          icon={busy ? <LoaderCircle size={16} className="animate-spin" /> : undefined}
          onClick={() => void confirm()}
        >
          Excluir conta para sempre
        </Button>
        <Button variant="ghost" disabled={busy} onClick={close}>
          Cancelar
        </Button>
      </div>
    </section>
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
  if (!user && notice?.emailConfirmed) {
    return (
      <Shell>
        <EmailConfirmed onSignInHere={clearAuthNotice} />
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
