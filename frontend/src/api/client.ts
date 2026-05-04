import axios, { type AxiosError, type InternalAxiosRequestConfig } from 'axios'
import type { AuthTokens } from '@flowtrip/shared'

const BASE_URL = '/api'
const ACCESS_TOKEN_KEY = 'accessToken'
const REFRESH_TOKEN_KEY = 'refreshToken'
const REMEMBER_SESSION_KEY = 'flowtrip-remember-session'

export const apiClient = axios.create({
  baseURL: BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
})

function getLocalStorage(): Storage | null {
  return typeof window === 'undefined' ? null : window.localStorage
}

function getSessionStorage(): Storage | null {
  return typeof window === 'undefined' ? null : window.sessionStorage
}

function getStoredValue(key: string): string | null {
  return getLocalStorage()?.getItem(key) ?? getSessionStorage()?.getItem(key) ?? null
}

export function getAccessToken(): string | null {
  return getStoredValue(ACCESS_TOKEN_KEY)
}

export function getRefreshToken(): string | null {
  return getStoredValue(REFRESH_TOKEN_KEY)
}

export function hasStoredTokens(): boolean {
  return Boolean(getAccessToken() && getRefreshToken())
}

export function isRememberingSession(): boolean {
  return getLocalStorage()?.getItem(REMEMBER_SESSION_KEY) !== 'false'
}

export function setAuthTokens(accessToken: string, refreshToken: string, remember = true): void {
  const primaryStorage = remember ? getLocalStorage() : getSessionStorage()
  const secondaryStorage = remember ? getSessionStorage() : getLocalStorage()

  primaryStorage?.setItem(ACCESS_TOKEN_KEY, accessToken)
  primaryStorage?.setItem(REFRESH_TOKEN_KEY, refreshToken)
  secondaryStorage?.removeItem(ACCESS_TOKEN_KEY)
  secondaryStorage?.removeItem(REFRESH_TOKEN_KEY)
  getLocalStorage()?.setItem(REMEMBER_SESSION_KEY, remember ? 'true' : 'false')
}

export function clearAuthTokens(): void {
  for (const storage of [getLocalStorage(), getSessionStorage()]) {
    storage?.removeItem(ACCESS_TOKEN_KEY)
    storage?.removeItem(REFRESH_TOKEN_KEY)
    storage?.removeItem('userId')
  }
  getLocalStorage()?.removeItem(REMEMBER_SESSION_KEY)
}

function isAuthEndpoint(url?: string): boolean {
  return Boolean(
    url?.includes('/auth/login') ||
      url?.includes('/auth/register') ||
      url?.includes('/auth/refresh') ||
      url?.includes('/auth/logout'),
  )
}

function redirectToLogin(): void {
  if (typeof window === 'undefined' || window.location.pathname === '/login') {
    return
  }

  window.location.assign('/login')
}

// Attach access token to every request
apiClient.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const token = getAccessToken()
  if (token && config.headers) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

let isRefreshing = false
let failedQueue: Array<{
  resolve: (value: unknown) => void
  reject: (reason?: unknown) => void
}> = []

const processQueue = (error: AxiosError | null, token: string | null = null) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error)
    } else {
      prom.resolve(token)
    }
  })
  failedQueue = []
}

// Auto-refresh on 401
apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as InternalAxiosRequestConfig & { _retry?: boolean }

    if (
      error.response?.status === 401 &&
      !originalRequest._retry &&
      !isAuthEndpoint(originalRequest.url)
    ) {
      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject })
        }).then((token) => {
          if (originalRequest.headers) {
            originalRequest.headers.Authorization = `Bearer ${token}`
          }
          return apiClient(originalRequest)
        })
      }

      originalRequest._retry = true
      isRefreshing = true

      const refreshToken = getRefreshToken()

      if (!refreshToken) {
        clearAuthTokens()
        redirectToLogin()
        return Promise.reject(error)
      }

      try {
        const { data } = await axios.post<AuthTokens>(`${BASE_URL}/auth/refresh`, {
          refreshToken,
        })
        setAuthTokens(data.accessToken, data.refreshToken, isRememberingSession())
        processQueue(null, data.accessToken)
        if (originalRequest.headers) {
          originalRequest.headers.Authorization = `Bearer ${data.accessToken}`
        }
        return apiClient(originalRequest)
      } catch (refreshError) {
        processQueue(refreshError as AxiosError, null)
        clearAuthTokens()
        redirectToLogin()
        return Promise.reject(refreshError)
      } finally {
        isRefreshing = false
      }
    }

    return Promise.reject(error)
  },
)

export default apiClient
