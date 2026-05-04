export interface TouristRecord {
  id: string
  regionCode: string
  date: string
  arrivals: number
  nights: number
  revenue: number
  source: string
}

export interface TouristFilter {
  regionCode?: string
  startDate?: string
  endDate?: string
  metric?: string
}
