import type { LucideIcon } from 'lucide-react'
import { cn } from '../../lib/cn'
import { Button } from './button'
import { Card } from './card'

type FeedbackTone = 'amber' | 'red'

const toneStyles: Record<FeedbackTone, string> = {
  amber: 'border-amber-100 bg-amber-50 text-amber-500 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-300',
  red: 'border-red-100 bg-red-50 text-red-600 dark:border-red-500/20 dark:bg-red-500/10 dark:text-red-300',
}

interface FeedbackStateProps {
  actionLabel?: string
  className?: string
  description: string
  icon: LucideIcon
  onAction?: () => void
  title: string
  tone?: FeedbackTone
}

export function FeedbackState({
  actionLabel,
  className,
  description,
  icon: Icon,
  onAction,
  title,
  tone = 'amber',
}: FeedbackStateProps) {
  return (
    <Card className={cn('min-h-[320px] rounded-[10px] p-8 shadow-none', className)}>
      <div className="flex h-full min-h-[260px] flex-col items-center justify-center text-center">
        <span
          className={cn(
            'flex h-20 w-20 items-center justify-center rounded-full border',
            toneStyles[tone],
          )}
        >
          <Icon className="h-9 w-9" strokeWidth={2.15} />
        </span>
        <h2 className="mt-7 text-3xl font-extrabold tracking-normal text-[#102145] dark:text-app-foreground">
          {title}
        </h2>
        <p className="mt-4 max-w-[520px] text-sm leading-6 text-app-muted">{description}</p>
        {actionLabel && onAction ? (
          <Button
            className={cn(
              'mt-8 font-bold shadow-none',
              tone === 'red' && 'bg-amber-500 hover:bg-amber-600',
            )}
            type="button"
            variant={tone === 'amber' ? 'outline' : 'default'}
            onClick={onAction}
          >
            {actionLabel}
          </Button>
        ) : null}
      </div>
    </Card>
  )
}

interface SkeletonBlockProps {
  className?: string
}

export function SkeletonBlock({ className }: SkeletonBlockProps) {
  return (
    <span
      className={cn(
        'block animate-pulse rounded-md bg-slate-100 dark:bg-slate-700/70',
        className,
      )}
    />
  )
}

export function DashboardSkeleton() {
  return (
    <div className="grid gap-6">
      <h2 className="text-xl font-extrabold tracking-normal text-[#102145] dark:text-app-foreground">
        Завантаження даних...
      </h2>
      <section className="grid gap-6 md:grid-cols-2 2xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <Card key={index} className="min-h-[138px] rounded-[10px] p-5 shadow-none">
            <div className="flex items-start justify-between gap-4">
              <div className="grid flex-1 gap-4">
                <SkeletonBlock className="h-4 w-28" />
                <SkeletonBlock className="h-8 w-36" />
                <SkeletonBlock className="h-4 w-44" />
              </div>
              <SkeletonBlock className="h-10 w-10 rounded-full" />
            </div>
          </Card>
        ))}
      </section>
      <Card className="rounded-[10px] p-6 shadow-none">
        <div className="flex items-center justify-between gap-4">
          <SkeletonBlock className="h-5 w-48" />
          <div className="flex gap-2">
            <SkeletonBlock className="h-8 w-20 rounded-full" />
            <SkeletonBlock className="h-8 w-20 rounded-full" />
          </div>
        </div>
        <SkeletonBlock className="mt-6 h-[292px] w-full rounded-[7px]" />
      </Card>
    </div>
  )
}

export function ReportsSkeleton() {
  return (
    <div className="grid gap-6">
      <h2 className="text-xl font-extrabold tracking-normal text-[#102145] dark:text-app-foreground">
        Завантаження даних...
      </h2>
      <Card className="rounded-[10px] p-4 shadow-none">
        <div className="grid gap-3 xl:grid-cols-[minmax(260px,1fr)_192px_192px_auto]">
          <SkeletonBlock className="h-11" />
          <SkeletonBlock className="h-11" />
          <SkeletonBlock className="h-11" />
          <SkeletonBlock className="h-11" />
        </div>
      </Card>
      <Card className="rounded-[10px] p-6 shadow-none">
        <SkeletonBlock className="h-5 w-48" />
        <div className="mt-6 grid gap-5">
          {Array.from({ length: 8 }).map((_, index) => (
            <div key={index} className="grid grid-cols-[minmax(240px,1fr)_160px_180px_140px_96px] gap-6">
              <SkeletonBlock className="h-10" />
              <SkeletonBlock className="h-8" />
              <SkeletonBlock className="h-8" />
              <SkeletonBlock className="h-8" />
              <SkeletonBlock className="h-8" />
            </div>
          ))}
        </div>
      </Card>
    </div>
  )
}
