import assert from 'node:assert/strict'
import test from 'node:test'
import { changePasswordSchema, createUserSchema } from '../src/users.js'

const warehouseId = '93ee58b3-baf3-41af-a7db-d8bc75f83d2d'
const sqlSequentialWarehouseId = '4BD7556C-0ADF-F111-A3ED-68C6AC9885BD'
const validAccount = {
  email: 'staff@example.com',
  displayName: 'Nguyen Van An',
  password: 'StrongPass123!',
  role: 'WarehouseStaff',
  warehouseId,
}

test('accepts a warehouse account with a strong initial password', () => {
  assert.equal(createUserSchema.safeParse(validAccount).success, true)
})

test('accepts SQL Server sequential uniqueidentifier values', () => {
  assert.equal(createUserSchema.safeParse({ ...validAccount, warehouseId: sqlSequentialWarehouseId }).success, true)
  assert.equal(createUserSchema.safeParse({ ...validAccount, warehouseId: 'not-a-guid' }).success, false)
})

test('requires a warehouse for warehouse roles', () => {
  const result = createUserSchema.safeParse({ ...validAccount, warehouseId: null })
  assert.equal(result.success, false)
  if (!result.success) assert.ok(result.error.issues.some((issue) => issue.path.includes('warehouseId')))
})

test('does not allow assigning a warehouse to office roles', () => {
  const result = createUserSchema.safeParse({ ...validAccount, role: 'Accountant' })
  assert.equal(result.success, false)
})

test('rejects weak passwords and invalid email addresses', () => {
  const weakPassword = createUserSchema.safeParse({ ...validAccount, password: 'password1234' })
  const invalidEmail = createUserSchema.safeParse({ ...validAccount, email: 'not-an-email' })
  assert.equal(weakPassword.success, false)
  assert.equal(invalidEmail.success, false)
})

test('trims account email and display name', () => {
  const result = createUserSchema.safeParse({
    ...validAccount,
    email: '  Staff@example.com ',
    displayName: '  Nguyen Van An  ',
  })
  assert.equal(result.success, true)
  if (result.success) {
    assert.equal(result.data.email, 'Staff@example.com')
    assert.equal(result.data.displayName, 'Nguyen Van An')
  }
})

test('requires a strong, different password when changing credentials', () => {
  assert.equal(changePasswordSchema.safeParse({
    currentPassword: 'OldStrong123!',
    newPassword: 'NewStrong123!',
  }).success, true)
  assert.equal(changePasswordSchema.safeParse({
    currentPassword: 'OldStrong123!',
    newPassword: 'weakpassword',
  }).success, false)
  assert.equal(changePasswordSchema.safeParse({
    currentPassword: 'SameStrong123!',
    newPassword: 'SameStrong123!',
  }).success, false)
})
