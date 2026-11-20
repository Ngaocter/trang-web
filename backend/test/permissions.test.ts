import assert from 'node:assert/strict'
import test from 'node:test'
import {
  canCreateDocument,
  canManageAccount,
  canManageCatalog,
  canSeeFinancialData,
  canViewCatalog,
  canViewDocuments,
  canViewReports,
} from '../src/permissions.js'

test('warehouse staff can only view operational catalogs and documents', () => {
  assert.equal(canViewCatalog('WarehouseStaff', 'products'), true)
  assert.equal(canViewCatalog('WarehouseStaff', 'suppliers'), false)
  assert.equal(canViewDocuments('WarehouseStaff'), true)
  assert.equal(canCreateDocument('WarehouseStaff', 'Inbound'), true)
  assert.equal(canCreateDocument('WarehouseStaff', 'Stocktake'), true)
  assert.equal(canCreateDocument('WarehouseStaff', 'Transfer'), false)
  assert.equal(canManageCatalog('WarehouseStaff', 'products'), false)
  assert.equal(canViewReports('WarehouseStaff'), false)
  assert.equal(canSeeFinancialData('WarehouseStaff'), false)
})

test('accountants and viewers receive distinct read-only access', () => {
  assert.equal(canViewCatalog('Accountant', 'suppliers'), true)
  assert.equal(canViewDocuments('Accountant'), true)
  assert.equal(canViewReports('Accountant'), true)
  assert.equal(canSeeFinancialData('Accountant'), true)

  assert.equal(canViewCatalog('Viewer', 'products'), true)
  assert.equal(canViewCatalog('Viewer', 'suppliers'), false)
  assert.equal(canViewDocuments('Viewer'), false)
  assert.equal(canViewReports('Viewer'), false)
  assert.equal(canSeeFinancialData('Viewer'), false)
})

test('warehouse managers can manage only their own warehouse staff', () => {
  assert.equal(canManageCatalog('WarehouseManager', 'products'), true)
  assert.equal(canManageCatalog('WarehouseManager', 'suppliers'), false)
  assert.equal(canManageAccount('WarehouseManager', 'warehouse-a', 'WarehouseStaff', 'warehouse-a'), true)
  assert.equal(canManageAccount('WarehouseManager', 'warehouse-a', 'WarehouseStaff', 'warehouse-b'), false)
  assert.equal(canManageAccount('WarehouseManager', 'warehouse-a', 'Admin', null), false)
  assert.equal(canManageAccount('Admin', null, 'Admin', null), true)
})
