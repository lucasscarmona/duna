import { lazy, Suspense, useEffect, type ComponentType, type ReactNode } from 'react';
import { HashRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell';
import { LogoMark } from './components/Logo';
import { TodayPage } from './features/today/TodayPage';
import { purgeTrash } from './store/actions';
import { useData, useHydrated } from './store/store';
import { clearAuthNotice, useAuth } from './sync/auth';

/**
 * Cada tela vira um arquivo à parte, baixado quando a pessoa abre a tela (o
 * service worker guarda todos depois da primeira visita). Hoje fica no
 * arquivo principal, porque é a primeira tela de quem já usa o Duna.
 */
function screen<M>(load: () => Promise<M>, pick: (m: M) => ComponentType) {
  return lazy(async () => {
    const m = await load();
    // Sem o módulo: o arquivo era de uma versão antiga e a página já está recarregando (pwa.ts).
    return { default: m ? pick(m) : Reloading };
  });
}

function Reloading() {
  return null;
}

const LandingPage = screen(() => import('./features/landing/LandingPage'), (m) => m.LandingPage);
const Onboarding = screen(() => import('./features/onboarding/Onboarding'), (m) => m.Onboarding);
const AccountPage = screen(() => import('./features/account/AccountPage'), (m) => m.AccountPage);
const FocusPage = screen(() => import('./features/focus/FocusPage'), (m) => m.FocusPage);
const RoutinePage = screen(() => import('./features/routine/RoutinePage'), (m) => m.RoutinePage);
const AgendaPage = screen(() => import('./features/agenda/AgendaPage'), (m) => m.AgendaPage);
const NotesPage = screen(() => import('./features/notes/NotesPage'), (m) => m.NotesPage);
const TrashPage = screen(() => import('./features/notes/TrashPage'), (m) => m.TrashPage);
const CharacterPage = screen(() => import('./features/character/CharacterPage'), (m) => m.CharacterPage);
const JourneyPage = screen(() => import('./features/character/JourneyPage'), (m) => m.JourneyPage);
const ShopPage = screen(() => import('./features/character/ShopPage'), (m) => m.ShopPage);
const AchievementsPage = screen(() => import('./features/character/AchievementsPage'), (m) => m.AchievementsPage);
const StatsPage = screen(() => import('./features/stats/StatsPage'), (m) => m.StatsPage);
const FriendsPage = screen(() => import('./features/social/FriendsPage'), (m) => m.FriendsPage);
const SettingsPage = screen(() => import('./features/settings/SettingsPage'), (m) => m.SettingsPage);
const NoteEditorPage = screen(() => import('./features/notes/NoteEditorPage'), (m) => m.default);

function Splash() {
  return (
    <div className="grid min-h-dvh place-items-center" aria-busy="true" aria-label="Carregando">
      <LogoMark size={72} className="animate-pulso" />
    </div>
  );
}

/** Telas do app: quem ainda não começou vai para a página inicial. */
function RequireOnboarded({ children }: { children: ReactNode }) {
  const onboarded = useData((d) => d.settings.onboarded);
  if (!onboarded) return <Navigate to="/" replace />;
  return <>{children}</>;
}

/** Na raiz, quem ainda não começou vê a página inicial; quem já usa, o app. */
function ShellGate() {
  const onboarded = useData((d) => d.settings.onboarded);
  const { pathname } = useLocation();
  if (onboarded) return <AppShell />;
  return pathname === '/' ? <LandingPage /> : <Navigate to="/" replace />;
}

/**
 * Abriu o link de "esqueci a senha": leva para a tela de nova senha.
 * O aviso do link do e-mail (ex.: "e-mail confirmado") some ao sair da tela da conta.
 */
function AuthWatcher() {
  const recovery = useAuth((s) => s.recovery);
  const hasNotice = useAuth((s) => s.notice !== null);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  useEffect(() => {
    if (recovery && pathname !== '/conta') navigate('/conta');
  }, [recovery, pathname, navigate]);
  useEffect(() => {
    if (hasNotice && pathname !== '/conta') clearAuthNotice();
  }, [hasNotice, pathname]);
  return null;
}

function MotionPreference() {
  const reduce = useData((d) => d.settings.reduceMotion);
  useEffect(() => {
    if (reduce) document.documentElement.dataset.motion = 'reduce';
    else delete document.documentElement.dataset.motion;
  }, [reduce]);
  return null;
}

export default function App() {
  const hydrated = useHydrated();

  useEffect(() => {
    if (hydrated) purgeTrash();
  }, [hydrated]);

  if (!hydrated) return <Splash />;

  return (
    <HashRouter>
      <MotionPreference />
      <AuthWatcher />
      <Suspense fallback={<Splash />}>
        <Routes>
        <Route path="/inicio" element={<LandingPage />} />
        <Route path="/boas-vindas" element={<Onboarding />} />
        <Route path="/conta" element={<AccountPage />} />
        <Route
          path="/foco"
          element={
            <RequireOnboarded>
              <FocusPage />
            </RequireOnboarded>
          }
        />
        <Route element={<ShellGate />}>
          <Route index element={<TodayPage />} />
          <Route path="rotina" element={<RoutinePage />} />
          <Route path="agenda" element={<AgendaPage />} />
          <Route path="notas" element={<NotesPage />} />
          <Route path="notas/lixeira" element={<TrashPage />} />
          <Route
            path="notas/:id"
            element={<NoteEditorPage />}
          />
          <Route path="personagem" element={<CharacterPage />} />
          <Route path="personagem/jornada" element={<JourneyPage />} />
          <Route path="personagem/loja" element={<ShopPage />} />
          <Route path="personagem/conquistas" element={<AchievementsPage />} />
          <Route path="personagem/estatisticas" element={<StatsPage />} />
          <Route path="amigos" element={<FriendsPage />} />
          <Route path="configuracoes" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
        </Routes>
      </Suspense>
    </HashRouter>
  );
}
