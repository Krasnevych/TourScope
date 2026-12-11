import SourcesPage from './pages/SourcesPage'
import ComparisonPage from './pages/ComparisonPage'
import { useEffect, type ReactNode } from 'react'
import { Routes, Route, Navigate, useLocation, Link, type Location } from 'react-router-dom'
import { LoaderCircle } from 'lucide-react'
import DashboardPage from './pages/DashboardPage'
import AuthPage from './pages/AuthPage'
import SettingsPage from './pages/SettingsPage'
import ReportsPage from './pages/ReportsPage'
import { ToastViewport } from './components/ui/toast'
import { useAppStore } from './store/useAppStore'
import { useAuthStore } from './store/useAuthStore'

function HomePage() {
  return <DashboardPage />
}

function AuthLoading() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-app-background text-app-foreground">
      <div className="flex items-center gap-3 text-sm font-semibold text-app-muted">
        <LoaderCircle className="h-5 w-5 animate-spin" strokeWidth={2.4} />
        Завантаження сесії...
      </div>
    </main>
  )
}

function RequireAuth({ children }: { children: ReactNode }) {
  const location = useLocation()
  const status = useAuthStore((state) => state.status)

  if (status === 'idle' || status === 'loading') {
    return <AuthLoading />
  }

  if (status !== 'authenticated') {
    return <Navigate replace state={{ from: location }} to="/login" />
  }

  return children
}

interface RouteState {
  from?: Location
}

function GuestOnly({ children }: { children: ReactNode }) {
  const location = useLocation()
  const status = useAuthStore((state) => state.status)

  // Don't unmount children while a login/register request is in-flight —
  // AuthPage manages its own loading state (spinner on the submit button).
  // Unmounting here would clear the form fields and look like a page reload.
  if (status === 'authenticated') {
    const from = (location.state as RouteState | null)?.from?.pathname ?? '/dashboard'
    return <Navigate replace to={from} />
  }

  return children
}

export default function App() {
  const theme = useAppStore((state) => state.theme)
  const loadPreferences = useAppStore((state) => state.loadPreferences)
  const loadUser = useAuthStore((state) => state.loadUser)
  const status = useAuthStore((state) => state.status)

  useEffect(() => {
    const root = document.documentElement

    root.dataset.theme = theme
    root.classList.toggle('dark', theme === 'dark')
    root.style.colorScheme = theme === 'dark' ? 'dark' : 'light'
  }, [theme])

  useEffect(() => {
    void loadUser()
  }, [loadUser])

  useEffect(() => {
    if (status === 'authenticated') {
      void loadPreferences()
    }
  }, [loadPreferences, status])

  return (
    <>
      <Routes>
        <Route
          path="/login"
          element={
            <GuestOnly>
              <AuthPage />
            </GuestOnly>
          }
        />
        <Route
          path="/signup"
          element={
            <GuestOnly>
              <AuthPage mode="register" />
            </GuestOnly>
          }
        />
        <Route
          path="/"
          element={
            <RequireAuth>
              <HomePage />
            </RequireAuth>
          }
        />
        <Route
          path="/dashboard"
          element={
            <RequireAuth>
              <DashboardPage />
            </RequireAuth>
          }
        />
        <Route
          path="/regions"
          element={
            <RequireAuth>
              <SourcesPage />
            </RequireAuth>
          }
        />
        <Route
          path="/reports"
          element={
            <RequireAuth>
              <ReportsPage />
            </RequireAuth>
          }
        />
        <Route
          path="/compare"
          element={
            <RequireAuth>
              <ComparisonPage />
            </RequireAuth>
          }
        />
        <Route path="/trends" element={<Navigate replace to="/reports" />} />
        <Route
          path="/settings"
          element={
            <RequireAuth>
              <SettingsPage />
            </RequireAuth>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      {status === 'authenticated' && (
        <nav
          className="fixed bottom-0 left-0 right-0 z-40 flex justify-around border-t border-app-border bg-app-surface p-3 text-xs lg:hidden"
          aria-label="Мобільна навігація"
        >
          <Link to="/dashboard">Аналітика</Link>
          <Link to="/compare">Порівняння</Link>
          <Link to="/regions">Джерела</Link>
          <Link to="/reports">Звіти</Link>
          <Link to="/settings">Налаштування</Link>
        </nav>
      )}
      <ToastViewport />
    </>
  )
}
