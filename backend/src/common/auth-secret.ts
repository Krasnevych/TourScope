import { ConfigService } from '@nestjs/config'
export function authSecret(config: ConfigService, key: string): string {
  const secret = config.get<string>(key)
  if (!secret || secret.length < 32) throw new Error(`${key} must contain at least 32 characters`)
  return secret
}
