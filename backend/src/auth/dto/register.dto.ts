import { IsEmail, IsOptional, IsString, MinLength, MaxLength } from 'class-validator'

export class RegisterDto {
  @IsEmail()
  email!: string

  @IsString()
  @MinLength(8)
  @MaxLength(64)
  password!: string

  @IsString()
  @MinLength(2)
  @MaxLength(100)
  @IsOptional()
  name?: string

  @IsString()
  @MinLength(2)
  @MaxLength(60)
  @IsOptional()
  firstName?: string

  @IsString()
  @MinLength(2)
  @MaxLength(60)
  @IsOptional()
  lastName?: string
}
