import { useQuery } from '@tanstack/react-query'
import { getRegistry, metricLabels } from '../api/analytics'
import { AppSidebar } from '../components/layout/AppSidebar'
import { Card } from '../components/ui/card'
export default function SourcesPage() {
  const r = useQuery({ queryKey: ['analytics-registry'], queryFn: getRegistry })
  return (
    <main className="min-h-screen bg-[var(--ts-canvas)] text-app-foreground lg:grid lg:grid-cols-[240px_minmax(0,1fr)]">
      <AppSidebar />
      <div className="min-w-0 space-y-5 p-6 pb-20">
        <h1 className="text-2xl font-bold">Джерела даних</h1>
        {r.isLoading && <p>Завантаження…</p>}
        {r.isError && <p role="alert">Реєстр джерел недоступний.</p>}
        {r.data?.sources.map((s) => (
          <Card key={s.id} className="space-y-3 p-5">
            <h2 className="text-lg font-bold">
              <a className="underline" href={s.url} target="_blank" rel="noreferrer">
                {s.name}
              </a>
            </h2>
            {r.data?.sourceCoverage
              ?.filter((c) => c.sourceId === s.id)
              .map((c) => (
                <div key={c.sourceId} className="rounded-lg bg-app-surface-muted p-3 text-sm">
                  <p>
                    Історія: {c.periodStart ?? 'Невідомо'} · останнє спостереження:{' '}
                    {c.latestObservedPeriod ?? 'Немає'}
                  </p>
                  <p>
                    Поточна версія: {c.records} записів, {c.observed} спостережень; географічних
                    рядів: {c.geographicSeries}.
                  </p>
                  <p>Показники: {c.metrics.map((m) => metricLabels[m]).join('; ')}.</p>
                  <p>
                    Періодичність:{' '}
                    {c.granularities
                      .map((g) =>
                        g === 'annual' ? 'річна' : g === 'quarterly' ? 'квартальна' : 'місячна',
                      )
                      .join(', ')}
                    . Деталі географічного охоплення наведено нижче.
                  </p>
                </div>
              ))}
            <p className="break-all">{s.datasetId}</p>
            <p>
              Отримано: {s.retrievedAt}. Оновлення джерела: {s.publicationDate ?? 'невідомо'}.
            </p>
            <p>{s.methodology}</p>
            <ul className="list-disc space-y-2 pl-5">
              {s.limitations.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
            <p>Використання: {s.license}</p>
            <details>
              <summary>Контрольні суми первинних файлів</summary>
              {s.rawFiles.map((f) => (
                <p key={f.path} className="mt-3 break-all">
                  {f.path}: {f.sha256}
                  <br />
                  <a href={f.url} target="_blank" rel="noreferrer" className="underline">
                    Офіційний запит
                  </a>
                </p>
              ))}
            </details>
          </Card>
        ))}
        {r.data?.factorCatalog && (
          <section className="mt-6 space-y-4">
            <h2 className="text-xl font-bold">Чинники багатофакторного аналізу</h2>
            <p>
              Окремий набір: {r.data.factorCatalog.records} записів. Ці показники не є кількістю
              туристів. Погода й агрегати економічних індикаторів позначені як оцінені / похідні.
            </p>
            {r.data.factorCatalog.sources.map((s) => {
              const c = r.data?.factorCatalog?.coverage.find((c) => c.sourceId === s.id)
              return (
                <Card key={s.id} className="space-y-3 p-5">
                  <a
                    className="font-semibold text-blue-600 dark:text-blue-400 underline"
                    href={s.url}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {s.name}
                  </a>
                  <p>
                    {c?.firstPeriod} — {c?.lastPeriod}; записів: {c?.records}.{' '}
                    {Object.entries(c?.statusCounts ?? {})
                      .map(([status, n]) => `${status}: ${n}`)
                      .join('; ')}
                    .
                  </p>
                  <p>{s.methodology}</p>
                  <p>Дата завантаження: {s.retrievedAt}. Історичні публікаційні версії невідомі.</p>
                  <p>Умови використання: {s.license}</p>
                </Card>
              )
            })}
          </section>
        )}
      </div>
    </main>
  )
}
