CREATE DATABASE WarehouseManagement;
GO
USE WarehouseManagement;
GO
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

CREATE TABLE dbo.Warehouses (
    Id uniqueidentifier NOT NULL CONSTRAINT PK_Warehouses PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    Code nvarchar(30) NOT NULL CONSTRAINT UQ_Warehouses_Code UNIQUE,
    Name nvarchar(150) NOT NULL,
    Address nvarchar(300) NULL,
    IsActive bit NOT NULL CONSTRAINT DF_Warehouses_IsActive DEFAULT 1,
    CreatedAt datetime2(3) NOT NULL CONSTRAINT DF_Warehouses_CreatedAt DEFAULT SYSUTCDATETIME()
);

CREATE TABLE dbo.Categories (
    Id uniqueidentifier NOT NULL CONSTRAINT PK_Categories PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    Code nvarchar(30) NOT NULL CONSTRAINT UQ_Categories_Code UNIQUE,
    Name nvarchar(120) NOT NULL,
    ParentId uniqueidentifier NULL CONSTRAINT FK_Categories_Parent REFERENCES dbo.Categories(Id),
    IsActive bit NOT NULL CONSTRAINT DF_Categories_IsActive DEFAULT 1
);

CREATE TABLE dbo.Suppliers (
    Id uniqueidentifier NOT NULL CONSTRAINT PK_Suppliers PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    Code nvarchar(30) NOT NULL CONSTRAINT UQ_Suppliers_Code UNIQUE,
    Name nvarchar(200) NOT NULL,
    TaxCode nvarchar(30) NULL,
    ContactName nvarchar(120) NULL,
    Phone nvarchar(30) NULL,
    Email nvarchar(254) NULL,
    Address nvarchar(300) NULL,
    IsActive bit NOT NULL CONSTRAINT DF_Suppliers_IsActive DEFAULT 1
);

CREATE TABLE dbo.Customers (
    Id uniqueidentifier NOT NULL CONSTRAINT PK_Customers PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    Code nvarchar(30) NOT NULL CONSTRAINT UQ_Customers_Code UNIQUE,
    Name nvarchar(200) NOT NULL,
    TaxCode nvarchar(30) NULL,
    ContactName nvarchar(120) NULL,
    Phone nvarchar(30) NULL,
    Email nvarchar(254) NULL,
    Address nvarchar(300) NULL,
    IsActive bit NOT NULL CONSTRAINT DF_Customers_IsActive DEFAULT 1
);

CREATE TABLE dbo.Products (
    Id uniqueidentifier NOT NULL CONSTRAINT PK_Products PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    Sku nvarchar(50) NOT NULL CONSTRAINT UQ_Products_Sku UNIQUE,
    Name nvarchar(200) NOT NULL,
    ImageKey nvarchar(50) NULL,
    CategoryId uniqueidentifier NULL CONSTRAINT FK_Products_Categories REFERENCES dbo.Categories(Id),
    Unit nvarchar(30) NOT NULL,
    UnitCost decimal(18,2) NOT NULL CONSTRAINT DF_Products_UnitCost DEFAULT 0,
    MinimumStock decimal(18,3) NOT NULL CONSTRAINT DF_Products_MinimumStock DEFAULT 0,
    IsActive bit NOT NULL CONSTRAINT DF_Products_IsActive DEFAULT 1,
    CreatedAt datetime2(3) NOT NULL CONSTRAINT DF_Products_CreatedAt DEFAULT SYSUTCDATETIME(),
    CONSTRAINT CK_Products_UnitCost CHECK (UnitCost >= 0),
    CONSTRAINT CK_Products_MinimumStock CHECK (MinimumStock >= 0)
);

