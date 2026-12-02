import { lazy, Suspense, useEffect, type ReactNode } from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell';
import { LogoMark } from './components/Logo';
import { AgendaPage } from './features/agenda/AgendaPage';
import { CharacterPage } from './features/character/CharacterPage';
import { NotesPage } from './features/notes/NotesPage';
import { TrashPage } from './features/notes/TrashPage';
import { Onboarding } from './features/onboarding/Onboarding';
import { RoutinePage } from './features/routine/RoutinePage';
import { SettingsPage } from './features/settings/SettingsPage';
import { TodayPage } from './features/today/TodayPage';
import { purgeTrash } from './store/actions';
import { useData, useHydrated } from './store/store';

const NoteEditorPage = lazy(() => import('./features/notes/NoteEditorPage'));

function Splash() {
  return (
    <div className="grid min-h-dvh place-items-center" aria-busy="true" aria-label="Carregando">
      <LogoMark size={72} className="animate-pulso" />
    </div>
  );
}

function RequireOnboarded({ children }: { children: ReactNode }) {
  const onboarded = useData((d) => d.settings.onboarded);
  if (!onboarded) return <Navigate to="/boas-vindas" replace />;
  return <>{children}</>;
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
      <Routes>
        <Route path="/boas-vindas" element={<Onboarding />} />
        <Route
          element={
            <RequireOnboarded>
              <AppShell />
            </RequireOnboarded>
          }
        >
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
          <Route path="configuracoes" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </HashRouter>
  );
}
