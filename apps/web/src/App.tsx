import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { Layout } from './components/Layout';
import { Landing } from './pages/Landing';
import { Connect } from './pages/Connect';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { hasSupabaseConfig } from './services/supabase';
import { SessionError, SessionLoading } from './components/SessionStatus';

const Setup = lazy(() => import('./pages/Setup').then((m) => ({ default: m.Setup })));
const MissionControl = lazy(() =>
  import('./pages/MissionControl').then((m) => ({ default: m.MissionControl })),
);
const DiscoveryPage = lazy(() =>
  import('./pages/DiscoveryPage').then((m) => ({ default: m.DiscoveryPage })),
);
const AutomationPage = lazy(() =>
  import('./pages/AutomationPage').then((m) => ({ default: m.AutomationPage })),
);
const AssignedPage = lazy(() =>
  import('./pages/AssignedPage').then((m) => ({ default: m.AssignedPage })),
);
const ReviewPage = lazy(() =>
  import('./pages/ReviewPage').then((m) => ({ default: m.ReviewPage })),
);
const MergedPage = lazy(() =>
  import('./pages/MergedPage').then((m) => ({ default: m.MergedPage })),
);
const DroppedPage = lazy(() =>
  import('./pages/DroppedPage').then((m) => ({ default: m.DroppedPage })),
);
const Identity = lazy(() => import('./pages/Identity').then((m) => ({ default: m.Identity })));
const Onboarding = lazy(() =>
  import('./pages/Onboarding').then((m) => ({ default: m.Onboarding })),
);
const Docs = lazy(() => import('./pages/Docs').then((m) => ({ default: m.Docs })));
const OAuthCallback = lazy(() =>
  import('./pages/OAuthCallback').then((m) => ({ default: m.OAuthCallback })),
);
const McpSetupPage = lazy(() => import('./pages/McpSetup'));

function ProtectedRoute({
  children,
  requireOnboarding = true,
}: {
  children: React.ReactNode;
  requireOnboarding?: boolean;
}) {
  const { user, userProfile, loading, profileError, refreshProfile } = useAuth();
  const location = useLocation();

  if (!hasSupabaseConfig()) return <Navigate to="/signin" replace />;
  if (loading) return <SessionLoading />;
  if (!user) return <Navigate to="/signin" replace />;
  if (profileError)
    return <SessionError message={profileError} onRetry={() => void refreshProfile()} />;

  const hasCompletedOnboarding = !!(userProfile?.bio?.trim() && userProfile?.github_handle?.trim());

  if (requireOnboarding && !hasCompletedOnboarding) {
    return <Navigate to="/signin/onboard" replace />;
  }

  if (!requireOnboarding && hasCompletedOnboarding && location.pathname === '/signin/onboard') {
    return <Navigate to="/app" replace />;
  }

  return <>{children}</>;
}

function LandingOrCallback() {
  const { search, hash } = useLocation();
  const { user, loading, profileError, refreshProfile } = useAuth();
  const params = new URLSearchParams(search);
  if (
    !params.has('auth_callback') &&
    !params.has('code') &&
    !params.has('error') &&
    !hash.includes('error=')
  )
    return <Landing />;
  if (loading) return <SessionLoading />;
  if (profileError)
    return <SessionError message={profileError} onRetry={() => void refreshProfile()} />;
  if (user) return <Navigate to="/app" replace />;
  return (
    <SessionError message="Sign-in could not be completed. Please sign in again from this browser. If you cancelled on GitHub, you can safely try again." />
  );
}

function App() {
  return (
    <AuthProvider>
      <BrowserRouter basename={import.meta.env.BASE_URL}>
        <Suspense
          fallback={
            <div className="flex min-h-screen items-center justify-center text-zinc-500 font-mono text-sm">
              Loading...
            </div>
          }
        >
          <Routes>
            <Route path="/" element={<LandingOrCallback />} />
            <Route path="/setup" element={<Setup />} />
            <Route path="/mcp-setup" element={<McpSetupPage />} />
            <Route path="/signin" element={<Connect />} />
            <Route path="/connect" element={<Navigate to="/signin" replace />} />
            <Route path="/oauth/callback/:provider" element={<OAuthCallback />} />

            <Route path="/docs" element={<Docs />}>
              <Route index element={<Navigate to="01_welcome_to_scout" replace />} />
              <Route path="*" element={<Docs />} />
            </Route>

            <Route
              path="/signin/onboard"
              element={
                <ProtectedRoute requireOnboarding={false}>
                  <Onboarding />
                </ProtectedRoute>
              }
            />
            <Route path="/onboarding" element={<Navigate to="/signin/onboard" replace />} />

            <Route
              path="/app"
              element={
                <ProtectedRoute requireOnboarding={true}>
                  <Layout />
                </ProtectedRoute>
              }
            >
              <Route element={<MissionControl />}>
                <Route index element={<Navigate to="discovery" replace />} />
                <Route path="discovery" element={<DiscoveryPage />} />
                <Route path="automation" element={<AutomationPage />} />
                <Route path="assigned" element={<AssignedPage />} />
                <Route path="review" element={<ReviewPage />} />
                <Route path="merged" element={<MergedPage />} />
                <Route path="dropped" element={<DroppedPage />} />
                {/* Legacy redirect */}
                <Route path="pipeline" element={<Navigate to="/app/automation" replace />} />
              </Route>
              <Route path="identity" element={<Identity />} />
            </Route>

            {/* Catch-all redirect */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