CREATE TABLE dbo.Users (
    Id uniqueidentifier NOT NULL CONSTRAINT PK_Users PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    Email nvarchar(254) NOT NULL CONSTRAINT UQ_Users_Email UNIQUE,
    DisplayName nvarchar(150) NOT NULL,
    PasswordHash nvarchar(100) NOT NULL,
    Role varchar(30) NOT NULL,
    WarehouseId uniqueidentifier NULL CONSTRAINT FK_Users_Warehouse REFERENCES dbo.Warehouses(Id),
    IsActive bit NOT NULL CONSTRAINT DF_Users_IsActive DEFAULT 1,
    LastLoginAt datetime2(3) NULL,
    TokenVersion int NOT NULL CONSTRAINT DF_Users_TokenVersion DEFAULT 0,
    CreatedAt datetime2(3) NOT NULL CONSTRAINT DF_Users_CreatedAt DEFAULT SYSUTCDATETIME(),
    CONSTRAINT CK_Users_Role CHECK (Role IN ('Admin', 'WarehouseManager', 'WarehouseStaff', 'Accountant', 'Viewer')),
    CONSTRAINT CK_Users_TokenVersion CHECK (TokenVersion >= 0),
    CONSTRAINT CK_Users_WarehouseAssignment CHECK (
        (Role IN ('WarehouseManager', 'WarehouseStaff') AND WarehouseId IS NOT NULL) OR
        (Role IN ('Admin', 'Accountant', 'Viewer') AND WarehouseId IS NULL)
    )
);

CREATE TABLE dbo.PasswordResetTokens (
    Id uniqueidentifier NOT NULL CONSTRAINT PK_PasswordResetTokens PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    UserId uniqueidentifier NOT NULL CONSTRAINT FK_PasswordResetTokens_User REFERENCES dbo.Users(Id),
    TokenHash binary(32) NOT NULL CONSTRAINT UQ_PasswordResetTokens_TokenHash UNIQUE,
    CreatedAt datetime2(3) NOT NULL CONSTRAINT DF_PasswordResetTokens_CreatedAt DEFAULT SYSUTCDATETIME(),
    ExpiresAt datetime2(3) NOT NULL,
    UsedAt datetime2(3) NULL,
    CONSTRAINT CK_PasswordResetTokens_Expiry CHECK (ExpiresAt > CreatedAt)
);

CREATE INDEX IX_PasswordResetTokens_User_Used_Expires
    ON dbo.PasswordResetTokens(UserId, UsedAt, ExpiresAt);

CREATE TABLE dbo.Inventory (
    WarehouseId uniqueidentifier NOT NULL CONSTRAINT FK_Inventory_Warehouse REFERENCES dbo.Warehouses(Id),
    ProductId uniqueidentifier NOT NULL CONSTRAINT FK_Inventory_Product REFERENCES dbo.Products(Id),
    Quantity decimal(18,3) NOT NULL CONSTRAINT DF_Inventory_Quantity DEFAULT 0,
    UpdatedAt datetime2(3) NOT NULL CONSTRAINT DF_Inventory_UpdatedAt DEFAULT SYSUTCDATETIME(),
    RowVersion rowversion NOT NULL,
    CONSTRAINT PK_Inventory PRIMARY KEY (WarehouseId, ProductId),
    CONSTRAINT CK_Inventory_Quantity CHECK (Quantity >= 0)
);

