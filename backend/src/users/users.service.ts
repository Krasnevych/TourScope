import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { Repository } from 'typeorm'
import { UserEntity } from '../database/entities'
import { Role } from '../auth/role.enum'

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(UserEntity)
    private readonly usersRepository: Repository<UserEntity>,
  ) {}

  async findByEmail(email: string): Promise<UserEntity | null> {
    return this.usersRepository.findOneBy({ email })
  }

  async findById(id: string): Promise<UserEntity | null> {
    return this.usersRepository.findOneBy({ id })
  }

  async create(data: {
    email: string
    passwordHash: string
    name: string
    firstName?: string | null
    lastName?: string | null
    role?: Role
    title?: string | null
    avatarUrl?: string | null
  }): Promise<UserEntity> {
    const user = this.usersRepository.create(data)
    return this.usersRepository.save(user)
  }

  async updateProfile(
    userId: string,
    data: {
      avatarUrl?: string | null
      email?: string
      firstName?: string | null
      lastName?: string | null
      name?: string
      title?: string | null
    },
  ): Promise<UserEntity> {
    const user = await this.usersRepository.findOneByOrFail({ id: userId })

    if (data.email !== undefined) {
      user.email = data.email
    }

    if (data.name !== undefined) {
      user.name = data.name
    }

    if (data.firstName !== undefined) {
      user.firstName = data.firstName
    }

    if (data.lastName !== undefined) {
      user.lastName = data.lastName
    }

    if (data.title !== undefined) {
      user.title = data.title
    }

    if (data.avatarUrl !== undefined) {
      user.avatarUrl = data.avatarUrl
    }

    return this.usersRepository.save(user)
  }

  async updatePreferences(
    userId: string,
    data: {
      dateRangeEnd?: string | null
      dateRangeStart?: string | null
      preferredTheme?: 'white' | 'dark' | null
      reportSettings?: Record<string, unknown> | null
      selectedRegion?: string | null
    },
  ): Promise<UserEntity> {
    const user = await this.usersRepository.findOneByOrFail({ id: userId })

    if (data.preferredTheme !== undefined) {
      user.preferredTheme = data.preferredTheme
    }

    if (data.selectedRegion !== undefined) {
      user.selectedRegion = data.selectedRegion
    }

    if (data.dateRangeStart !== undefined) {
      user.dateRangeStart = data.dateRangeStart
    }

    if (data.dateRangeEnd !== undefined) {
      user.dateRangeEnd = data.dateRangeEnd
    }

    if (data.reportSettings !== undefined) {
      user.reportSettings = data.reportSettings
    }

    return this.usersRepository.save(user)
  }

  async updateRefreshToken(userId: string, refreshToken: string | null): Promise<UserEntity> {
    const user = await this.usersRepository.findOneByOrFail({ id: userId })
    user.refreshToken = refreshToken
    return this.usersRepository.save(user)
  }

  async recordFailedLogin(user: UserEntity): Promise<UserEntity> {
    const now = new Date()
    const lastFailure = user.lastFailedLoginAt?.getTime() ?? 0
    const withinWindow = now.getTime() - lastFailure <= 10 * 60 * 1000
    user.loginAttempts = withinWindow ? user.loginAttempts + 1 : 1
    user.lastFailedLoginAt = now
    if (user.loginAttempts >= 5) {
      user.lockedUntil = new Date(now.getTime() + 15 * 60 * 1000)
    }
    return this.usersRepository.save(user)
  }

  async resetLoginFailures(user: UserEntity): Promise<UserEntity> {
    user.loginAttempts = 0
    user.lockedUntil = null
    user.lastFailedLoginAt = null
    return this.usersRepository.save(user)
  }

  async findAll(): Promise<UserEntity[]> {
    return this.usersRepository.find()
  }

  async updateRole(userId: string, role: Role): Promise<UserEntity> {
    const user = await this.usersRepository.findOneByOrFail({ id: userId })
    user.role = role
    return this.usersRepository.save(user)
  }

  async updateStatus(userId: string, isActive: boolean): Promise<UserEntity> {
    const user = await this.usersRepository.findOneByOrFail({ id: userId })
    user.isActive = isActive
    return this.usersRepository.save(user)
  }
}
