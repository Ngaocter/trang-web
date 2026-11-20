USE WarehouseManagement;
GO

IF COL_LENGTH(N'dbo.Users', N'TokenVersion') IS NULL
BEGIN
    ALTER TABLE dbo.Users
        ADD TokenVersion int NOT NULL
            CONSTRAINT DF_Users_TokenVersion DEFAULT 0;
END;
GO

IF NOT EXISTS (
    SELECT 1
    FROM sys.check_constraints
    WHERE parent_object_id = OBJECT_ID(N'dbo.Users')
      AND name = N'CK_Users_TokenVersion'
)
BEGIN
    ALTER TABLE dbo.Users
        ADD CONSTRAINT CK_Users_TokenVersion CHECK (TokenVersion >= 0);
END;
GO

IF OBJECT_ID(N'dbo.PasswordResetTokens', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.PasswordResetTokens (
        Id uniqueidentifier NOT NULL CONSTRAINT PK_PasswordResetTokens PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
        UserId uniqueidentifier NOT NULL CONSTRAINT FK_PasswordResetTokens_User REFERENCES dbo.Users(Id),
        TokenHash binary(32) NOT NULL CONSTRAINT UQ_PasswordResetTokens_TokenHash UNIQUE,
        CreatedAt datetime2(3) NOT NULL CONSTRAINT DF_PasswordResetTokens_CreatedAt DEFAULT SYSUTCDATETIME(),
        ExpiresAt datetime2(3) NOT NULL,
        UsedAt datetime2(3) NULL,
        CONSTRAINT CK_PasswordResetTokens_Expiry CHECK (ExpiresAt > CreatedAt)
    );
END;
GO

IF NOT EXISTS (
    SELECT 1
    FROM sys.indexes
    WHERE object_id = OBJECT_ID(N'dbo.PasswordResetTokens')
      AND name = N'IX_PasswordResetTokens_User_Used_Expires'
)
BEGIN
    CREATE INDEX IX_PasswordResetTokens_User_Used_Expires
        ON dbo.PasswordResetTokens(UserId, UsedAt, ExpiresAt);
END;
GO