CREATE TABLE dbo.Documents (
    Id uniqueidentifier NOT NULL CONSTRAINT PK_Documents PRIMARY KEY,
    DocumentNumber nvarchar(30) NOT NULL CONSTRAINT UQ_Documents_DocumentNumber UNIQUE,
    Type varchar(20) NOT NULL,
    Status varchar(20) NOT NULL,
    SourceWarehouseId uniqueidentifier NULL CONSTRAINT FK_Documents_SourceWarehouse REFERENCES dbo.Warehouses(Id),
    DestinationWarehouseId uniqueidentifier NULL CONSTRAINT FK_Documents_DestinationWarehouse REFERENCES dbo.Warehouses(Id),
    SupplierId uniqueidentifier NULL CONSTRAINT FK_Documents_Supplier REFERENCES dbo.Suppliers(Id),
    CustomerId uniqueidentifier NULL CONSTRAINT FK_Documents_Customer REFERENCES dbo.Customers(Id),
    Reason nvarchar(500) NOT NULL,
    Notes nvarchar(1000) NULL,
    CreatedBy uniqueidentifier NOT NULL CONSTRAINT FK_Documents_CreatedBy REFERENCES dbo.Users(Id),
    CreatedAt datetime2(3) NOT NULL CONSTRAINT DF_Documents_CreatedAt DEFAULT SYSUTCDATETIME(),
    ReviewedBy uniqueidentifier NULL CONSTRAINT FK_Documents_ReviewedBy REFERENCES dbo.Users(Id),
    ReviewedAt datetime2(3) NULL,
    ReviewReason nvarchar(500) NULL,
    CONSTRAINT CK_Documents_Type CHECK (Type IN ('Inbound', 'Outbound', 'Transfer', 'Stocktake')),
    CONSTRAINT CK_Documents_Status CHECK (Status IN ('Draft', 'PendingApproval', 'Approved', 'Rejected', 'Cancelled')),
    CONSTRAINT CK_Documents_Warehouses CHECK (
        (Type = 'Inbound' AND DestinationWarehouseId IS NOT NULL AND SourceWarehouseId IS NULL) OR
        (Type = 'Outbound' AND SourceWarehouseId IS NOT NULL AND DestinationWarehouseId IS NULL) OR
        (Type = 'Transfer' AND SourceWarehouseId IS NOT NULL AND DestinationWarehouseId IS NOT NULL AND SourceWarehouseId <> DestinationWarehouseId) OR
        (Type = 'Stocktake' AND SourceWarehouseId IS NOT NULL AND DestinationWarehouseId IS NULL)
    ),
    CONSTRAINT CK_Documents_Review CHECK (
        (Status IN ('Approved', 'Rejected') AND ReviewedBy IS NOT NULL AND ReviewedAt IS NOT NULL AND ReviewReason IS NOT NULL) OR
        (Status NOT IN ('Approved', 'Rejected') AND ReviewedBy IS NULL AND ReviewedAt IS NULL AND ReviewReason IS NULL)
    )
);

CREATE TABLE dbo.DocumentLines (
    Id bigint IDENTITY(1,1) NOT NULL CONSTRAINT PK_DocumentLines PRIMARY KEY,
    DocumentId uniqueidentifier NOT NULL CONSTRAINT FK_DocumentLines_Document REFERENCES dbo.Documents(Id),
    ProductId uniqueidentifier NOT NULL CONSTRAINT FK_DocumentLines_Product REFERENCES dbo.Products(Id),
    Quantity decimal(18,3) NOT NULL,
    UnitCost decimal(18,2) NULL,
    CONSTRAINT CK_DocumentLines_Quantity CHECK (Quantity >= 0),
    CONSTRAINT CK_DocumentLines_UnitCost CHECK (UnitCost IS NULL OR UnitCost >= 0),
    CONSTRAINT UQ_DocumentLines_Document_Product UNIQUE (DocumentId, ProductId)
);

CREATE TABLE dbo.StockMovements (
    Id bigint IDENTITY(1,1) NOT NULL CONSTRAINT PK_StockMovements PRIMARY KEY,
    DocumentId uniqueidentifier NOT NULL CONSTRAINT FK_StockMovements_Document REFERENCES dbo.Documents(Id),
    WarehouseId uniqueidentifier NOT NULL CONSTRAINT FK_StockMovements_Warehouse REFERENCES dbo.Warehouses(Id),
    ProductId uniqueidentifier NOT NULL CONSTRAINT FK_StockMovements_Product REFERENCES dbo.Products(Id),
    QuantityDelta decimal(18,3) NOT NULL,
    QuantityAfter decimal(18,3) NOT NULL,
    CreatedBy uniqueidentifier NOT NULL CONSTRAINT FK_StockMovements_User REFERENCES dbo.Users(Id),
    CreatedAt datetime2(3) NOT NULL CONSTRAINT DF_StockMovements_CreatedAt DEFAULT SYSUTCDATETIME(),
    CONSTRAINT CK_StockMovements_Delta CHECK (QuantityDelta <> 0),
    CONSTRAINT CK_StockMovements_After CHECK (QuantityAfter >= 0)
);

