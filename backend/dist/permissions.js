export function canViewCatalog(role, resource) {
    if (role === 'Admin' || role === 'WarehouseManager')
        return true;
    if (role === 'WarehouseStaff')
        return resource === 'products' || resource === 'warehouses';
    if (role === 'Accountant')
        return resource === 'products' || resource === 'warehouses' || resource === 'suppliers';
    return resource === 'products' || resource === 'warehouses';
}
export function canManageCatalog(role, resource) {
    return role === 'Admin' ||
        (role === 'WarehouseManager' && ['products', 'categories', 'warehouses'].includes(resource));
}
export function canViewDocuments(role) {
    return role !== 'Viewer';
}
export function canCreateDocument(role, type) {
    if (role === 'Admin' || role === 'WarehouseManager')
        return true;
    return role === 'WarehouseStaff' && type !== 'Transfer';
}
export function canViewReports(role) {
    return role === 'Admin' || role === 'WarehouseManager' || role === 'Accountant';
}
export function canSeeFinancialData(role) {
    return role === 'Admin' || role === 'WarehouseManager' || role === 'Accountant';
}
export function canManageAccount(actorRole, actorWarehouseId, targetRole, targetWarehouseId) {
    return actorRole === 'Admin' ||
        (actorRole === 'WarehouseManager' &&
            targetRole === 'WarehouseStaff' &&
            Boolean(actorWarehouseId) &&
            actorWarehouseId === targetWarehouseId);
}
