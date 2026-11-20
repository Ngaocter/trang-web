USE WarehouseManagement;
GO

IF DATABASE_PRINCIPAL_ID(N'wms_app') IS NULL
    CREATE ROLE wms_app;
GO

GRANT SELECT ON dbo.Warehouses TO wms_app;
GRANT SELECT ON dbo.Categories TO wms_app;
GRANT SELECT ON dbo.Suppliers TO wms_app;
GRANT SELECT ON dbo.Customers TO wms_app;
GRANT SELECT ON dbo.Products TO wms_app;
GRANT SELECT ON dbo.Users TO wms_app;
GRANT SELECT, INSERT ON dbo.PasswordResetTokens TO wms_app;
GRANT UPDATE (UsedAt) ON dbo.PasswordResetTokens TO wms_app;
GRANT SELECT ON dbo.Inventory TO wms_app;
GRANT SELECT ON dbo.Documents TO wms_app;
GRANT SELECT ON dbo.DocumentLines TO wms_app;
GRANT SELECT ON dbo.StockMovements TO wms_app;
GRANT SELECT ON dbo.ActivityLogs TO wms_app;

GRANT INSERT, UPDATE ON dbo.Categories TO wms_app;
GRANT INSERT, UPDATE ON dbo.Warehouses TO wms_app;
GRANT INSERT, UPDATE ON dbo.Suppliers TO wms_app;
GRANT INSERT, UPDATE ON dbo.Customers TO wms_app;
GRANT INSERT, UPDATE ON dbo.Products TO wms_app;
GRANT INSERT ON dbo.Documents TO wms_app;
GRANT UPDATE (Status, ReviewedBy, ReviewedAt, ReviewReason) ON dbo.Documents TO wms_app;
GRANT INSERT ON dbo.DocumentLines TO wms_app;
GRANT INSERT ON dbo.ActivityLogs TO wms_app;
-- Required for login tracking, password changes, and account activation/deactivation.
GRANT UPDATE (LastLoginAt, PasswordHash, IsActive, TokenVersion) ON dbo.Users TO wms_app;
GRANT EXECUTE ON dbo.CreateDocumentNumber TO wms_app;

-- Required by the Admin-only account creation API and initial administrator bootstrap.
GRANT INSERT ON dbo.Users TO wms_app;
GO
