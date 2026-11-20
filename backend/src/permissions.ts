import type { Role } from './auth.js'

export type CatalogResource = 'products' | 'categories' | 'warehouses' | 'suppliers' | 'customers'
export type DocumentType = 'Inbound' | 'Outbound' | 'Transfer' | 'Stocktake'

export function canViewCatalog(role: Role, resource: CatalogResource): boolean {
  if (role === 'Admin' || role === 'WarehouseManager') return true
  if (role === 'WarehouseStaff') return resource === 'products' || resource === 'warehouses'
  if (role === 'Accountant') return resource === 'products' || resource === 'warehouses' || resource === 'suppliers'
  return resource === 'products' || resource === 'warehouses'
}

export function canManageCatalog(role: Role, resource: CatalogResource): boolean {
  return role === 'Admin' ||
    (role === 'WarehouseManager' && ['products', 'categories', 'warehouses'].includes(resource))
}

export function canViewDocuments(role: Role): boolean {
  return role !== 'Viewer'
}

export function canCreateDocument(role: Role, type: DocumentType): boolean {
  if (role === 'Admin' || role === 'WarehouseManager') return true
  return role === 'WarehouseStaff' && type !== 'Transfer'
}

export function canViewReports(role: Role): boolean {
  return role === 'Admin' || role === 'WarehouseManager' || role === 'Accountant'
}

export function canSeeFinancialData(role: Role): boolean {
  return role === 'Admin' || role === 'WarehouseManager' || role === 'Accountant'
}

export function canManageAccount(
  actorRole: Role,
  actorWarehouseId: string | null,
  targetRole: string,
  targetWarehouseId: string | null,
): boolean {
  return actorRole === 'Admin' ||
    (actorRole === 'WarehouseManager' &&
      targetRole === 'WarehouseStaff' &&
      Boolean(actorWarehouseId) &&
      actorWarehouseId === targetWarehouseId)
}