CREATE TABLE dbo.ActivityLogs (
    Id bigint IDENTITY(1,1) NOT NULL CONSTRAINT PK_ActivityLogs PRIMARY KEY,
    UserId uniqueidentifier NOT NULL CONSTRAINT FK_ActivityLogs_User REFERENCES dbo.Users(Id),
    Action varchar(60) NOT NULL,
    EntityType varchar(40) NOT NULL,
    EntityId uniqueidentifier NULL,
    Details nvarchar(1000) NULL,
    CreatedAt datetime2(3) NOT NULL CONSTRAINT DF_ActivityLogs_CreatedAt DEFAULT SYSUTCDATETIME()
);

CREATE TABLE dbo.DocumentCounters (
    DocumentType varchar(20) NOT NULL,
    CounterDate date NOT NULL,
    LastValue int NOT NULL,
    CONSTRAINT PK_DocumentCounters PRIMARY KEY (DocumentType, CounterDate),
    CONSTRAINT CK_DocumentCounters_LastValue CHECK (LastValue > 0)
);
GO

CREATE INDEX IX_Inventory_Product ON dbo.Inventory(ProductId, WarehouseId) INCLUDE (Quantity);
CREATE INDEX IX_Products_Name ON dbo.Products(Name) INCLUDE (Sku, CategoryId, Unit, UnitCost, MinimumStock) WHERE IsActive = 1;
CREATE INDEX IX_Documents_Status_CreatedAt ON dbo.Documents(Status, CreatedAt DESC) INCLUDE (Type, SourceWarehouseId, DestinationWarehouseId);
CREATE INDEX IX_Documents_Warehouse_CreatedAt ON dbo.Documents(SourceWarehouseId, CreatedAt DESC);
CREATE INDEX IX_StockMovements_Product_CreatedAt ON dbo.StockMovements(ProductId, CreatedAt DESC) INCLUDE (WarehouseId, QuantityDelta, QuantityAfter);
CREATE INDEX IX_ActivityLogs_CreatedAt ON dbo.ActivityLogs(CreatedAt DESC) INCLUDE (UserId, Action, EntityType, EntityId);
GO

CREATE OR ALTER TRIGGER dbo.TR_Documents_ProtectFinal
ON dbo.Documents
AFTER UPDATE
AS
BEGIN
    SET NOCOUNT ON;
    IF EXISTS (
        SELECT 1
        FROM deleted d
        JOIN inserted i ON i.Id = d.Id
        WHERE d.Status IN ('Approved', 'Rejected', 'Cancelled')
           OR NOT (
               (d.Status = 'Draft' AND i.Status IN ('Draft', 'PendingApproval', 'Cancelled')) OR
               (d.Status = 'PendingApproval' AND i.Status IN ('PendingApproval', 'Approved', 'Rejected', 'Cancelled'))
           )
    )
    BEGIN
        ;THROW 51002, 'Finalized documents cannot be edited.', 1;
    END;
END;
GO

CREATE OR ALTER TRIGGER dbo.TR_DocumentLines_ValidateAndProtect
ON dbo.DocumentLines
AFTER INSERT, UPDATE, DELETE
AS
BEGIN
    SET NOCOUNT ON;
    IF EXISTS (
        SELECT 1
        FROM inserted i
        JOIN dbo.Documents d ON d.Id = i.DocumentId
        WHERE d.Status IN ('Approved', 'Rejected', 'Cancelled')
    ) OR EXISTS (
        SELECT 1
        FROM deleted dline
        JOIN dbo.Documents d ON d.Id = dline.DocumentId
        WHERE d.Status IN ('Approved', 'Rejected', 'Cancelled')
    )
    BEGIN
        ;THROW 51003, 'Lines on finalized documents cannot be edited.', 1;
    END;

    IF EXISTS (
        SELECT 1
        FROM inserted i
        JOIN dbo.Documents d ON d.Id = i.DocumentId
        WHERE d.Type <> 'Stocktake' AND i.Quantity <= 0
    )
    BEGIN
        ;THROW 51004, 'Non-stocktake document quantities must be positive.', 1;
    END;
