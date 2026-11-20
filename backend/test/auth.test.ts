import assert from 'node:assert/strict'
import { test } from 'node:test'
import { isCurrentTokenVersion } from '../src/auth.js'

test('accepts current token versions and legacy version-zero tokens', () => {
  assert.equal(isCurrentTokenVersion(3, 3), true)
  assert.equal(isCurrentTokenVersion(undefined, 0), true)
})

test('rejects stale and malformed token versions', () => {
  assert.equal(isCurrentTokenVersion(2, 3), false)
  assert.equal(isCurrentTokenVersion('3', 3), false)
})
