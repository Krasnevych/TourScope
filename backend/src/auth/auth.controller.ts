import {
  Controller,
  Post,
  Get,
  Body,
  Patch,
  UseGuards,
  Request,
  HttpCode,
  HttpStatus,
} from '@nestjs/common'
import { AuthService } from './auth.service'
import { RegisterDto } from './dto/register.dto'
import { UpdatePreferencesDto } from './dto/update-preferences.dto'
import { UpdateProfileDto } from './dto/update-profile.dto'
import { LocalAuthGuard } from './guards/local-auth.guard'
import { JwtAuthGuard } from './guards/jwt-auth.guard'
import { AuthTokens, UserPreferences, UserProfile } from '@flowtrip/shared'
import { UserEntity } from '../database/entities'

interface RequestWithUser {
  user: UserEntity & { userId?: string }
}

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register')
  async register(@Body() dto: RegisterDto): Promise<AuthTokens> {
    return this.authService.register(dto)
  }

  @UseGuards(LocalAuthGuard)
  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(@Request() req: RequestWithUser): Promise<AuthTokens> {
    return this.authService.login(req.user)
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  async refresh(@Body() body: { userId?: string; refreshToken: string }): Promise<AuthTokens> {
    return this.authService.refresh(body.refreshToken, body.userId)
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  async logout(@Body() body: { refreshToken: string }): Promise<{ success: true }> {
    return this.authService.logout(body.refreshToken)
  }

  @UseGuards(JwtAuthGuard)
  @Get('me')
  async getMe(@Request() req: RequestWithUser): Promise<UserProfile> {
    const userId = req.user.userId || req.user.id
    return this.authService.getMe(userId)
  }

  @UseGuards(JwtAuthGuard)
  @Patch('me')
  async updateMe(
    @Request() req: RequestWithUser,
    @Body() dto: UpdateProfileDto,
  ): Promise<UserProfile> {
    const userId = req.user.userId || req.user.id
    return this.authService.updateMe(userId, dto)
  }

  @UseGuards(JwtAuthGuard)
  @Get('preferences')
  async getPreferences(@Request() req: RequestWithUser): Promise<UserPreferences> {
    const userId = req.user.userId || req.user.id
    return this.authService.getPreferences(userId)
  }

  @UseGuards(JwtAuthGuard)
  @Patch('preferences')
  async updatePreferences(
    @Request() req: RequestWithUser,
    @Body() dto: UpdatePreferencesDto,
  ): Promise<UserPreferences> {
    const userId = req.user.userId || req.user.id
    return this.authService.updatePreferences(userId, dto)
  }
}
