import { lazy, Suspense, useEffect, type ReactNode } from 'react';
import { HashRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell';
import { LogoMark } from './components/Logo';
import { AccountPage } from './features/account/AccountPage';
import { AgendaPage } from './features/agenda/AgendaPage';
import { FocusPage } from './features/focus/FocusPage';
import { AchievementsPage } from './features/character/AchievementsPage';
import { CharacterPage } from './features/character/CharacterPage';
import { JourneyPage } from './features/character/JourneyPage';
import { LandingPage } from './features/landing/LandingPage';
import { ShopPage } from './features/character/ShopPage';
import { NotesPage } from './features/notes/NotesPage';
import { TrashPage } from './features/notes/TrashPage';
import { Onboarding } from './features/onboarding/Onboarding';
import { RoutinePage } from './features/routine/RoutinePage';
import { SettingsPage } from './features/settings/SettingsPage';
import { FriendsPage } from './features/social/FriendsPage';
import { StatsPage } from './features/stats/StatsPage';
import { TodayPage } from './features/today/TodayPage';
import { purgeTrash } from './store/actions';
import { useData, useHydrated } from './store/store';
import { clearAuthNotice, useAuth } from './sync/auth';

const NoteEditorPage = lazy(() => import('./features/notes/NoteEditorPage'));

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
            element={
              <Suspense fallback={<div className="p-8 text-texto-3">Abrindo nota…</div>}>
                <NoteEditorPage />
              </Suspense>
            }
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
    </HashRouter>
  );
}
