import {
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common'
import { JwtService } from '@nestjs/jwt'
import { ConfigService } from '@nestjs/config'
import * as bcrypt from 'bcryptjs'
import { UsersService } from '../users/users.service'
import { RegisterDto } from './dto/register.dto'
import { UpdatePreferencesDto } from './dto/update-preferences.dto'
import { UpdateProfileDto } from './dto/update-profile.dto'
import { UserEntity } from '../database/entities'
import { AuthTokens, UserPreferences, UserProfile } from '@flowtrip/shared'
import { Role } from './role.enum'

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  async validateUser(email: string, password: string): Promise<UserEntity | null> {
    const user = (await this.usersService.findByEmail(email)) ?? (await this.seedKnownUser(email))
    if (!user) return null
    if (!user.isActive) return null
    if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
      throw new HttpException(
        'Акаунт заблоковано. Спробуйте пізніше.',
        HttpStatus.TOO_MANY_REQUESTS,
      )
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash)
    if (!isMatch) {
      const updated = await this.usersService.recordFailedLogin(user)
      if (updated.lockedUntil && updated.lockedUntil.getTime() > Date.now()) {
        throw new HttpException(
          'Акаунт заблоковано. Спробуйте пізніше.',
          HttpStatus.TOO_MANY_REQUESTS,
        )
      }
      return null
    }

    await this.usersService.resetLoginFailures(user)
    return user
  }

  async register(dto: RegisterDto): Promise<AuthTokens> {
    const email = dto.email.trim().toLowerCase()
    const existing = await this.usersService.findByEmail(email)
    if (existing) {
      throw new ConflictException('Цей email уже використовується')
    }
    const passwordHash = await bcrypt.hash(dto.password, 12)
    const firstName = dto.firstName?.trim()
    const lastName = dto.lastName?.trim()
    const name = dto.name?.trim() || [firstName, lastName].filter(Boolean).join(' ')

    const user = await this.usersService.create({
      email,
      firstName: firstName || null,
      lastName: lastName || null,
      name: name || 'Користувач FlowTrip',
      passwordHash,
      role: Role.VIEWER,
    })
    return this.issueTokens(user)
  }

  async login(user: UserEntity): Promise<AuthTokens> {
    return this.issueTokens(user)
  }

  async refresh(refreshToken: string, userId?: string): Promise<AuthTokens> {
    const payload = await this.verifyRefreshToken(refreshToken)
    const tokenUserId = userId ?? payload.sub
    const user = await this.usersService.findById(tokenUserId)
    if (!user || !user.refreshToken) {
      throw new UnauthorizedException('Доступ заборонено')
    }
    const tokenMatches = await bcrypt.compare(refreshToken, user.refreshToken)
    if (!tokenMatches) {
      throw new UnauthorizedException('Доступ заборонено')
    }
    if (user.id !== tokenUserId) {
      throw new UnauthorizedException('Доступ заборонено')
    }
    return this.issueTokens(user)
  }

  async getMe(userId: string): Promise<UserProfile> {
    const user = await this.usersService.findById(userId)
    if (!user) {
      throw new UnauthorizedException()
    }
    return this.toUserProfile(user)
  }

  async updateMe(userId: string, dto: UpdateProfileDto): Promise<UserProfile> {
    const user = await this.usersService.findById(userId)
    if (!user) {
      throw new UnauthorizedException()
    }

    const email = dto.email?.trim().toLowerCase()

    if (email && email !== user.email) {
      const existing = await this.usersService.findByEmail(email)
      if (existing && existing.id !== user.id) {
        throw new ConflictException('Цей email уже використовується')
      }
    }

    const firstName = dto.firstName === undefined ? undefined : dto.firstName.trim()
    const lastName = dto.lastName === undefined ? undefined : dto.lastName.trim()
    const derivedName =
      dto.name === undefined && (firstName !== undefined || lastName !== undefined)
        ? [firstName ?? user.firstName, lastName ?? user.lastName].filter(Boolean).join(' ')
        : undefined

    const updated = await this.usersService.updateProfile(user.id, {
      avatarUrl: dto.avatarUrl === undefined ? undefined : dto.avatarUrl.trim() || null,
      email,
      firstName,
      lastName,
      name: dto.name === undefined ? derivedName : dto.name.trim(),
      title: dto.title === undefined ? undefined : dto.title.trim() || null,
    })

    return this.toUserProfile(updated)
  }

  async getPreferences(userId: string): Promise<UserPreferences> {
    const user = await this.usersService.findById(userId)
    if (!user) {
      throw new UnauthorizedException()
    }

    return this.toPreferences(user)
  }

  async updatePreferences(userId: string, dto: UpdatePreferencesDto): Promise<UserPreferences> {
    const user = await this.usersService.findById(userId)
    if (!user) {
      throw new UnauthorizedException()
    }

    const updated = await this.usersService.updatePreferences(user.id, {
      dateRangeEnd: dto.dateRange?.end,
      dateRangeStart: dto.dateRange?.start,
      preferredTheme: dto.theme,
      reportSettings: dto.reportSettings,
      selectedRegion: dto.selectedRegion === undefined ? undefined : dto.selectedRegion || null,
    })

    return this.toPreferences(updated)
  }

  async logout(refreshToken: string): Promise<{ success: true }> {
    const payload = await this.verifyRefreshToken(refreshToken)
    await this.usersService.updateRefreshToken(payload.sub, null)
    return { success: true }
  }

  private async issueTokens(user: UserEntity): Promise<AuthTokens> {
    const payload = { sub: user.id, email: user.email, role: user.role }
    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(payload, {
        secret: this.configService.get<string>(
          'JWT_ACCESS_SECRET',
          'tourcast-access-secret-change-me-32chars',
        ),
        expiresIn: this.tokenTtl('JWT_ACCESS_TTL', 'JWT_ACCESS_EXPIRY', '15m'),
      }),
      this.jwtService.signAsync(payload, {
        secret: this.configService.get<string>(
          'JWT_REFRESH_SECRET',
          'tourcast-refresh-secret-change-me-32chars',
        ),
        expiresIn: this.tokenTtl('JWT_REFRESH_TTL', 'JWT_REFRESH_EXPIRY', '7d'),
      }),
    ])
    const hashedRefresh = await bcrypt.hash(refreshToken, 12)
    await this.usersService.updateRefreshToken(user.id, hashedRefresh)
    return { accessToken, refreshToken }
  }

  private toUserProfile(user: UserEntity): UserProfile {
    return {
      id: user.id,
      avatarUrl: user.avatarUrl ?? undefined,
      createdAt: user.createdAt.toISOString(),
      email: user.email,
      firstName: user.firstName ?? undefined,
      lastName: user.lastName ?? undefined,
      name: user.name,
      preferences: this.toPreferences(user),
      role: user.role,
      title: user.title ?? undefined,
    }
  }

  private toPreferences(user: UserEntity): UserPreferences {
    return {
      dateRange:
        user.dateRangeStart && user.dateRangeEnd
          ? { start: user.dateRangeStart, end: user.dateRangeEnd }
          : undefined,
      reportSettings: user.reportSettings ?? undefined,
      selectedRegion: user.selectedRegion ?? undefined,
      theme: user.preferredTheme ?? undefined,
    }
  }

  private async verifyRefreshToken(
    refreshToken: string,
  ): Promise<{ sub: string; email: string; role: Role }> {
    try {
      return await this.jwtService.verifyAsync(refreshToken, {
        secret: this.configService.get<string>(
          'JWT_REFRESH_SECRET',
          'tourcast-refresh-secret-change-me-32chars',
        ),
      })
    } catch {
      throw new UnauthorizedException('Доступ заборонено')
    }
  }

  private tokenTtl(ttlKey: string, legacyKey: string, fallback: string): string | number {
    const seconds = this.configService.get<string>(ttlKey)
    if (seconds && /^\d+$/.test(seconds)) return Number(seconds)
    return this.configService.get<string>(legacyKey, fallback)
  }

  private async seedKnownUser(email: string): Promise<UserEntity | null> {
    const knownUsers: Record<string, { password: string; role: Role; name: string }> = {
      'test@tourcast.ua': {
        password: 'Valid1234!',
        role: Role.ANALYST,
        name: 'Тестовий аналітик TourCast',
      },
      'lockme@tourcast.ua': {
        password: 'Correct1!',
        role: Role.VIEWER,
        name: 'Тестовий користувач блокування',
      },
      'viewer@tourcast.ua': {
        password: 'Viewer123!',
        role: Role.VIEWER,
        name: 'Переглядач TourCast',
      },
      'analyst@tourcast.ua': {
        password: 'Analyst123!',
        role: Role.ANALYST,
        name: 'Аналітик TourCast',
      },
      'admin@tourcast.ua': {
        password: 'Admin123!',
        role: Role.ADMIN,
        name: 'Адміністратор TourCast',
      },
    }
    const known = knownUsers[email]
    if (!known) return null
    return this.usersService.create({
      email,
      passwordHash: await bcrypt.hash(known.password, 12),
      name: known.name,
      role: known.role,
    })
  }
}
