import { FileDown, Lightbulb } from 'lucide-react'
import { cn } from '../../lib/cn'
import { Button } from '../ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card'
import type { Insight } from './forecast-data'

function renderInsightText(description: string, emphasis?: string) {
  if (!emphasis || !description.includes(emphasis)) {
    return description
  }

  const [before, after] = description.split(emphasis)

  return (
    <>
      {before}
      <strong className="font-semibold text-primary-600 dark:text-blue-300">{emphasis}</strong>
      {after}
    </>
  )
}

interface SmartInsightsProps {
  insights: Insight[]
  onExport: () => void
}

export function SmartInsights({ insights, onExport }: SmartInsightsProps) {
  return (
    <Card className="h-full">
      <CardHeader className="flex-row items-center gap-3">
        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-amber-50 text-amber-500 dark:bg-amber-500/15 dark:text-amber-300">
          <Lightbulb className="h-4 w-4" />
        </div>
        <CardTitle>Розумні висновки</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {insights.map((insight) => (
          <article
            key={insight.title}
            className={cn(
              'rounded-lg border p-4 text-sm leading-6',
              insight.highlighted
                ? 'border-primary-200 bg-primary-50/50 dark:border-primary-500/40 dark:bg-primary-500/10'
                : 'border-app-border bg-app-surface-muted',
            )}
          >
            <h4 className="font-semibold text-app-foreground">{insight.title}</h4>
            <p className="mt-1 text-app-muted">
              {renderInsightText(insight.description, insight.emphasis)}
            </p>
          </article>
        ))}

        <Button className="mt-2 w-full" variant="outline" onClick={onExport}>
          <FileDown className="h-4 w-4" />
          Експортувати підсумковий звіт
        </Button>
      </CardContent>
    </Card>
  )
}
