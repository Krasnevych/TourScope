export interface LoginDto {
  email: string
  password: string
}

export interface RegisterDto {
  email: string
  password: string
  firstName?: string
  lastName?: string
  name?: string
}

export interface AuthTokens {
  accessToken: string
  refreshToken: string
}

export interface UserProfile {
  id: string
  email: string
  name: string
  firstName?: string
  lastName?: string
  role?: 'ADMIN' | 'ANALYST' | 'VIEWER'
  title?: string
  avatarUrl?: string
  preferences?: UserPreferences
  createdAt: string
}

export interface UserPreferences {
  dateRange?: {
    start: string
    end: string
  }
  reportSettings?: Record<string, unknown>
  selectedRegion?: string | null
  theme?: 'white' | 'dark'
}
