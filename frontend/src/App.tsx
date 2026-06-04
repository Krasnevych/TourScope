import { useEffect, type ReactNode } from 'react'
import { Routes, Route, Navigate, useLocation, type Location } from 'react-router-dom'
import { LoaderCircle, MapPin } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import DashboardPage from './pages/DashboardPage'
import AuthPage from './pages/AuthPage'
import SettingsPage from './pages/SettingsPage'
import ReportsPage from './pages/ReportsPage'
import { AppBrandLink, AppSidebar } from './components/layout/AppSidebar'
import { Card } from './components/ui/card'
import { ToastViewport } from './components/ui/toast'
import { getRegions } from './api/forecast'
import { useAppStore } from './store/useAppStore'
import { useAuthStore } from './store/useAuthStore'

function HomePage() {
  return <DashboardPage />
}

function RegionsPage() {
  const regionsQuery = useQuery({
    queryKey: ['regions'],
    queryFn: getRegions,
  })

  return (
    <main className="min-h-screen bg-app-surface-muted text-app-foreground">
      <div className="min-h-screen lg:grid lg:grid-cols-[240px_minmax(0,1fr)]">
        <AppSidebar />

        <div className="min-w-0">
          <header className="sticky top-0 z-20 border-b border-app-border bg-app-surface/95 px-4 backdrop-blur sm:px-6 lg:px-8">
            <div className="flex min-h-[64px] items-center">
              <div className="min-w-0">
                <div className="mb-2 lg:hidden">
                  <AppBrandLink />
                </div>
                <h1 className="truncate text-xl font-bold tracking-normal text-app-foreground">
                  Джерела даних
                </h1>
                <p className="mt-1 hidden text-sm text-app-muted sm:block">
                  Регіони, доступні для прогнозування з API
                </p>
              </div>
            </div>
          </header>

          <div className="mx-auto grid w-full max-w-[1280px] gap-6 px-4 py-8 sm:px-6 lg:px-8">
            {regionsQuery.isLoading ? (
              <Card className="p-6">
                <div className="flex items-center gap-3 text-sm font-semibold text-app-muted">
                  <LoaderCircle className="h-5 w-5 animate-spin" strokeWidth={2.4} />
                  Завантаження регіонів...
                </div>
              </Card>
            ) : regionsQuery.isError ? (
              <Card className="p-6">
                <p className="text-sm font-medium text-red-600">
                  Не вдалося завантажити регіони з сервера.
                </p>
              </Card>
            ) : (
              <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {(regionsQuery.data ?? []).map((region) => (
                  <Card key={region.id} className="rounded-[10px] p-5 shadow-none">
                    <div className="flex items-start gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[8px] bg-amber-100 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300">
                        <MapPin className="h-5 w-5" strokeWidth={2.3} />
                      </span>
                      <div className="min-w-0">
                        <h2 className="truncate text-lg font-extrabold text-[#102145] dark:text-app-foreground">
                          {region.nameUk || region.nameEn}
                        </h2>
                        <p className="mt-1 text-sm font-medium text-app-muted">
                          {region.capitalCity}
                        </p>
                        <p className="mt-4 text-xs font-semibold uppercase tracking-normal text-app-muted">
                          {region.latitude.toFixed(3)}, {region.longitude.toFixed(3)}
                        </p>
                      </div>
                    </div>
                  </Card>
                ))}
              </section>
            )}
          </div>
        </div>
      </div>
    </main>
  )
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
              <RegionsPage />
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
      <ToastViewport />
    </>
  )
}
