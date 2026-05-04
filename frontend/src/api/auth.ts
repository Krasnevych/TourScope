import apiClient from './client'
import type {
  AuthTokens,
  LoginDto,
  RegisterDto,
  UserPreferences,
  UserProfile,
} from '@flowtrip/shared'

export interface UpdateProfileDto {
  avatarUrl?: string
  email?: string
  firstName?: string
  lastName?: string
  name?: string
  title?: string
}

export async function login(dto: LoginDto): Promise<AuthTokens> {
  const { data } = await apiClient.post<AuthTokens>('/auth/login', dto)
  return data
}

export async function register(dto: RegisterDto): Promise<AuthTokens> {
  const { data } = await apiClient.post<AuthTokens>('/auth/register', dto)
  return data
}

export async function refresh(refreshToken: string, userId?: string): Promise<AuthTokens> {
  const { data } = await apiClient.post<AuthTokens>('/auth/refresh', { userId, refreshToken })
  return data
}

export async function logout(refreshToken: string): Promise<{ success: true }> {
  const { data } = await apiClient.post<{ success: true }>('/auth/logout', { refreshToken })
  return data
}

export async function getMe(): Promise<UserProfile> {
  const { data } = await apiClient.get<UserProfile>('/auth/me')
  return data
}

export async function updateMe(dto: UpdateProfileDto): Promise<UserProfile> {
  const { data } = await apiClient.patch<UserProfile>('/auth/me', dto)
  return data
}

export async function getPreferences(): Promise<UserPreferences> {
  const { data } = await apiClient.get<UserPreferences>('/auth/preferences')
  return data
}

export async function updatePreferences(dto: UserPreferences): Promise<UserPreferences> {
  const { data } = await apiClient.patch<UserPreferences>('/auth/preferences', dto)
  return data
}
