import { useQuery } from '@tanstack/react-query'
import { getRegistry } from '../api/analytics'
import { AppSidebar } from '../components/layout/AppSidebar'
import { Card } from '../components/ui/card'
export default function SourcesPage() {
  const r = useQuery({ queryKey: ['analytics-registry'], queryFn: getRegistry })
  return (
    <main className="min-h-screen bg-app-surface-muted text-app-foreground lg:grid lg:grid-cols-[240px_minmax(0,1fr)]">
      <AppSidebar />
      <div className="space-y-5 p-6">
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
            <p>{s.datasetId}</p>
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
      </div>
    </main>
  )
}
