import { createHash, randomBytes } from 'node:crypto'
import { z } from 'zod'
import { strongPasswordSchema } from './users.js'

export const passwordResetRequestSchema = z.object({
  email: z.string().trim().email().max(254).transform((email) => email.toLowerCase()),
})

export const passwordResetConfirmationSchema = z.object({
  token: z.string().regex(/^[a-f0-9]{64}$/i),
  newPassword: strongPasswordSchema,
})

export function createPasswordResetToken(): { token: string; tokenHash: Buffer } {
  const token = randomBytes(32).toString('hex')
  return { token, tokenHash: hashPasswordResetToken(token) }
}

export function hashPasswordResetToken(token: string): Buffer {
  return createHash('sha256').update(token.toLowerCase(), 'utf8').digest()
}
