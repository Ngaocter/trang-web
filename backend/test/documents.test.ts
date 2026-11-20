import assert from 'node:assert/strict'
import test from 'node:test'
import { documentSchema } from '../src/documents.js'

const sourceWarehouseId = '93ee58b3-baf3-41af-a7db-d8bc75f83d2d'
const destinationWarehouseId = 'a4d11d82-568c-45b2-96ef-2a27700ab5fb'
const productId = 'ac21061e-824a-438c-99b7-b77dc2439d55'
const sqlSequentialWarehouseId = '4BD7556C-0ADF-F111-A3ED-68C6AC9885BD'
const baseLine = { productId, quantity: 3 }

test('accepts a valid inbound document', () => {
  const result = documentSchema.safeParse({
    type: 'Inbound',
    destinationWarehouseId,
    reason: 'Nhập hàng theo đơn mua',
    lines: [baseLine],
  })
  assert.equal(result.success, true)
})

test('accepts SQL Server sequential identifiers in documents', () => {
  const result = documentSchema.safeParse({
    type: 'Inbound',
    destinationWarehouseId: sqlSequentialWarehouseId,
    reason: 'Nhập hàng theo đơn mua',
    lines: [{ productId: sqlSequentialWarehouseId, quantity: 1 }],
  })
  assert.equal(result.success, true)
})

test('requires a source warehouse for outbound documents', () => {
  const result = documentSchema.safeParse({
    type: 'Outbound',
    reason: 'Xuất đơn hàng',
    lines: [baseLine],
  })
  assert.equal(result.success, false)
  if (!result.success) assert.ok(result.error.issues.some((issue) => issue.path.includes('sourceWarehouseId')))
})

test('rejects transfers to the same warehouse', () => {
  const result = documentSchema.safeParse({
    type: 'Transfer',
    sourceWarehouseId,
    destinationWarehouseId: sourceWarehouseId,
    reason: 'Điều chuyển',
    lines: [baseLine],
  })
  assert.equal(result.success, false)
})

test('rejects contradictory warehouses and repeated products', () => {
  const result = documentSchema.safeParse({
    type: 'Inbound',
    sourceWarehouseId,
    destinationWarehouseId,
    reason: 'Nhập hàng',
    lines: [baseLine, baseLine],
  })
  assert.equal(result.success, false)
})

test('requires a stocktake reason and rejects negative quantities', () => {
  const result = documentSchema.safeParse({
    type: 'Stocktake',
    sourceWarehouseId,
    reason: ' ',
    lines: [{ productId, quantity: -1 }],
  })
  assert.equal(result.success, false)
})

test('allows a zero counted quantity in a stocktake', () => {
  const result = documentSchema.safeParse({
    type: 'Stocktake',
    sourceWarehouseId,
    reason: 'Kiểm kê thực tế',
    lines: [{ productId, quantity: 0 }],
  })
  assert.equal(result.success, true)
})

test('rejects zero quantities for inbound documents', () => {
  const result = documentSchema.safeParse({
    type: 'Inbound',
    destinationWarehouseId,
    reason: 'Nhập hàng',
    lines: [{ productId, quantity: 0 }],
  })
  assert.equal(result.success, false)
})
