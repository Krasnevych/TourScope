import { AlertCircle, CheckCircle2, X } from 'lucide-react'
import { cn } from '../../lib/cn'
import { useToastStore, type ToastTone } from '../../store/useToastStore'

const toneStyles: Record<ToastTone, string> = {
  error: 'bg-red-600 text-white',
  success: 'bg-emerald-600 text-white',
}

const toneIcons = {
  error: AlertCircle,
  success: CheckCircle2,
}

export function ToastViewport() {
  const toasts = useToastStore((state) => state.toasts)
  const dismissToast = useToastStore((state) => state.dismissToast)

  if (!toasts.length) return null

  return (
    <div className="fixed bottom-6 right-6 z-50 grid w-[min(360px,calc(100vw-32px))] gap-3">
      {toasts.map((toast) => {
        const Icon = toneIcons[toast.tone]

        return (
          <section
            key={toast.id}
            className={cn(
              'flex min-h-[72px] items-start gap-3 rounded-[10px] px-5 py-4 shadow-[0_24px_70px_rgba(15,23,42,0.24)]',
              toneStyles[toast.tone],
            )}
            role="status"
          >
            <Icon className="mt-0.5 h-5 w-5 shrink-0" strokeWidth={2.35} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-extrabold">{toast.title}</p>
              <p className="mt-1 text-xs font-medium opacity-90">{toast.message}</p>
            </div>
            <button
              aria-label="Закрити повідомлення"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-white/80 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
              type="button"
              onClick={() => dismissToast(toast.id)}
            >
              <X className="h-4 w-4" strokeWidth={2.3} />
            </button>
          </section>
        )
      })}
    </div>
  )
}
