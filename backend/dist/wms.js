import { randomUUID } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import express from 'express';
import { join } from 'node:path';
import { z } from 'zod';
import { authenticate, authorize } from './auth.js';
import { getPool, sql } from './db.js';
import { sqlUniqueIdentifierSchema } from './ids.js';
import { canManageCatalog, canSeeFinancialData, canViewCatalog, canViewDocuments, canViewReports, } from './permissions.js';
import { isProductImageKey, isUploadedProductImageKey, productImageDirectory, productImageExtension, } from './product-images.js';
const catalogDefinitions = {
    categories: {
        table: 'Categories',
        select: `SELECT c.Id, c.Code, c.Name, c.ParentId, p.Name AS ParentName, c.IsActive FROM dbo.Categories c LEFT JOIN dbo.Categories p ON p.Id = c.ParentId`,
        fields: { code: 'Code', name: 'Name', parentId: 'ParentId' },
        schema: z.object({ code: z.string().trim().min(1).max(30), name: z.string().trim().min(1).max(120), parentId: sqlUniqueIdentifierSchema.nullable().optional() }),
        types: { code: sql.NVarChar(30), name: sql.NVarChar(120), parentId: sql.UniqueIdentifier },
    },
    warehouses: {
        table: 'Warehouses',
        select: `SELECT Id, Code, Name, Address, IsActive, CreatedAt FROM dbo.Warehouses`,
        fields: { code: 'Code', name: 'Name', address: 'Address' },
        schema: z.object({ code: z.string().trim().min(1).max(30), name: z.string().trim().min(1).max(150), address: z.string().max(300).nullable().optional() }),
        types: { code: sql.NVarChar(30), name: sql.NVarChar(150), address: sql.NVarChar(300) },
    },
    suppliers: {
        table: 'Suppliers',
        select: `SELECT Id, Code, Name, TaxCode, ContactName, Phone, Email, Address, IsActive FROM dbo.Suppliers`,
        fields: { code: 'Code', name: 'Name', taxCode: 'TaxCode', contactName: 'ContactName', phone: 'Phone', email: 'Email', address: 'Address' },
        schema: z.object({
            code: z.string().trim().min(1).max(30), name: z.string().trim().min(1).max(200),
            taxCode: z.string().max(30).nullable().optional(), contactName: z.string().max(120).nullable().optional(),
            phone: z.string().max(30).nullable().optional(), email: z.string().email().max(254).nullable().optional(),
            address: z.string().max(300).nullable().optional(),
        }),
        types: { code: sql.NVarChar(30), name: sql.NVarChar(200), taxCode: sql.NVarChar(30), contactName: sql.NVarChar(120), phone: sql.NVarChar(30), email: sql.NVarChar(254), address: sql.NVarChar(300) },
    },
    customers: {
        table: 'Customers',
        select: `SELECT Id, Code, Name, TaxCode, ContactName, Phone, Email, Address, IsActive FROM dbo.Customers`,
        fields: { code: 'Code', name: 'Name', taxCode: 'TaxCode', contactName: 'ContactName', phone: 'Phone', email: 'Email', address: 'Address' },
        schema: z.object({
            code: z.string().trim().min(1).max(30), name: z.string().trim().min(1).max(200),
            taxCode: z.string().max(30).nullable().optional(), contactName: z.string().max(120).nullable().optional(),
            phone: z.string().max(30).nullable().optional(), email: z.string().email().max(254).nullable().optional(),
            address: z.string().max(300).nullable().optional(),
        }),
        types: { code: sql.NVarChar(30), name: sql.NVarChar(200), taxCode: sql.NVarChar(30), contactName: sql.NVarChar(120), phone: sql.NVarChar(30), email: sql.NVarChar(254), address: sql.NVarChar(300) },
    },
    products: {
        table: 'Products',
        select: `SELECT p.Id, p.Sku, p.Name, p.ImageKey, p.CategoryId, c.Name AS CategoryName, p.Unit, p.UnitCost, p.MinimumStock, p.IsActive, COALESCE(SUM(i.Quantity), 0) AS Quantity FROM dbo.Products p LEFT JOIN dbo.Categories c ON c.Id = p.CategoryId LEFT JOIN dbo.Inventory i ON i.ProductId = p.Id AND (@warehouseId IS NULL OR i.WarehouseId = @warehouseId) GROUP BY p.Id, p.Sku, p.Name, p.ImageKey, p.CategoryId, c.Name, p.Unit, p.UnitCost, p.MinimumStock, p.IsActive`,
        fields: { sku: 'Sku', name: 'Name', imageKey: 'ImageKey', categoryId: 'CategoryId', unit: 'Unit', unitCost: 'UnitCost', minimumStock: 'MinimumStock' },
        schema: z.object({
            sku: z.string().trim().min(1).max(50), name: z.string().trim().min(1).max(200),
            imageKey: z.string().max(50).refine(isProductImageKey).nullable().optional(),
            categoryId: sqlUniqueIdentifierSchema.nullable().optional(), unit: z.string().trim().min(1).max(30),
            unitCost: z.number().nonnegative().max(1000000000), minimumStock: z.number().nonnegative().max(1000000000),
        }),
        types: { sku: sql.NVarChar(50), name: sql.NVarChar(200), imageKey: sql.NVarChar(50), categoryId: sql.UniqueIdentifier, unit: sql.NVarChar(30), unitCost: sql.Decimal(18, 2), minimumStock: sql.Decimal(18, 3) },
    },
};
const catalogPatchSchemas = {
    categories: z.object({
        code: z.string().trim().min(1).max(30), name: z.string().trim().min(1).max(120),
        parentId: sqlUniqueIdentifierSchema.nullable().optional(),
    }),
    warehouses: z.object({
        code: z.string().trim().min(1).max(30), name: z.string().trim().min(1).max(150),
        address: z.string().max(300).nullable().optional(),
    }),
    suppliers: z.object({
        code: z.string().trim().min(1).max(30), name: z.string().trim().min(1).max(200),
        taxCode: z.string().max(30).nullable().optional(), contactName: z.string().max(120).nullable().optional(),
        phone: z.string().max(30).nullable().optional(), email: z.string().email().max(254).nullable().optional(),
        address: z.string().max(300).nullable().optional(),
    }),
    customers: z.object({
        code: z.string().trim().min(1).max(30), name: z.string().trim().min(1).max(200),
        taxCode: z.string().max(30).nullable().optional(), contactName: z.string().max(120).nullable().optional(),
        phone: z.string().max(30).nullable().optional(), email: z.string().email().max(254).nullable().optional(),
        address: z.string().max(300).nullable().optional(),
    }),
    products: z.object({
        sku: z.string().trim().min(1).max(50), name: z.string().trim().min(1).max(200),
        imageKey: z.string().max(50).refine(isProductImageKey).nullable().optional(),
        categoryId: sqlUniqueIdentifierSchema.nullable().optional(), unit: z.string().trim().min(1).max(30),
        unitCost: z.number().nonnegative().max(1000000000),
        minimumStock: z.number().nonnegative().max(1000000000),
    }),
};
function isCatalogName(value) {
    return Object.hasOwn(catalogDefinitions, value);
}
function routeParam(value) {
    return typeof value === 'string' ? value : value?.[0] ?? '';
}
function logFailure(res, error, next) {
    const databaseError = error;
    if (databaseError.number === 2601 || databaseError.number === 2627) {
        res.status(409).json({ error: 'Mã hoặc thông tin đã tồn tại.' });
        return;
    }
    next(error);
}
export const wmsRouter = express.Router();
const requireReportAccess = (req, res, next) => {
    if (!canViewReports(req.user.role)) {
        res.status(403).json({ error: 'Tài khoản không có quyền xem báo cáo.' });
        return;
    }
    next();
};
wmsRouter.use(authenticate);
wmsRouter.use((req, res, next) => {
    if ((req.user?.role === 'WarehouseManager' || req.user?.role === 'WarehouseStaff') && !req.user.warehouseId) {
        res.status(403).json({ error: 'Tài khoản kho phải được gán kho trước khi sử dụng nghiệp vụ.' });
        return;
    }
    next();
});
wmsRouter.post('/catalog/products/images', authorize('Admin', 'WarehouseManager'), express.raw({ type: ['image/jpeg', 'image/png', 'image/webp'], limit: '5mb' }), async (req, res, next) => {
    if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
        res.status(415).json({ error: 'Chỉ hỗ trợ ảnh JPEG, PNG hoặc WebP.' });
        return;
    }
    const contentType = req.get('content-type')?.split(';', 1)[0]?.trim().toLowerCase() ?? '';
    const extension = productImageExtension(contentType, req.body);
    if (!extension) {
        res.status(415).json({ error: 'Định dạng ảnh không khớp với nội dung tệp.' });
        return;
    }
    const imageKey = `upload_${randomUUID()}.${extension}`;
    try {
        await mkdir(productImageDirectory, { recursive: true });
        await writeFile(join(productImageDirectory, imageKey), req.body, { flag: 'wx' });
        res.status(201).json({ imageKey });
    }
    catch (error) {
        next(error);
    }
});
wmsRouter.delete('/catalog/products/images/:imageKey', authorize('Admin', 'WarehouseManager'), async (req, res, next) => {
    const imageKey = z.string().max(50).refine(isUploadedProductImageKey).safeParse(routeParam(req.params.imageKey));
    if (!imageKey.success) {
        res.status(400).json({ error: 'Ảnh tải lên không hợp lệ.' });
        return;
    }
    try {
        const pool = await getPool();
        const usage = await pool.request()
            .input('imageKey', sql.NVarChar(50), imageKey.data)
            .query('SELECT COUNT_BIG(*) AS ImageUsage FROM dbo.Products WHERE ImageKey = @imageKey');
        if (Number(usage.recordset[0]?.ImageUsage ?? 0) > 0) {
            res.status(409).json({ error: 'Ảnh đang được sản phẩm sử dụng.' });
            return;
        }
        await unlink(join(productImageDirectory, imageKey.data));
        res.json({ deleted: true });
    }
    catch (error) {
        if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'ENOENT') {
            res.status(404).json({ error: 'Không tìm thấy ảnh đã tải lên.' });
            return;
        }
        next(error);
    }
});
wmsRouter.get('/catalog/:resource', async (req, res, next) => {
    const resource = routeParam(req.params.resource);
    if (!isCatalogName(resource)) {
        res.status(404).json({ error: 'Không tìm thấy danh mục.' });
        return;
    }
    if (!canViewCatalog(req.user.role, resource)) {
        res.status(403).json({ error: 'Tài khoản không có quyền xem danh mục này.' });
        return;
    }
    try {
        const pool = await getPool();
        const result = await pool.request()
            .input('warehouseId', sql.UniqueIdentifier, req.user?.warehouseId)
            .query(`${catalogDefinitions[resource].select}${resource === 'warehouses' && req.user?.warehouseId ? ' WHERE Id = @warehouseId' : ''} ORDER BY 2`);
        const data = result.recordset;
        res.json({
            data: resource === 'products' && !canSeeFinancialData(req.user.role)
                ? data.map(({ UnitCost: _unitCost, ...row }) => row)
                : data,
        });
    }
    catch (error) {
        next(error);
    }
});
wmsRouter.post('/catalog/:resource', authorize('Admin', 'WarehouseManager'), async (req, res, next) => {
    const resource = routeParam(req.params.resource);
    if (!isCatalogName(resource)) {
        res.status(404).json({ error: 'Không tìm thấy danh mục.' });
        return;
    }
    if (!canManageCatalog(req.user.role, resource) ||
        (resource === 'warehouses' && req.user.role === 'WarehouseManager')) {
        res.status(403).json({ error: 'Tài khoản không có quyền tạo mục này.' });
        return;
    }
    const definition = catalogDefinitions[resource];
    const parsed = definition.schema.safeParse(req.body);
    if (!parsed.success) {
        res.status(400).json({ error: 'Vui lòng kiểm tra các trường bắt buộc và định dạng dữ liệu.', details: parsed.error.flatten() });
        return;
    }
    try {
        const pool = await getPool();
        const id = randomUUID();
        const entries = Object.entries(definition.fields);
        const request = pool.request().input('id', sql.UniqueIdentifier, id).input('userId', sql.UniqueIdentifier, req.user.id);
        for (const [key, column] of entries) {
            const value = parsed.data[key];
            const type = definition.types[key];
            request.input(key, type, value ?? null);
        }
        const columns = entries.map(([, column]) => column);
        const result = await request.query(`
      INSERT INTO dbo.${definition.table} (Id, ${columns.join(', ')})
      OUTPUT inserted.Id
      VALUES (@id, ${entries.map(([key]) => `@${key}`).join(', ')});
      INSERT INTO dbo.ActivityLogs (UserId, Action, EntityType, EntityId)
      VALUES (@userId, 'Created', '${resource}', @id);`);
        res.status(201).json({ id: result.recordset[0]?.Id ?? id });
    }
    catch (error) {
        logFailure(res, error, next);
    }
});
wmsRouter.patch('/catalog/:resource/:id', authorize('Admin', 'WarehouseManager'), async (req, res, next) => {
    const resource = routeParam(req.params.resource);
    const id = sqlUniqueIdentifierSchema.safeParse(routeParam(req.params.id));
    if (!isCatalogName(resource) || !id.success) {
        res.status(400).json({ error: 'Danh mục hoặc mã bản ghi không hợp lệ.' });
        return;
    }
    if (!canManageCatalog(req.user.role, resource)) {
        res.status(403).json({ error: 'Tài khoản không có quyền cập nhật mục này.' });
        return;
    }
    if (resource === 'warehouses' && req.user.role === 'WarehouseManager' && id.data !== req.user.warehouseId) {
        res.status(403).json({ error: 'Chỉ được quản lý kho được gán cho tài khoản.' });
        return;
    }
    const definition = catalogDefinitions[resource];
    const fields = catalogPatchSchemas[resource].extend({ isActive: z.boolean().optional() }).partial().safeParse(req.body);
    if (!fields.success || Object.keys(req.body).length === 0) {
        res.status(400).json({ error: 'Thông tin cập nhật không hợp lệ.' });
        return;
    }
    if (resource === 'warehouses' && req.user.role === 'WarehouseManager' && fields.data.isActive !== undefined) {
        res.status(403).json({ error: 'Chỉ quản trị viên mới có thể ngừng hoặc kích hoạt kho.' });
        return;
    }
    try {
        const pool = await getPool();
        const request = pool.request()
            .input('id', sql.UniqueIdentifier, id.data)
            .input('userId', sql.UniqueIdentifier, req.user.id);
        const updates = [];
        for (const [field, column] of Object.entries(definition.fields)) {
            if (Object.hasOwn(fields.data, field)) {
                const type = definition.types[field];
                request.input(field, type, fields.data[field] ?? null);
                updates.push(`${column} = @${field}`);
            }
        }
        if (fields.data.isActive !== undefined) {
            request.input('isActive', sql.Bit, fields.data.isActive);
            updates.push('IsActive = @isActive');
        }
        if (updates.length === 0) {
            res.status(400).json({ error: 'Không có trường nào để cập nhật.' });
            return;
        }
        const result = await request.query(`
      UPDATE dbo.${definition.table} SET ${updates.join(', ')} WHERE Id = @id;
      IF @@ROWCOUNT = 0 THROW 51010, 'Record not found.', 1;
      INSERT INTO dbo.ActivityLogs (UserId, Action, EntityType, EntityId)
      VALUES (@userId, 'Updated', '${resource}', @id);`);
        res.json({ updated: true, rowsAffected: result.rowsAffected[0] });
    }
    catch (error) {
        logFailure(res, error, next);
    }
});
wmsRouter.get('/inventory', async (req, res, next) => {
    try {
        const pool = await getPool();
        const result = await pool.request()
            .input('warehouseId', sql.UniqueIdentifier, req.user?.warehouseId)
            .query(`
        SELECT i.WarehouseId, w.Name AS WarehouseName, i.ProductId, p.Sku, p.Name AS ProductName,
          c.Name AS CategoryName, p.Unit, i.Quantity, p.MinimumStock, p.UnitCost,
          i.Quantity * p.UnitCost AS StockValue, i.UpdatedAt,
          CASE WHEN i.Quantity = 0 THEN 'OutOfStock'
            WHEN i.Quantity < p.MinimumStock THEN 'LowStock' ELSE 'Available' END AS StockStatus
        FROM dbo.Inventory i
        JOIN dbo.Warehouses w ON w.Id = i.WarehouseId
        JOIN dbo.Products p ON p.Id = i.ProductId
        LEFT JOIN dbo.Categories c ON c.Id = p.CategoryId
        WHERE @warehouseId IS NULL OR i.WarehouseId = @warehouseId
        ORDER BY p.Name`);
        const data = result.recordset;
        res.json({
            data: canSeeFinancialData(req.user.role)
                ? data
                : data.map(({ UnitCost: _unitCost, StockValue: _stockValue, ...row }) => row),
        });
    }
    catch (error) {
        next(error);
    }
});
wmsRouter.get('/documents/:id', async (req, res, next) => {
    if (!canViewDocuments(req.user.role)) {
        res.status(403).json({ error: 'Tài khoản không có quyền xem chứng từ.' });
        return;
    }
    const id = sqlUniqueIdentifierSchema.safeParse(req.params.id);
    if (!id.success) {
        res.status(400).json({ error: 'Mã chứng từ không hợp lệ.' });
        return;
    }
    try {
        const pool = await getPool();
        const result = await pool.request()
            .input('id', sql.UniqueIdentifier, id.data)
            .input('warehouseId', sql.UniqueIdentifier, req.user?.warehouseId)
            .input('isStaff', sql.Bit, req.user.role === 'WarehouseStaff')
            .query(`
        SELECT d.Id, d.DocumentNumber, d.Type, d.Status, d.Reason, d.Notes, d.CreatedAt,
          sw.Name AS SourceWarehouse, dw.Name AS DestinationWarehouse, u.DisplayName AS CreatedBy,
          d.ReviewReason, reviewer.DisplayName AS ReviewedBy,
          (SELECT l.ProductId, p.Sku, p.Name, l.Quantity, l.UnitCost, p.Unit
           FROM dbo.DocumentLines l JOIN dbo.Products p ON p.Id = l.ProductId
           WHERE l.DocumentId = d.Id FOR JSON PATH) AS Lines
        FROM dbo.Documents d
        LEFT JOIN dbo.Warehouses sw ON sw.Id = d.SourceWarehouseId
        LEFT JOIN dbo.Warehouses dw ON dw.Id = d.DestinationWarehouseId
        JOIN dbo.Users u ON u.Id = d.CreatedBy
        LEFT JOIN dbo.Users reviewer ON reviewer.Id = d.ReviewedBy
        WHERE d.Id = @id
          AND (@warehouseId IS NULL OR d.SourceWarehouseId = @warehouseId OR d.DestinationWarehouseId = @warehouseId)
          AND (@isStaff = 0 OR d.Type IN ('Inbound', 'Outbound'))`);
        const row = result.recordset[0];
        if (!row) {
            res.status(404).json({ error: 'Không tìm thấy chứng từ.' });
            return;
        }
        const lines = JSON.parse(row.Lines || '[]');
        res.json({
            ...row,
            Lines: req.user.role === 'WarehouseStaff'
                ? lines.map(({ UnitCost: _unitCost, ...line }) => line)
                : lines,
        });
    }
    catch (error) {
        next(error);
    }
});
wmsRouter.get('/reports/stock', requireReportAccess, async (req, res, next) => {
    try {
        const pool = await getPool();
        const result = await pool.request()
            .input('warehouseId', sql.UniqueIdentifier, req.user?.warehouseId)
            .query(`
        SELECT w.Code AS WarehouseCode, w.Name AS Warehouse, p.Sku, p.Name AS Product,
          c.Name AS Category, p.Unit, i.Quantity, p.MinimumStock, p.UnitCost,
          i.Quantity * p.UnitCost AS StockValue,
          CASE WHEN i.Quantity = 0 THEN N'Hết hàng'
            WHEN i.Quantity < p.MinimumStock THEN N'Sắp hết' ELSE N'Còn hàng' END AS Status
        FROM dbo.Inventory i
        JOIN dbo.Warehouses w ON w.Id = i.WarehouseId
        JOIN dbo.Products p ON p.Id = i.ProductId
        LEFT JOIN dbo.Categories c ON c.Id = p.CategoryId
        WHERE @warehouseId IS NULL OR i.WarehouseId = @warehouseId
        ORDER BY w.Name, p.Name`);
        res.json({ data: result.recordset });
    }
    catch (error) {
        next(error);
    }
});
wmsRouter.get('/reports/movements', requireReportAccess, async (req, res, next) => {
    const days = z.coerce.number().int().min(1).max(365).default(30).safeParse(req.query.days);
    if (!days.success) {
        res.status(400).json({ error: 'Khoảng thời gian phải từ 1 đến 365 ngày.' });
        return;
    }
    try {
        const pool = await getPool();
        const result = await pool.request()
            .input('warehouseId', sql.UniqueIdentifier, req.user?.warehouseId)
            .input('days', sql.Int, days.data)
            .query(`
        SELECT d.DocumentNumber, d.Type, d.Status, d.Reason, d.CreatedAt, u.DisplayName AS PerformedBy,
          w.Name AS Warehouse, p.Sku, p.Name AS Product, sm.QuantityDelta, p.Unit
        FROM dbo.StockMovements sm
        JOIN dbo.Documents d ON d.Id = sm.DocumentId
        JOIN dbo.Warehouses w ON w.Id = sm.WarehouseId
        JOIN dbo.Products p ON p.Id = sm.ProductId
        JOIN dbo.Users u ON u.Id = sm.CreatedBy
        WHERE sm.CreatedAt >= DATEADD(day, -@days, SYSUTCDATETIME())
          AND (@warehouseId IS NULL OR sm.WarehouseId = @warehouseId)
        ORDER BY sm.CreatedAt DESC`);
        res.json({ data: result.recordset });
    }
    catch (error) {
        next(error);
    }
});
wmsRouter.get('/activity', authorize('Admin', 'WarehouseManager'), async (req, res, next) => {
    try {
        const pool = await getPool();
        const result = await pool.request()
            .input('warehouseId', sql.UniqueIdentifier, req.user?.warehouseId)
            .input('isAdmin', sql.Bit, req.user?.role === 'Admin')
            .query(`
      SELECT TOP (500) a.Id, a.Action, a.EntityType, a.EntityId, a.Details, a.CreatedAt, u.DisplayName, u.Email
      FROM dbo.ActivityLogs a JOIN dbo.Users u ON u.Id = a.UserId
      WHERE @isAdmin = 1 OR u.WarehouseId = @warehouseId
      ORDER BY a.CreatedAt DESC`);
        res.json({ data: result.recordset });
    }
    catch (error) {
        next(error);
    }
});
