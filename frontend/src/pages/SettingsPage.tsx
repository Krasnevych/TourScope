import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Bell, ChevronDown, ImageUp, ShieldAlert, UserRoundCog } from 'lucide-react'
import { AppBrandLink, AppSidebar } from '../components/layout/AppSidebar'
import { Button } from '../components/ui/button'
import { Card } from '../components/ui/card'
import { ThemeToggle } from '../components/ui/theme-toggle'
import { cn } from '../lib/cn'
import { useAuthStore } from '../store/useAuthStore'
import { useToastStore } from '../store/useToastStore'

interface ProfileFormState {
  firstName: string
  lastName: string
  email: string
  title: string
}

type ProfileFieldErrors = Partial<Record<keyof ProfileFormState, string>>

function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
}

function splitName(name?: string) {
  const parts = name?.trim().split(/\s+/).filter(Boolean) ?? []

  return {
    firstName: parts[0] ?? 'Іван',
    lastName: parts.length > 1 ? parts.slice(1).join(' ') : 'Франко',
  }
}

function formatRole(role?: string): string {
  const roles: Record<string, string> = {
    ADMIN: 'Адміністратор',
    ANALYST: 'Аналітик',
    VIEWER: 'Переглядач',
  }

  return roles[role ?? 'VIEWER'] ?? 'Користувач'
}

function getInitials(name?: string, email?: string): string {
  const source = name?.trim() || email?.split('@')[0] || 'Користувач Tourscope'
  const parts = source.split(/\s+/).filter(Boolean)

  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase()
  }

  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

function resizeAvatar(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    const objectUrl = URL.createObjectURL(file)

    image.onload = () => {
      const size = 400
      const canvas = document.createElement('canvas')
      const context = canvas.getContext('2d')

      if (!context) {
        URL.revokeObjectURL(objectUrl)
        reject(new Error('Полотно недоступне.'))
        return
      }

      const sourceSize = Math.min(image.width, image.height)
      const sourceX = (image.width - sourceSize) / 2
      const sourceY = (image.height - sourceSize) / 2

      canvas.width = size
      canvas.height = size
      context.drawImage(image, sourceX, sourceY, sourceSize, sourceSize, 0, 0, size, size)
      URL.revokeObjectURL(objectUrl)
      resolve(canvas.toDataURL('image/jpeg', 0.82))
    }

    image.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      reject(new Error('Зображення не вдалося завантажити.'))
    }

    image.src = objectUrl
  })
}

function HeaderProfile() {
  const user = useAuthStore((state) => state.user)
  const initials = useMemo(() => getInitials(user?.name, user?.email), [user?.email, user?.name])
  const displayName = user?.name ?? 'Користувач Tourscope'
  const displayRole = formatRole(user?.role)
  const avatarSrc = user?.avatarUrl

  return (
    <div className="hidden items-center gap-4 sm:flex">
      <button
        aria-label="Сповіщення"
        className="relative flex h-10 w-10 items-center justify-center rounded-lg text-app-muted transition-colors hover:bg-app-surface-muted hover:text-app-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
        type="button"
      >
        <Bell className="h-5 w-5" strokeWidth={2.2} />
        <span className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-red-500 ring-2 ring-app-surface" />
      </button>
      <div className="hidden h-8 w-px bg-app-border md:block" />
      <div className="flex min-w-0 items-center gap-3">
        <div className="hidden min-w-0 text-right md:block">
          <p className="truncate text-sm font-semibold text-app-foreground">{displayName}</p>
          <p className="truncate text-xs font-medium text-app-muted">{displayRole}</p>
        </div>
        {avatarSrc ? (
          <img alt="" className="h-11 w-11 shrink-0 rounded-full object-cover" src={avatarSrc} />
        ) : (
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-app-foreground text-sm font-bold text-app-surface">
            {initials}
          </span>
        )}
        <ChevronDown className="h-4 w-4 text-app-muted" strokeWidth={2.25} />
      </div>
    </div>
  )
}

function SettingsHeader() {
  return (
    <header className="sticky top-0 z-20 border-b border-app-border bg-app-surface/95 px-4 backdrop-blur sm:px-6 lg:px-8">
      <div className="flex min-h-[64px] items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="mb-2 lg:hidden">
            <AppBrandLink />
          </div>
          <h1 className="truncate text-xl font-bold tracking-normal text-app-foreground">
            Налаштування
          </h1>
          <p className="mt-1 hidden text-sm text-app-muted sm:block">
            Керуйте профілем і налаштуваннями робочого простору
          </p>
        </div>

        <HeaderProfile />
      </div>
    </header>
  )
}