END;
GO

CREATE OR ALTER PROCEDURE dbo.CreateDocumentNumber
    @Type varchar(20),
    @DocumentNumber nvarchar(30) OUTPUT
WITH EXECUTE AS OWNER
AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @today date = CONVERT(date, SYSUTCDATETIME());
    DECLARE @next int;
    DECLARE @updated TABLE (LastValue int);

    UPDATE dbo.DocumentCounters WITH (UPDLOCK, SERIALIZABLE)
        SET LastValue = LastValue + 1
        OUTPUT inserted.LastValue INTO @updated
        WHERE DocumentType = @Type AND CounterDate = @today;

    IF EXISTS (SELECT 1 FROM @updated)
        SELECT TOP (1) @next = LastValue FROM @updated;
    ELSE
    BEGIN
        INSERT INTO dbo.DocumentCounters (DocumentType, CounterDate, LastValue) VALUES (@Type, @today, 1);
        SET @next = 1;
    END;

    DECLARE @prefix varchar(2) = CASE @Type
        WHEN 'Inbound' THEN 'PN'
        WHEN 'Outbound' THEN 'PX'
        WHEN 'Transfer' THEN 'CK'
        ELSE 'KK'
    END;
    DECLARE @suffix varchar(11) = CASE
        WHEN @next < 10000 THEN RIGHT(CONCAT('0000', @next), 4)
        ELSE CONVERT(varchar(11), @next)
    END;
    SET @DocumentNumber = CONCAT(@prefix, '-', CONVERT(char(8), @today, 112), '-', @suffix);
END;
GO

