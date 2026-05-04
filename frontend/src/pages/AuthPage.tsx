import { useEffect, useId, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  Eye,
  EyeOff,
  LoaderCircle,
  LockKeyhole,
  Mail,
  PieChart,
  UserRound,
} from 'lucide-react'
import { Button } from '../components/ui/button'
import { cn } from '../lib/cn'
import { useAuthStore } from '../store/useAuthStore'

interface AuthPageProps {
  mode?: 'login' | 'register'
}

type AuthField = 'email' | 'firstName' | 'lastName' | 'password'

type AuthFieldErrors = Partial<Record<AuthField, string>>

const panelImage =
  'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1200&q=85'

function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
}

export default function AuthPage({ mode = 'login' }: AuthPageProps) {
  const emailId = useId()
  const passwordId = useId()
  const firstNameId = useId()
  const lastNameId = useId()
  const rememberId = useId()
  const signIn = useAuthStore((state) => state.signIn)
  const signUp = useAuthStore((state) => state.signUp)
  const status = useAuthStore((state) => state.status)
  const storeError = useAuthStore((state) => state.error)
  const clearError = useAuthStore((state) => state.clearError)
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(true)
  const [showPassword, setShowPassword] = useState(false)
  const [localError, setLocalError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<AuthFieldErrors>({})
  const isRegistering = mode === 'register'
  const isSubmitting = status === 'loading'
  const error = localError ?? storeError

  useEffect(() => {
    clearError()
    setLocalError(null)
    setFieldErrors({})
  }, [clearError, mode])

  function updateField(field: AuthField, value: string): void {
    setFieldErrors((current) => ({ ...current, [field]: undefined }))

    if (field === 'email') {
      setEmail(value)
    } else if (field === 'password') {
      setPassword(value)
    } else if (field === 'firstName') {
      setFirstName(value)
    } else {
      setLastName(value)
    }
  }

  function validateForm(): boolean {
    const nextErrors: AuthFieldErrors = {}

    if (isRegistering && firstName.trim().length < 2) {
      nextErrors.firstName = 'First name should contain at least 2 characters.'
    }

    if (isRegistering && lastName.trim().length < 2) {
      nextErrors.lastName = 'Last name should contain at least 2 characters.'
    }

    if (!isValidEmail(email.trim())) {
      nextErrors.email = 'Enter a valid email address.'
    }

    if (password.length < 8) {
      nextErrors.password = 'Password should contain at least 8 characters.'
    }

    setFieldErrors(nextErrors)

    if (Object.keys(nextErrors).length > 0) {
      setLocalError('Please fix the highlighted fields.')
      return false
    }

    return true
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    setLocalError(null)

    if (!validateForm()) return

    try {
      if (isRegistering) {
        await signUp(
          {
            email: email.trim(),
            firstName: firstName.trim(),
            lastName: lastName.trim(),
            name: `${firstName.trim()} ${lastName.trim()}`,
            password,
          },
          remember,
        )
      } else {
        await signIn({ email: email.trim(), password }, remember)
      }
      // Navigation is handled by GuestOnly in App.tsx once status becomes 'authenticated'
    } catch {
      // Store already exposes the backend error message via storeError.
    }
  }

  function handleForgotPassword(): void {
    setLocalError('Password reset is not configured for this backend yet.')
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-app-surface-muted px-4 py-8 text-app-foreground sm:px-6 lg:px-8">
      <section className="grid w-full max-w-[1200px] overflow-hidden rounded-[28px] bg-app-surface shadow-[0_26px_80px_rgba(15,23,42,0.14)] md:min-h-[756px] md:grid-cols-2">
        <aside className="relative hidden min-h-[756px] overflow-hidden md:block">
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-cover bg-center"
            style={{ backgroundImage: `url(${panelImage})` }}
          />
          <div className="absolute inset-0 bg-app-foreground/70" />
          <div className="relative z-10 flex h-full flex-col justify-between p-12 text-white">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur">
                <PieChart className="h-6 w-6" strokeWidth={2.4} />
              </span>
              <span className="text-sm font-semibold uppercase tracking-[0.16em]">FlowTrip</span>
            </div>

            <div className="max-w-[430px] pb-4">
              <h1 className="text-5xl font-bold leading-[1.08] tracking-normal">
                Tourism demand forecasting made simple.
              </h1>
              <p className="mt-7 text-lg leading-8 text-white/80">
                Access powerful analytics, predict trends, and optimize tourism strategy with
                data-driven insights.
              </p>
            </div>
          </div>
        </aside>

        <div className="flex min-h-[640px] items-center justify-center px-5 py-10 sm:px-10 lg:px-16">
          <div className="w-full max-w-[420px]">
            <div className="mb-8 flex items-center justify-center gap-3 md:hidden">
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-primary-600 text-white">
                <PieChart className="h-6 w-6" strokeWidth={2.4} />
              </span>
              <span className="text-sm font-semibold uppercase tracking-[0.16em] text-app-muted">
                FlowTrip
              </span>
            </div>

            <header className="mb-10 text-center">
              <h2 className="text-3xl font-bold tracking-normal text-app-foreground">
                {isRegistering ? 'Create Account' : 'Welcome Back'}
              </h2>
              <p className="mt-3 text-sm font-medium text-app-muted">
                {isRegistering
                  ? 'Create your account to start forecasting demand'
                  : 'Enter your email and password to access your account'}
              </p>
            </header>

            <form className="grid gap-6" onSubmit={handleSubmit}>
              {isRegistering ? (
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="grid gap-2">
                    <label
                      className="text-sm font-semibold text-app-foreground"
                      htmlFor={firstNameId}
                    >
                      First name
                    </label>
                    <div className="relative">
                      <UserRound className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-app-muted" />
                      <input
                        autoComplete="given-name"
                        aria-invalid={Boolean(fieldErrors.firstName)}
                        className={cn(
                          'h-12 w-full rounded-lg border bg-app-surface-muted px-12 text-sm font-medium text-app-foreground outline-none transition focus:bg-app-surface focus:ring-2',
                          fieldErrors.firstName
                            ? 'border-red-300 focus:border-red-500 focus:ring-red-100'
                            : 'border-transparent focus:border-primary-500 focus:ring-primary-100',
                        )}
                        id={firstNameId}
                        minLength={2}
                        placeholder="First name"
                        required
                        type="text"
                        value={firstName}
                        onChange={(event) => updateField('firstName', event.target.value)}
                      />
                    </div>
                    {fieldErrors.firstName ? (
                      <p className="text-xs font-semibold text-red-600">
                        {fieldErrors.firstName}
                      </p>
                    ) : null}
                  </div>

                  <div className="grid gap-2">
                    <label
                      className="text-sm font-semibold text-app-foreground"
                      htmlFor={lastNameId}
                    >
                      Last name
                    </label>
                    <div className="relative">
                      <UserRound className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-app-muted" />
                      <input
                        autoComplete="family-name"
                        aria-invalid={Boolean(fieldErrors.lastName)}
                        className={cn(
                          'h-12 w-full rounded-lg border bg-app-surface-muted px-12 text-sm font-medium text-app-foreground outline-none transition focus:bg-app-surface focus:ring-2',
                          fieldErrors.lastName
                            ? 'border-red-300 focus:border-red-500 focus:ring-red-100'
                            : 'border-transparent focus:border-primary-500 focus:ring-primary-100',
                        )}
                        id={lastNameId}
                        minLength={2}
                        placeholder="Last name"
                        required
                        type="text"
                        value={lastName}
                        onChange={(event) => updateField('lastName', event.target.value)}
                      />
                    </div>
                    {fieldErrors.lastName ? (
                      <p className="text-xs font-semibold text-red-600">
                        {fieldErrors.lastName}
                      </p>
                    ) : null}
                  </div>
                </div>
              ) : null}

              <div className="grid gap-2">
                <label className="text-sm font-semibold text-app-foreground" htmlFor={emailId}>
                  Email
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-app-muted" />
                  <input
                    autoComplete="email"
                    aria-invalid={Boolean(fieldErrors.email)}
                    className={cn(
                      'h-12 w-full rounded-lg border bg-app-surface-muted px-12 text-sm font-medium text-app-foreground outline-none transition focus:bg-app-surface focus:ring-2',
                      fieldErrors.email
                        ? 'border-red-300 focus:border-red-500 focus:ring-red-100'
                        : 'border-transparent focus:border-primary-500 focus:ring-primary-100',
                    )}
                    id={emailId}
                    placeholder="Enter your email"
                    required
                    type="email"
                    value={email}
                    onChange={(event) => updateField('email', event.target.value)}
                  />
                </div>
                {fieldErrors.email ? (
                  <p className="text-xs font-semibold text-red-600">{fieldErrors.email}</p>
                ) : null}
              </div>

              <div className="grid gap-2">
                <label className="text-sm font-semibold text-app-foreground" htmlFor={passwordId}>
                  Password
                </label>
                <div className="relative">
                  <LockKeyhole className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-app-muted" />
                  <input
                    autoComplete={isRegistering ? 'new-password' : 'current-password'}
                    aria-invalid={Boolean(fieldErrors.password)}
                    className={cn(
                      'h-12 w-full rounded-lg border bg-app-surface-muted px-12 pr-14 text-sm font-medium text-app-foreground outline-none transition focus:bg-app-surface focus:ring-2',
                      fieldErrors.password
                        ? 'border-red-300 focus:border-red-500 focus:ring-red-100'
                        : 'border-transparent focus:border-primary-500 focus:ring-primary-100',
                    )}
                    id={passwordId}
                    minLength={8}
                    placeholder="Enter your password"
                    required
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(event) => updateField('password', event.target.value)}
                  />
                  <button
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-4 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-app-muted transition hover:bg-app-surface hover:text-app-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
                    title={showPassword ? 'Hide password' : 'Show password'}
                    type="button"
                    onClick={() => setShowPassword((current) => !current)}
                  >
                    {showPassword ? (
                      <EyeOff className="h-5 w-5" strokeWidth={2.1} />
                    ) : (
                      <Eye className="h-5 w-5" strokeWidth={2.1} />
                    )}
                  </button>
                </div>
                {fieldErrors.password ? (
                  <p className="text-xs font-semibold text-red-600">{fieldErrors.password}</p>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <label
                  className="inline-flex items-center gap-2 text-sm font-medium text-app-muted"
                  htmlFor={rememberId}
                >
                  <input
                    checked={remember}
                    className="h-4 w-4 rounded border-app-border text-primary-600 focus:ring-primary-500"
                    id={rememberId}
                    type="checkbox"
                    onChange={(event) => setRemember(event.target.checked)}
                  />
                  Remember me
                </label>

                {!isRegistering ? (
                  <button
                    className="text-sm font-semibold text-app-foreground transition hover:text-primary-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
                    type="button"
                    onClick={handleForgotPassword}
                  >
                    Forgot Password?
                  </button>
                ) : null}
              </div>

              {error ? (
                <p
                  className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700"
                  role="alert"
                >
                  {error}
                </p>
              ) : null}

              <Button className="h-12 rounded-lg text-base" disabled={isSubmitting} type="submit">
                {isSubmitting ? (
                  <LoaderCircle className="h-5 w-5 animate-spin" strokeWidth={2.4} />
                ) : null}
                {isRegistering ? 'Sign Up' : 'Log In'}
              </Button>
            </form>

            <p className="mt-10 text-center text-sm font-medium text-app-muted">
              {isRegistering ? 'Already have an account?' : "Don't have an account?"}{' '}
              <Link
                className={cn(
                  'font-bold text-app-foreground transition hover:text-primary-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500',
                )}
                to={isRegistering ? '/login' : '/signup'}
              >
                {isRegistering ? 'Log In' : 'Sign Up'}
              </Link>
            </p>
          </div>
        </div>
      </section>
    </main>
  )
}
