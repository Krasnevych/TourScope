import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { savedReports, downloadRun, deleteReport } from '../api/analytics'
import { AppSidebar } from '../components/layout/AppSidebar'
import { Card } from '../components/ui/card'
export default function ReportsPage() {
  const [error, setError] = useState('')
  const q = useQuery({ queryKey: ['verified-reports'], queryFn: savedReports })
  async function action(fn: () => Promise<unknown>) {
    try {
      await fn()
      setError('')
    } catch {
      setError('Операція не виконана.')
    }
  }
  return (
    <main className="min-h-screen bg-[var(--ts-canvas)] text-app-foreground lg:grid lg:grid-cols-[240px_minmax(0,1fr)]">
      <AppSidebar />
      <div className="space-y-5 p-6">
        <h1 className="text-2xl font-bold">Збережені аналітичні звіти</h1>
        <p className="text-sm text-app-muted">
          Незмінні серверні знімки перевірених даних. Старі демонстраційні звіти збережені в базі,
          але не представлені як перевірена аналітика.
        </p>
        {(error || q.isError) && <p role="alert">{error || 'Не вдалося завантажити звіти.'}</p>}
        {q.isLoading && <p>Завантаження…</p>}
        {q.data?.length === 0 && (
          <Card className="p-6">
            Збережених перевірених звітів ще немає. Створіть звіт на дашборді.
          </Card>
        )}
        {q.data?.map((r) => (
          <Card key={r.id} className="flex flex-wrap items-center justify-between gap-4 p-5">
            <div>
              <h2 className="font-bold">{r.title}</h2>
              <p className="text-sm text-app-muted">{r.created_at}</p>
            </div>
            <div className="flex gap-4">
              <button onClick={() => void action(() => downloadRun(r.run_id, 'csv'))}>CSV</button>
              <button onClick={() => void action(() => downloadRun(r.run_id, 'pdf'))}>PDF</button>
              <button
                onClick={() =>
                  void action(async () => {
                    await deleteReport(r.id)
                    await q.refetch()
                  })
                }
              >
                Видалити
              </button>
            </div>
          </Card>
        ))}
      </div>
    </main>
  )
}
