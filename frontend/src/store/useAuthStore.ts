import { create } from 'zustand'
import type { LoginDto, RegisterDto, UserProfile } from '@flowtrip/shared'
import { getMe, login, logout, register, updateMe, type UpdateProfileDto } from '../api/auth'
import { clearAuthTokens, getRefreshToken, hasStoredTokens, setAuthTokens } from '../api/client'

type AuthStatus = 'idle' | 'loading' | 'authenticated' | 'unauthenticated'

interface AuthState {
  user: UserProfile | null
  status: AuthStatus
  error: string | null
  loadUser: () => Promise<void>
  signIn: (dto: LoginDto, remember: boolean) => Promise<void>
  signUp: (dto: RegisterDto, remember: boolean) => Promise<void>
  signOut: () => Promise<void>
  updateProfile: (dto: UpdateProfileDto) => Promise<UserProfile>
  clearError: () => void
}

function readErrorMessage(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'response' in error) {
    const response = (error as { response?: { data?: { message?: unknown } } }).response
    const message = response?.data?.message

    if (Array.isArray(message)) {
      return message.join(' ')
    }

    if (typeof message === 'string') {
      return message
    }
  }

  return 'Unable to complete the request. Please try again.'
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  status: hasStoredTokens() ? 'loading' : 'unauthenticated',
  error: null,
  loadUser: async () => {
    if (!hasStoredTokens()) {
      set({ user: null, status: 'unauthenticated' })
      return
    }

    set((state) => ({
      status: state.status === 'authenticated' ? state.status : 'loading',
      error: null,
    }))

    try {
      const user = await getMe()
      set({ user, status: 'authenticated', error: null })
    } catch (error) {
      clearAuthTokens()
      set({ user: null, status: 'unauthenticated', error: readErrorMessage(error) })
    }
  },
  signIn: async (dto, remember) => {
    set({ status: 'loading', error: null })

    try {
      const tokens = await login(dto)
      setAuthTokens(tokens.accessToken, tokens.refreshToken, remember)
      const user = await getMe()
      set({ user, status: 'authenticated', error: null })
    } catch (error) {
      clearAuthTokens()
      set({ user: null, status: 'unauthenticated', error: readErrorMessage(error) })
      throw error
    }
  },
  signUp: async (dto, remember) => {
    set({ status: 'loading', error: null })

    try {
      const tokens = await register(dto)
      setAuthTokens(tokens.accessToken, tokens.refreshToken, remember)
      const user = await getMe()
      set({ user, status: 'authenticated', error: null })
    } catch (error) {
      clearAuthTokens()
      set({ user: null, status: 'unauthenticated', error: readErrorMessage(error) })
      throw error
    }
  },
  signOut: async () => {
    const refreshToken = getRefreshToken()
    set({ status: 'loading', error: null })

    try {
      if (refreshToken) {
        await logout(refreshToken)
      }
    } catch {
      // The client session should end even if the stored refresh token is already invalid.
    } finally {
      clearAuthTokens()
      set({ user: null, status: 'unauthenticated', error: null })
    }
  },
  updateProfile: async (dto) => {
    set({ error: null })

    try {
      const user = await updateMe(dto)
      set({ user, status: 'authenticated', error: null })
      return user
    } catch (error) {
      set({ error: readErrorMessage(error) })
      throw error
    }
  },
  clearError: () => {
    if (get().error) {
      set({ error: null })
    }
  },
}))
