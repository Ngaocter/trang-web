USE WarehouseManagement;
GO

IF COL_LENGTH(N'dbo.Products', N'ImageKey') IS NULL
BEGIN
    ALTER TABLE dbo.Products
        ADD ImageKey nvarchar(50) NULL;
END;
GO
