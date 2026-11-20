import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  createPasswordResetToken,
  hashPasswordResetToken,
  passwordResetConfirmationSchema,
  passwordResetRequestSchema,
} from '../src/password-reset.js'

test('normalizes password reset request email addresses', () => {
  assert.deepEqual(passwordResetRequestSchema.parse({ email: '  USER@example.com ' }), {
    email: 'user@example.com',
  })
})

test('creates a high-entropy token and stores only its fixed-length hash', () => {
  const { token, tokenHash } = createPasswordResetToken()
  assert.match(token, /^[a-f0-9]{64}$/)
  assert.equal(tokenHash.length, 32)
  assert.deepEqual(tokenHash, hashPasswordResetToken(token))
  assert.notEqual(tokenHash.toString('hex'), token)
})

test('requires a valid reset token and a strong replacement password', () => {
  assert.equal(passwordResetConfirmationSchema.safeParse({
    token: 'not-a-token',
    newPassword: 'StrongPass123!',
  }).success, false)
  assert.equal(passwordResetConfirmationSchema.safeParse({
    token: 'a'.repeat(64),
    newPassword: 'weak',
  }).success, false)
  assert.equal(passwordResetConfirmationSchema.safeParse({
    token: 'a'.repeat(64),
    newPassword: 'StrongPass123!',
  }).success, true)
})
