USE WarehouseManagement;
GO

SET XACT_ABORT ON;
BEGIN TRANSACTION;

MERGE dbo.Categories AS target
USING (VALUES
    (N'DEMO-SNACKS', N'Đồ ăn vặt'),
    (N'DEMO-BISCUITS', N'Bánh kẹo'),
    (N'DEMO-DAIRY', N'Sữa và chế phẩm'),
    (N'DEMO-BREAKFAST', N'Ngũ cốc và đồ ăn sáng'),
    (N'DEMO-PANTRY', N'Thực phẩm đóng hộp'),
    (N'DEMO-PRODUCE', N'Nông sản tươi')
) AS source(Code, Name)
ON target.Code = source.Code
WHEN NOT MATCHED THEN
    INSERT (Code, Name) VALUES (source.Code, source.Name);

MERGE dbo.Products AS target
USING (
    SELECT source.Sku, source.Name, source.ImageKey, categories.Id AS CategoryId,
        source.Unit, source.UnitCost, source.MinimumStock
    FROM (VALUES
        (N'DEMO-SNK-001', N'Bhujia Sev', N'imgi_3_product-img-1.jpg', N'DEMO-SNACKS', N'gói', 35000.00, 5.000),
        (N'DEMO-BIS-001', N'Bánh quy NutriChoice', N'imgi_4_product-img-2.jpg', N'DEMO-BISCUITS', N'gói', 45000.00, 5.000),
        (N'DEMO-SNK-002', N'Cadbury 5 Star Bites', N'imgi_5_product-img-3.jpg', N'DEMO-BISCUITS', N'gói', 30000.00, 5.000),
        (N'DEMO-SNK-003', N'Khoai tây Lay''s', N'imgi_6_product-img-4.jpg', N'DEMO-SNACKS', N'gói', 25000.00, 5.000),
        (N'DEMO-SNK-004', N'Bắp rang Act II', N'imgi_7_product-img-5.jpg', N'DEMO-SNACKS', N'gói', 40000.00, 5.000),
        (N'DEMO-DAI-001', N'Sữa chua việt quất Epigamia', N'imgi_18_product-img-6.jpg', N'DEMO-DAIRY', N'hũ', 35000.00, 10.000),
        (N'DEMO-DAI-002', N'Phô mai lát Britannia', N'imgi_19_product-img-7.jpg', N'DEMO-DAIRY', N'gói', 45000.00, 10.000),
        (N'DEMO-BRK-001', N'Ngũ cốc Kellogg''s Corn Flakes', N'imgi_20_product-img-8.jpg', N'DEMO-BREAKFAST', N'hộp', 75000.00, 5.000),
        (N'DEMO-BRK-002', N'Bột pancake chocolate Slurrp Farm', N'imgi_21_product-img-9.jpg', N'DEMO-BREAKFAST', N'gói', 85000.00, 5.000),
        (N'DEMO-DAI-003', N'Bơ Amul', N'imgi_22_product-img-10.jpg', N'DEMO-DAIRY', N'hộp', 55000.00, 10.000),
        (N'DEMO-BEV-001', N'Cà phê Starbucks French Roast', N'imgi_23_product-img-11.jpg', N'DEMO-BREAKFAST', N'gói', 280000.00, 3.000),
        (N'DEMO-PAN-001', N'Cà chua nghiền Cento', N'imgi_24_product-img-12.jpg', N'DEMO-PANTRY', N'hộp', 65000.00, 5.000),
        (N'DEMO-FRU-001', N'Dứa tươi', N'imgi_25_product-img-13.jpg', N'DEMO-PRODUCE', N'quả', 30000.00, 10.000)
    ) AS source(Sku, Name, ImageKey, CategoryCode, Unit, UnitCost, MinimumStock)
    JOIN dbo.Categories categories ON categories.Code = source.CategoryCode
) AS source
ON target.Sku = source.Sku
WHEN MATCHED THEN UPDATE SET
    Name = source.Name,
    ImageKey = source.ImageKey,
    CategoryId = source.CategoryId,
    Unit = source.Unit,
    UnitCost = source.UnitCost,
    MinimumStock = source.MinimumStock
WHEN NOT MATCHED THEN INSERT
    (Sku, Name, ImageKey, CategoryId, Unit, UnitCost, MinimumStock)
    VALUES (source.Sku, source.Name, source.ImageKey, source.CategoryId, source.Unit, source.UnitCost, source.MinimumStock);

COMMIT TRANSACTION;
GO
