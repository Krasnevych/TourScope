import { create } from 'zustand'
import { getPreferences, updatePreferences } from '../api/auth'
import { hasStoredTokens } from '../api/client'
import type { UserPreferences } from '@flowtrip/shared'

export type ThemeMode = 'white' | 'dark'

const THEME_STORAGE_KEY = 'flowtrip-theme'
const REGION_STORAGE_KEY = 'flowtrip-selected-region'
const DATE_RANGE_STORAGE_KEY = 'flowtrip-date-range'
const REPORT_SETTINGS_STORAGE_KEY = 'flowtrip-report-settings'

interface DateRange {
  start: string
  end: string
}

interface AppState {
  selectedRegion: string | null
  dateRange: DateRange
  theme: ThemeMode
  loadPreferences: () => Promise<void>
  setSelectedRegion: (region: string | null) => void
  setDateRange: (range: DateRange) => void
  setTheme: (theme: ThemeMode) => void
  toggleTheme: () => void
}

function isThemeMode(value: unknown): value is ThemeMode {
  return value === 'white' || value === 'dark'
}

function getInitialTheme(): ThemeMode {
  if (typeof window === 'undefined') {
    return 'white'
  }

  const rootTheme = window.document.documentElement.dataset.theme

  if (isThemeMode(rootTheme)) {
    return rootTheme
  }

  const storedTheme = window.localStorage.getItem(THEME_STORAGE_KEY)

  return isThemeMode(storedTheme) ? storedTheme : 'white'
}

function readStoredDateRange(): DateRange {
  if (typeof window === 'undefined') {
    return { start: '2015-01', end: '2024-12' }
  }

  try {
    const parsed = JSON.parse(window.localStorage.getItem(DATE_RANGE_STORAGE_KEY) ?? '')

    if (typeof parsed?.start === 'string' && typeof parsed?.end === 'string') {
      return { start: parsed.start, end: parsed.end }
    }
  } catch {
    // Ignore malformed local preference data.
  }

  return { start: '2015-01', end: '2024-12' }
}

function persistLocalPreferences(preferences: UserPreferences): void {
  if (typeof window === 'undefined') return

  if ('theme' in preferences && preferences.theme) {
    window.localStorage.setItem(THEME_STORAGE_KEY, preferences.theme)
  }

  if ('selectedRegion' in preferences) {
    if (preferences.selectedRegion) {
      window.localStorage.setItem(REGION_STORAGE_KEY, preferences.selectedRegion)
    } else {
      window.localStorage.removeItem(REGION_STORAGE_KEY)
    }
  }

  if (preferences.dateRange) {
    window.localStorage.setItem(DATE_RANGE_STORAGE_KEY, JSON.stringify(preferences.dateRange))
  }

  if (preferences.reportSettings) {
    window.localStorage.setItem(
      REPORT_SETTINGS_STORAGE_KEY,
      JSON.stringify(preferences.reportSettings),
    )
  }
}

function syncRemotePreferences(preferences: UserPreferences): void {
  persistLocalPreferences(preferences)

  if (!hasStoredTokens()) return

  void updatePreferences(preferences).catch(() => {
    // Local preferences still keep the UI stable if the backend is unavailable.
  })
}

export const useAppStore = create<AppState>((set) => ({
  selectedRegion:
    typeof window === 'undefined' ? null : window.localStorage.getItem(REGION_STORAGE_KEY),
  dateRange: readStoredDateRange(),
  theme: getInitialTheme(),
  loadPreferences: async () => {
    if (!hasStoredTokens()) return

    try {
      const preferences = await getPreferences()

      persistLocalPreferences(preferences)
      set((state) => ({
        dateRange: preferences.dateRange ?? state.dateRange,
        selectedRegion:
          preferences.selectedRegion === undefined
            ? state.selectedRegion
            : preferences.selectedRegion,
        theme: preferences.theme ?? state.theme,
      }))
    } catch {
      // Local storage remains the fallback source.
    }
  },
  setSelectedRegion: (region) => {
    syncRemotePreferences({ selectedRegion: region })
    set({ selectedRegion: region })
  },
  setDateRange: (range) => {
    syncRemotePreferences({ dateRange: range })
    set({ dateRange: range })
  },
  setTheme: (theme) => {
    syncRemotePreferences({ theme })
    set({ theme })
  },
  toggleTheme: () =>
    set((state) => {
      const theme = state.theme === 'dark' ? 'white' : 'dark'

      syncRemotePreferences({ theme })

      return { theme }
    }),
}))
