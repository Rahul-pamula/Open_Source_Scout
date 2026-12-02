import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { Layout } from './components/Layout';
import { Landing } from './pages/Landing';
import { Setup } from './pages/Setup';
import { Connect } from './pages/Connect';
import { MissionControl } from './pages/MissionControl';
import { DiscoveryPage } from './pages/DiscoveryPage';
import { AutomationPage } from './pages/AutomationPage';
import { AssignedPage } from './pages/AssignedPage';
import { ReviewPage } from './pages/ReviewPage';
import { MergedPage } from './pages/MergedPage';
import { DroppedPage } from './pages/DroppedPage';
import { Identity } from './pages/Identity';
import { Onboarding } from './pages/Onboarding';
import { Docs } from './pages/Docs';
import { OAuthCallback } from './pages/OAuthCallback';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { hasSupabaseConfig } from './services/supabase';
import McpSetupPage from './pages/McpSetup';

function ProtectedRoute({
  children,
  requireOnboarding = true,
}: {
  children: React.ReactNode;
  requireOnboarding?: boolean;
}) {
  const { user, userProfile, loading } = useAuth();
  const location = useLocation();

  if (!hasSupabaseConfig()) return <Navigate to="/signin" replace />;
  if (loading)
    return (
      <div className="flex min-h-screen items-center justify-center text-zinc-500 font-mono text-sm">
        Loading session...
      </div>
    );
  if (!user) return <Navigate to="/signin" replace />;

  const hasCompletedOnboarding = !!(userProfile?.bio?.trim() && userProfile?.github_handle?.trim());

  if (requireOnboarding && !hasCompletedOnboarding) {
    return <Navigate to="/signin/onboard" replace />;
  }

  if (!requireOnboarding && hasCompletedOnboarding && location.pathname === '/signin/onboard') {
    return <Navigate to="/app" replace />;
  }

  return <>{children}</>;
}

function App() {
  return (
    <AuthProvider>
      <BrowserRouter basename={import.meta.env.BASE_URL}>
        <Routes>
          <Route path="/" element={<Landing />} />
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
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
