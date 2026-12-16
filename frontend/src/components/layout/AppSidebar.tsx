import { Link, NavLink } from 'react-router-dom'
import { ChartBar, ChartPie, LogOut, Settings, type LucideIcon } from 'lucide-react'
import { cn } from '../../lib/cn'
import { useAuthStore } from '../../store/useAuthStore'

function getInitials(name?: string, email?: string): string {
  const source = name?.trim() || email?.split('@')[0] || 'Користувач Tourscope'
  const parts = source.split(/\s+/).filter(Boolean)

  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase()
  }

  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

interface SidebarItem {
  label: string
  icon: LucideIcon
  to: string
  end?: boolean
}

const sidebarItems: SidebarItem[] = [
  { label: 'Огляд', icon: ChartBar, to: '/dashboard', end: true },
  { label: 'Порівняння', icon: ChartBar, to: '/compare' },
  { label: 'Джерела даних', icon: ChartPie, to: '/regions' },
  { label: 'Мої звіти', icon: ChartPie, to: '/reports' },
  { label: 'Налаштування', icon: Settings, to: '/settings' },
]

interface AppBrandLinkProps {
  compact?: boolean
}

export function AppBrandLink({ compact = false }: AppBrandLinkProps) {
  return (
    <Link
      className="flex min-w-0 items-center gap-3 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
      to="/dashboard"
    >
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[4px] bg-[#102145] text-white">
        <ChartBar className="h-4 w-4" strokeWidth={2.5} />
      </span>
      <p
        className={cn(
          'truncate font-extrabold uppercase tracking-[0.04em] text-[#102145] dark:text-app-foreground',
          compact ? 'text-base' : 'text-xl',
        )}
      >
        Tourscope
      </p>
    </Link>
  )
}

export function AppSidebar() {
  const user = useAuthStore((state) => state.user)
  const status = useAuthStore((state) => state.status)
  const signOut = useAuthStore((state) => state.signOut)
  const displayName = user?.name ?? 'Користувач'
  const displayEmail = user?.email ?? ''
  const avatarSrc = user?.avatarUrl

  return (
    <aside className="hidden min-h-screen w-[240px] border-r border-app-border bg-app-surface lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col">
      <div className="flex h-[64px] items-center border-b border-app-border px-6">
        <AppBrandLink />
      </div>

      <nav aria-label="Основна навігація" className="flex-1 px-4 py-6">
        <div className="grid grid-cols-1 gap-1.5">
          {sidebarItems.map((item) => {
            const Icon = item.icon

            return (
              <NavLink
                key={item.label}
                className={({ isActive }) =>
                  cn(
                    'relative flex h-12 w-full items-center gap-3 rounded-[7px] border px-4 text-left text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400',
                    isActive
                      ? 'border-blue-200 bg-blue-50 text-[#102145] shadow-sm dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-200'
                      : 'border-transparent text-slate-500 hover:bg-app-surface-muted hover:text-[#102145] dark:text-app-muted dark:hover:text-app-foreground',
                  )
                }
                end={item.end}
                to={item.to}
              >
                {({ isActive }) => (
                  <>
                    <Icon
                      className={cn(
                        'h-5 w-5 shrink-0',
                        isActive ? 'text-blue-600 dark:text-amber-300' : 'text-slate-500',
                      )}
                      strokeWidth={2.25}
                    />
                    <span className="truncate">{item.label}</span>
                  </>
                )}
              </NavLink>
            )
          })}
        </div>
      </nav>

      <div className="flex items-center gap-3 border-t border-app-border px-6 py-4">
        {avatarSrc ? (
          <img alt="" className="h-10 w-10 shrink-0 rounded-full object-cover" src={avatarSrc} />
        ) : (
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#102145] text-xs font-bold text-white">
            {getInitials(user?.name, user?.email)}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold text-[#102145] dark:text-app-foreground">
            {displayName}
          </p>
          <p className="truncate text-xs font-medium text-app-muted">{displayEmail}</p>
        </div>
        <button
          aria-label="Вийти"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-app-muted transition-colors hover:bg-app-surface-muted hover:text-app-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 disabled:pointer-events-none disabled:opacity-50"
          disabled={status === 'loading'}
          title="Вийти"
          type="button"
          onClick={() => {
            void signOut()
          }}
        >
          <LogOut className="h-4 w-4" strokeWidth={2.25} />
        </button>
      </div>
    </aside>
  )
}