CREATE OR ALTER TRIGGER dbo.TR_Documents_ApplyInventory
ON dbo.Documents
WITH EXECUTE AS OWNER
AFTER UPDATE
AS
BEGIN
    SET NOCOUNT ON;
    IF NOT UPDATE(Status) RETURN;

    DECLARE @changed TABLE (
        DocumentId uniqueidentifier PRIMARY KEY,
        Type varchar(20),
        SourceWarehouseId uniqueidentifier NULL,
        DestinationWarehouseId uniqueidentifier NULL,
        ReviewedBy uniqueidentifier
    );
    INSERT INTO @changed (DocumentId, Type, SourceWarehouseId, DestinationWarehouseId, ReviewedBy)
    SELECT i.Id, i.Type, i.SourceWarehouseId, i.DestinationWarehouseId, i.ReviewedBy
    FROM inserted i
    JOIN deleted d ON d.Id = i.Id
    WHERE i.Status = 'Approved' AND d.Status <> 'Approved';

    IF NOT EXISTS (SELECT 1 FROM @changed) RETURN;

    DECLARE @movements TABLE (
        DocumentId uniqueidentifier,
        WarehouseId uniqueidentifier,
        ProductId uniqueidentifier,
        QuantityDelta decimal(18,3),
        ReviewedBy uniqueidentifier
    );

    INSERT INTO @movements
    SELECT c.DocumentId, c.DestinationWarehouseId, l.ProductId, l.Quantity, c.ReviewedBy
    FROM @changed c JOIN dbo.DocumentLines l ON l.DocumentId = c.DocumentId
    WHERE c.Type = 'Inbound';

    INSERT INTO @movements
    SELECT c.DocumentId, c.SourceWarehouseId, l.ProductId, -l.Quantity, c.ReviewedBy
    FROM @changed c JOIN dbo.DocumentLines l ON l.DocumentId = c.DocumentId
    WHERE c.Type IN ('Outbound', 'Transfer');

    INSERT INTO @movements
    SELECT c.DocumentId, c.DestinationWarehouseId, l.ProductId, l.Quantity, c.ReviewedBy
    FROM @changed c JOIN dbo.DocumentLines l ON l.DocumentId = c.DocumentId
    WHERE c.Type = 'Transfer';

    INSERT INTO @movements
    SELECT c.DocumentId, c.SourceWarehouseId, l.ProductId, l.Quantity - COALESCE(i.Quantity, 0), c.ReviewedBy
    FROM @changed c
    JOIN dbo.DocumentLines l ON l.DocumentId = c.DocumentId
    LEFT JOIN dbo.Inventory i WITH (UPDLOCK, HOLDLOCK)
        ON i.WarehouseId = c.SourceWarehouseId AND i.ProductId = l.ProductId
    WHERE c.Type = 'Stocktake' AND l.Quantity <> COALESCE(i.Quantity, 0);

    DECLARE @totals TABLE (
        WarehouseId uniqueidentifier,
        ProductId uniqueidentifier,
        QuantityDelta decimal(18,3),
        PRIMARY KEY (WarehouseId, ProductId)
    );
    INSERT INTO @totals (WarehouseId, ProductId, QuantityDelta)
    SELECT WarehouseId, ProductId, SUM(QuantityDelta)
    FROM @movements
    GROUP BY WarehouseId, ProductId;

    IF EXISTS (
        SELECT 1 FROM @totals t
        LEFT JOIN dbo.Inventory i WITH (UPDLOCK, HOLDLOCK)
            ON i.WarehouseId = t.WarehouseId AND i.ProductId = t.ProductId
        WHERE COALESCE(i.Quantity, 0) + t.QuantityDelta < 0
    )
        THROW 51001, 'Insufficient inventory for this document.', 1;

    UPDATE i
        SET Quantity = i.Quantity + t.QuantityDelta, UpdatedAt = SYSUTCDATETIME()
    FROM dbo.Inventory i
    JOIN @totals t ON t.WarehouseId = i.WarehouseId AND t.ProductId = i.ProductId;

    INSERT INTO dbo.Inventory (WarehouseId, ProductId, Quantity)
    SELECT t.WarehouseId, t.ProductId, t.QuantityDelta
    FROM @totals t
    WHERE t.QuantityDelta > 0
      AND NOT EXISTS (
          SELECT 1 FROM dbo.Inventory i WITH (UPDLOCK, HOLDLOCK)
          WHERE i.WarehouseId = t.WarehouseId AND i.ProductId = t.ProductId
      );

    INSERT INTO dbo.StockMovements (DocumentId, WarehouseId, ProductId, QuantityDelta, QuantityAfter, CreatedBy)
    SELECT m.DocumentId, m.WarehouseId, m.ProductId, m.QuantityDelta, i.Quantity, m.ReviewedBy
    FROM @movements m
    JOIN dbo.Inventory i ON i.WarehouseId = m.WarehouseId AND i.ProductId = m.ProductId
    WHERE m.QuantityDelta <> 0;
END;
GO

INSERT INTO dbo.Warehouses (Code, Name, Address) VALUES
    ('WH-HCM', N'Kho trung tâm', N'TP. Hồ Chí Minh'),
    ('WH-HN', N'Kho Hà Nội', N'Long Biên, Hà Nội'),
    ('WH-DN', N'Kho Đà Nẵng', N'Hải Châu, Đà Nẵng');
GO

CREATE OR ALTER TRIGGER dbo.TR_StockMovements_Immutable
ON dbo.StockMovements
AFTER UPDATE, DELETE
AS
BEGIN
    SET NOCOUNT ON;
    ;THROW 51005, 'Stock movement records are immutable.', 1;
END;
GO

CREATE OR ALTER TRIGGER dbo.TR_ActivityLogs_Immutable
ON dbo.ActivityLogs
AFTER UPDATE, DELETE
AS
BEGIN
    SET NOCOUNT ON;
    ;THROW 51006, 'Activity log records are immutable.', 1;
END;
GO
