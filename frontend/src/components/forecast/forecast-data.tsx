export type MetricTone = 'blue' | 'emerald' | 'violet'
export type MetricStatusTone = 'positive' | 'neutral'

export interface ForecastMetric {
  icon: 'users' | 'revenue' | 'accuracy'
  title: string
  value: string
  tone: MetricTone
  status: {
    label: string
    tone: MetricStatusTone
  }
  comparison: string
}

export interface ForecastPoint {
  key: string
  month: string
  historical?: number
  forecast?: number
  confidenceRange?: [number, number]
}

export interface Insight {
  title: string
  description: string
  emphasis?: string
  highlighted?: boolean
}
