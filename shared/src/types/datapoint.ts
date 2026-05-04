export interface DataPoint {
  date: string
  value: number
}

export interface TrendSeries {
  regionCode: string
  metric: string
  unit: string
  data: DataPoint[]
}