function FieldLabel({ children, htmlFor }: { children: ReactNode; htmlFor: string }) {
  return (
    <label className="grid gap-2 text-sm font-medium text-app-muted" htmlFor={htmlFor}>
      {children}
    </label>
  )
}

function SettingsContent() {
  const firstNameId = useId()
  const lastNameId = useId()
  const emailId = useId()
  const titleId = useId()
  const photoInputId = useId()
  const photoInputRef = useRef<HTMLInputElement | null>(null)
  const user = useAuthStore((state) => state.user)
  const updateProfile = useAuthStore((state) => state.updateProfile)
  const showToast = useToastStore((state) => state.showToast)
  const initialProfile = useMemo<ProfileFormState>(() => {
    const { firstName, lastName } = splitName(user?.name)

    return {
      firstName: user?.firstName ?? firstName,
      lastName: user?.lastName ?? lastName,
      email: user?.email ?? 'ivan.franko@flowtrip.local',
      title: user?.title ?? 'Менеджер готелю',
    }
  }, [user?.email, user?.firstName, user?.lastName, user?.name, user?.title])
  const [profile, setProfile] = useState<ProfileFormState>(initialProfile)
  const [fieldErrors, setFieldErrors] = useState<ProfileFieldErrors>({})
  const [avatarPreview, setAvatarPreview] = useState<string | null>(user?.avatarUrl ?? null)
  const [isSaving, setIsSaving] = useState(false)
  const [isPhotoSaving, setIsPhotoSaving] = useState(false)

  useEffect(() => {
    setProfile(initialProfile)
    setFieldErrors({})
  }, [initialProfile])

  useEffect(() => {
    setAvatarPreview(user?.avatarUrl ?? null)
  }, [user?.avatarUrl])

  function updateField(field: keyof ProfileFormState, value: string): void {
    setFieldErrors((current) => ({ ...current, [field]: undefined }))
    setProfile((current) => ({ ...current, [field]: value }))
  }

  function validateProfile(): boolean {
    const nextErrors: ProfileFieldErrors = {}

    if (profile.firstName.trim().length < 2) {
      nextErrors.firstName = 'Ім’я має містити щонайменше 2 символи.'
    }

    if (profile.lastName.trim().length < 2) {
      nextErrors.lastName = 'Прізвище має містити щонайменше 2 символи.'
    }

    if (!isValidEmail(profile.email.trim())) {
      nextErrors.email = 'Введіть коректну адресу електронної пошти.'
    }

    if (profile.title.trim().length < 2) {
      nextErrors.title = 'Посада має містити щонайменше 2 символи.'
    }

    setFieldErrors(nextErrors)

    if (Object.keys(nextErrors).length > 0) {
      showToast({
        message: 'Виправте виділені поля перед збереженням.',
        title: 'Помилка перевірки',
        tone: 'error',
      })
      return false
    }

    return true
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()

    if (!validateProfile()) return

    setIsSaving(true)

    try {
      await updateProfile({
        email: profile.email.trim(),
        firstName: profile.firstName.trim(),
        lastName: profile.lastName.trim(),
        name: `${profile.firstName.trim()} ${profile.lastName.trim()}`,
        title: profile.title.trim(),
      })
      showToast({
        message: 'Налаштування профілю збережено.',
        title: 'Успіх',
        tone: 'success',
      })
    } catch {
      showToast({
        message: 'Не вдалося зберегти налаштування профілю. Спробуйте ще раз.',
        title: 'Щось пішло не так',
        tone: 'error',
      })
    } finally {
      setIsSaving(false)
    }
  }

  async function handlePhotoChange(file: File | undefined): Promise<void> {
    if (!file) return

    if (!file.type.startsWith('image/')) {
      showToast({
        message: 'Виберіть файл зображення.',
        title: 'Некоректний файл',
        tone: 'error',
      })
      return
    }

    if (file.size > 2 * 1024 * 1024) {
      showToast({
        message: 'Максимальний розмір файлу - 2 МБ.',
        title: 'Файл завеликий',
        tone: 'error',
      })
      return
    }

    setIsPhotoSaving(true)

    try {
      const avatarDataUrl = await resizeAvatar(file)
      setAvatarPreview(avatarDataUrl)
      await updateProfile({ avatarUrl: avatarDataUrl })
      showToast({
        message: 'Фото акаунта оновлено.',
        title: 'Успіх',
        tone: 'success',
      })
    } catch {
      showToast({
        message: 'Не вдалося оновити фото акаунта. Спробуйте інше зображення.',
        title: 'Щось пішло не так',
        tone: 'error',
      })
    } finally {
      setIsPhotoSaving(false)
      if (photoInputRef.current) {
        photoInputRef.current.value = ''
      }
    }
  }

  return (
    <div className="mx-auto grid w-full max-w-[1280px] gap-6 px-4 py-8 sm:px-6 lg:px-8">
      <Card className="overflow-hidden">
        <div className="grid gap-0 lg:grid-cols-[320px_minmax(0,1fr)]">
          <aside className="border-b border-app-border bg-app-surface px-6 py-8 lg:border-b-0 lg:border-r">
            <div className="flex flex-col items-center text-center">
              <div className="relative">
                {avatarPreview ? (
                  <img
                    alt="Профіль"
                    className="h-24 w-24 rounded-full border border-app-border object-cover shadow-[0_14px_30px_rgba(15,23,42,0.14)]"
                    src={avatarPreview}
                  />
                ) : (
                  <span className="flex h-24 w-24 items-center justify-center rounded-full border border-app-border bg-app-foreground text-2xl font-bold text-app-surface shadow-[0_14px_30px_rgba(15,23,42,0.14)]">
                    {getInitials(user?.name, user?.email)}
                  </span>
                )}
                <span className="absolute -right-1 bottom-1 flex h-9 w-9 items-center justify-center rounded-full border-4 border-app-surface bg-primary-600 text-white shadow-sm">
                  <ImageUp className="h-4 w-4" strokeWidth={2.4} />
                </span>
              </div>
              <input
                ref={photoInputRef}
                accept="image/png,image/jpeg,image/webp"
                className="sr-only"
                id={photoInputId}
                type="file"
                onChange={(event) => void handlePhotoChange(event.target.files?.[0])}
              />
              <Button
                className="mt-5"
                disabled={isPhotoSaving}
                size="sm"
                variant="ghost"
                type="button"
                onClick={() => photoInputRef.current?.click()}
              >
                {isPhotoSaving ? 'Завантаження...' : 'Змінити фото'}
              </Button>
              <p className="mt-4 max-w-[210px] text-xs leading-5 text-app-muted">
                Рекомендований розмір: 400x400 px. Максимальний розмір файлу: 2 МБ.
              </p>
            </div>

            <div className="mt-8 rounded-lg border border-app-border bg-app-surface-muted p-4">
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary-50 text-primary-600 dark:bg-primary-500/15 dark:text-blue-300">
                  <UserRoundCog className="h-5 w-5" strokeWidth={2.25} />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-app-foreground">Роль акаунта</p>
                  <p className="truncate text-xs font-medium text-app-muted">
                    {formatRole(user?.role)}
                  </p>
                </div>
              </div>
            </div>
            <div className="flex h-48 items-center justify-center">
              <ThemeToggle className="shrink-0" />
            </div>
          </aside>

          <form className="min-w-0 p-6 sm:p-8" onSubmit={(event) => void handleSubmit(event)}>
            <div className="flex flex-col gap-4 border-b border-app-border pb-6 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <h2 className="text-xl font-bold tracking-normal text-app-foreground">
                  Особиста інформація
                </h2>
                <p className="mt-2 text-sm text-app-muted">
                  Оновлюйте дані акаунта для роботи з аналітичним простором готелю.
                </p>
              </div>
            </div>

            <div className="mt-6 grid gap-5 sm:grid-cols-2">
              <FieldLabel htmlFor={firstNameId}>
                Ім’я
                <input
                  aria-invalid={Boolean(fieldErrors.firstName)}
                  className={cn(
                    'h-11 rounded-lg border bg-app-surface px-4 text-sm font-medium text-app-foreground outline-none transition focus:ring-2',
                    fieldErrors.firstName
                      ? 'border-red-300 focus:border-red-500 focus:ring-red-100 dark:focus:ring-red-500/20'
                      : 'border-app-border focus:border-primary-500 focus:ring-primary-100 dark:focus:ring-primary-500/20',
                  )}
                  id={firstNameId}
                  value={profile.firstName}
                  onChange={(event) => updateField('firstName', event.target.value)}
                />
                {fieldErrors.firstName ? (
                  <p className="text-xs font-semibold text-red-600 dark:text-red-300">
                    {fieldErrors.firstName}
                  </p>
                ) : null}
              </FieldLabel>

              <FieldLabel htmlFor={lastNameId}>
                Прізвище
                <input
                  aria-invalid={Boolean(fieldErrors.lastName)}
                  className={cn(
                    'h-11 rounded-lg border bg-app-surface px-4 text-sm font-medium text-app-foreground outline-none transition focus:ring-2',
                    fieldErrors.lastName
                      ? 'border-red-300 focus:border-red-500 focus:ring-red-100 dark:focus:ring-red-500/20'
                      : 'border-app-border focus:border-primary-500 focus:ring-primary-100 dark:focus:ring-primary-500/20',
                  )}
                  id={lastNameId}
                  value={profile.lastName}
                  onChange={(event) => updateField('lastName', event.target.value)}
                />
                {fieldErrors.lastName ? (
                  <p className="text-xs font-semibold text-red-600 dark:text-red-300">
                    {fieldErrors.lastName}
                  </p>
                ) : null}
              </FieldLabel>
            </div>

            <FieldLabel htmlFor={emailId}>
              <span className="mt-5 flex items-center justify-between gap-3">
                Електронна пошта
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
                  <ShieldAlert className="h-3.5 w-3.5" strokeWidth={2.2} />
                  Підтвердити email
                </span>
              </span>
              <input
                aria-invalid={Boolean(fieldErrors.email)}
                className={cn(
                  'h-11 rounded-lg border bg-app-surface px-4 text-sm font-medium text-app-foreground outline-none transition focus:ring-2',
                  fieldErrors.email
                    ? 'border-red-300 focus:border-red-500 focus:ring-red-100 dark:focus:ring-red-500/20'
                    : 'border-app-border focus:border-primary-500 focus:ring-primary-100 dark:focus:ring-primary-500/20',
                )}
                id={emailId}
                type="email"
                value={profile.email}
                onChange={(event) => updateField('email', event.target.value)}
              />
              {fieldErrors.email ? (
                <p className="text-xs font-semibold text-red-600 dark:text-red-300">
                  {fieldErrors.email}
                </p>
              ) : null}
            </FieldLabel>

            <FieldLabel htmlFor={titleId}>
              <span className="mt-5">Посада</span>
              <input
                aria-invalid={Boolean(fieldErrors.title)}
                className={cn(
                  'h-11 rounded-lg border bg-app-surface px-4 text-sm font-medium text-app-foreground outline-none transition focus:ring-2',
                  fieldErrors.title
                    ? 'border-red-300 focus:border-red-500 focus:ring-red-100 dark:focus:ring-red-500/20'
                    : 'border-app-border focus:border-primary-500 focus:ring-primary-100 dark:focus:ring-primary-500/20',
                )}
                id={titleId}
                value={profile.title}
                onChange={(event) => updateField('title', event.target.value)}
              />
              {fieldErrors.title ? (
                <p className="text-xs font-semibold text-red-600 dark:text-red-300">
                  {fieldErrors.title}
                </p>
              ) : null}
            </FieldLabel>

            <div className="mt-8 flex justify-end border-t border-app-border pt-6">
              <Button
                className="shadow-[0_10px_24px_rgba(37,99,235,0.24)]"
                disabled={isSaving}
                type="submit"
              >
                {isSaving ? 'Збереження...' : 'Зберегти зміни'}
              </Button>
            </div>
          </form>
        </div>
      </Card>
    </div>
  )
}

export default function SettingsPage() {
  return (
    <main className="min-h-screen bg-[var(--ts-canvas)] text-app-foreground">
      <div className="min-h-screen lg:grid lg:grid-cols-[240px_minmax(0,1fr)]">
        <AppSidebar />

        <div className="min-w-0">
          <SettingsHeader />
          <SettingsContent />
        </div>
      </div>
    </main>
  )
}
