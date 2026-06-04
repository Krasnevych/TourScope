import { Moon, Sun, type LucideIcon } from 'lucide-react'
import { cn } from '../../lib/cn'
import { useAppStore, type ThemeMode } from '../../store/useAppStore'

interface ThemeOption {
  value: ThemeMode
  label: string
  icon: LucideIcon
}

interface ThemeToggleProps {
  className?: string
}

const themeOptions: ThemeOption[] = [
  { value: 'white', label: 'Світла', icon: Sun },
  { value: 'dark', label: 'Темна', icon: Moon },
]

export function ThemeToggle({ className }: ThemeToggleProps) {
  const theme = useAppStore((state) => state.theme)
  const setTheme = useAppStore((state) => state.setTheme)

  return (
    <div
      aria-label="Тема"
      className={cn(
        'inline-grid h-10 grid-cols-2 rounded-lg border border-app-border bg-app-surface-muted p-1',
        className,
      )}
      role="group"
    >
      {themeOptions.map((option) => {
        const Icon = option.icon
        const isActive = theme === option.value

        return (
          <button
            key={option.value}
            aria-pressed={isActive}
            className={cn(
              'inline-flex min-w-[88px] items-center justify-center gap-2 rounded-md px-3 text-sm font-medium text-app-muted transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500',
              isActive
                ? 'bg-app-surface text-app-foreground shadow-sm'
                : 'hover:text-app-foreground',
            )}
            type="button"
            onClick={() => setTheme(option.value)}
          >
            <Icon className="h-4 w-4" strokeWidth={2.25} />
            {option.label}
          </button>
        )
      })}
    </div>
  )
}
