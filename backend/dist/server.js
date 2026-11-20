import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import bcrypt from 'bcryptjs';
import { rateLimit } from 'express-rate-limit';
import nodemailer from 'nodemailer';
import { z } from 'zod';
import { authenticate, authorize, roles, signToken } from './auth.js';
import { getPool, sql } from './db.js';
import { documentSchema } from './documents.js';
import { sqlUniqueIdentifierSchema } from './ids.js';
import { createPasswordResetToken, hashPasswordResetToken, passwordResetConfirmationSchema, passwordResetRequestSchema, } from './password-reset.js';
import { changePasswordSchema, createUserSchema } from './users.js';
import { productImageDirectory } from './product-images.js';
import { canManageAccount, canCreateDocument, canSeeFinancialData } from './permissions.js';
import { wmsRouter } from './wms.js';
const app = express();
const port = Number(process.env.PORT ?? 4000);
const passwordResetRequestLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Quá nhiều yêu cầu. Vui lòng thử lại sau 15 phút.' },
});
const passwordResetConfirmLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Quá nhiều lần thử. Vui lòng thử lại sau 15 phút.' },
});
function getPasswordResetMailConfig() {
    const host = process.env.SMTP_HOST?.trim();
    const from = process.env.MAIL_FROM?.trim();
    const baseUrl = process.env.APP_BASE_URL?.trim();
    const port = Number(process.env.SMTP_PORT ?? 587);
    const secure = process.env.SMTP_SECURE === 'true';
    const username = process.env.SMTP_USER;
    const password = process.env.SMTP_PASSWORD;
    if (!host || !from || !baseUrl || !Number.isInteger(port) || port < 1 || port > 65535 ||
        Boolean(username) !== Boolean(password)) {
        throw new Error('Password reset email is not configured correctly');
    }
    const appUrl = new URL(baseUrl);
    if (!['http:', 'https:'].includes(appUrl.protocol) ||
        (process.env.NODE_ENV === 'production' && appUrl.protocol !== 'https:')) {
        throw new Error('APP_BASE_URL must use HTTPS in production');
    }
    const transporter = nodemailer.createTransport({
        host,
        port,
        secure,
        ...(!secure ? { requireTLS: true } : {}),
        ...(username && password ? { auth: { user: username, pass: password } } : {}),
    });
    return { transporter, from, appUrl };
}
app.disable('x-powered-by');
app.use(helmet({ referrerPolicy: { policy: 'no-referrer' } }));
app.use(cors({
    origin: process.env.CORS_ORIGIN?.split(',').map((origin) => origin.trim()) ?? 'http://localhost:5173',
    methods: ['GET', 'POST', 'PATCH', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization'],
}));
app.use(express.json({ limit: '100kb' }));
app.use('/uploads/products', express.static(productImageDirectory, {
    dotfiles: 'deny',
    fallthrough: true,
    index: false,
    maxAge: '1d',
}));
app.use('/api/wms', wmsRouter);
app.get('/api/health', async (_req, res, next) => {
    try {
        const pool = await getPool();
        await pool.request().query('SELECT 1 AS ok');
        res.json({ status: 'ok', database: 'connected' });
    }
    catch (error) {
        console.error('Health check could not reach SQL Server', error);
        res.status(503).json({ status: 'unavailable', database: 'unavailable' });
    }
});
app.get('/api/auth/me', authenticate, async (req, res, next) => {
    try {
        const pool = await getPool();
        const result = await pool.request()
            .input('id', sql.UniqueIdentifier, req.user.id)
            .query(`
        SELECT Id, Email, DisplayName
        FROM dbo.Users
        WHERE Id = @id AND IsActive = 1`);
        const user = result.recordset[0];
        if (!user) {
            res.status(401).json({ error: 'Session is no longer valid' });
            return;
        }
        res.json({
            user: {
                id: user.Id,
                email: user.Email,
                displayName: user.DisplayName,
                role: req.user.role,
                warehouseId: req.user.warehouseId,
            },
        });
    }
    catch (error) {
        next(error);
    }
});
app.post('/api/auth/login', async (req, res, next) => {
    const parsed = z.object({
        email: z.string().email().max(254),
        password: z.string().min(1).max(128),
    }).safeParse(req.body);
    if (!parsed.success) {
        res.status(400).json({ error: 'Invalid email or password format' });
        return;
    }
    try {
        const pool = await getPool();
        const result = await pool.request()
            .input('email', sql.NVarChar(254), parsed.data.email.toLowerCase())
            .query('SELECT TOP (1) Id, PasswordHash, Role, WarehouseId, IsActive, TokenVersion FROM dbo.Users WHERE Email = @email');
        const user = result.recordset[0];
        if (!user || !user.IsActive || !roles.includes(user.Role) || !(await bcrypt.compare(parsed.data.password, user.PasswordHash))) {
            res.status(401).json({ error: 'Email or password is incorrect' });
            return;
        }
        await pool.request().input('id', sql.UniqueIdentifier, user.Id)
            .query(`
        UPDATE dbo.Users SET LastLoginAt = SYSUTCDATETIME() WHERE Id = @id;
        INSERT INTO dbo.ActivityLogs (UserId, Action, EntityType, EntityId)
        VALUES (@id, 'Login', 'User', @id);`);
        const token = signToken({
            sub: user.Id,
            role: user.Role,
            warehouseId: user.WarehouseId,
            tokenVersion: Number(user.TokenVersion),
        });
        res.json({ token, user: { id: user.Id, role: user.Role, warehouseId: user.WarehouseId } });
    }
    catch (error) {
        next(error);
    }
});
app.patch('/api/auth/password', authenticate, async (req, res, next) => {
    const parsed = changePasswordSchema.safeParse(req.body);
    if (!parsed.success) {
        res.status(400).json({ error: 'Mật khẩu mới không đáp ứng yêu cầu hoặc trùng mật khẩu hiện tại.' });
        return;
    }
    try {
        const pool = await getPool();
        const userResult = await pool.request()
            .input('id', sql.UniqueIdentifier, req.user.id)
            .query('SELECT PasswordHash FROM dbo.Users WHERE Id = @id AND IsActive = 1');
        const user = userResult.recordset[0];
        if (!user || !(await bcrypt.compare(parsed.data.currentPassword, user.PasswordHash))) {
            res.status(400).json({ error: 'Mật khẩu hiện tại không chính xác.' });
            return;
        }
        const passwordHash = await bcrypt.hash(parsed.data.newPassword, 12);
        const changeResult = await pool.request()
            .input('id', sql.UniqueIdentifier, req.user.id)
            .input('passwordHash', sql.NVarChar(100), passwordHash)
            .input('userId', sql.UniqueIdentifier, req.user.id)
            .query(`
        SET XACT_ABORT ON;
        BEGIN TRANSACTION;
        UPDATE dbo.Users
        SET PasswordHash = @passwordHash, TokenVersion = TokenVersion + 1
        OUTPUT inserted.TokenVersion
        WHERE Id = @id AND IsActive = 1;
        IF @@ROWCOUNT = 0 THROW 51011, 'Active account not found.', 1;
        INSERT INTO dbo.ActivityLogs (UserId, Action, EntityType, EntityId)
        VALUES (@userId, 'PasswordChanged', 'User', @id);
        COMMIT TRANSACTION;`);
        const token = signToken({
            sub: req.user.id,
            role: req.user.role,
            warehouseId: req.user.warehouseId,
            tokenVersion: Number(changeResult.recordset[0]?.TokenVersion),
        });
        res.json({ changed: true, token });
    }
    catch (error) {
        next(error);
    }
});
app.post('/api/auth/password-reset', passwordResetRequestLimiter, async (req, res, next) => {
    const parsed = passwordResetRequestSchema.safeParse(req.body);
    if (!parsed.success) {
        res.status(400).json({ error: 'Vui lòng nhập địa chỉ email hợp lệ.' });
        return;
    }
    let mail;
    try {
        mail = getPasswordResetMailConfig();
    }
    catch (error) {
        console.error('Password reset email configuration is invalid', error);
        res.status(503).json({ error: 'Chức năng khôi phục mật khẩu chưa được cấu hình.' });
        return;
    }
    try {
        const pool = await getPool();
        const transaction = new sql.Transaction(pool);
        await transaction.begin();
        let transactionFinished = false;
        try {
            const userResult = await new sql.Request(transaction)
                .input('email', sql.NVarChar(254), parsed.data.email)
                .query('SELECT Id, Email FROM dbo.Users WHERE Email = @email AND IsActive = 1');
            const user = userResult.recordset[0];
            if (!user) {
                await transaction.rollback();
                transactionFinished = true;
                res.status(202).json({ message: 'Nếu tài khoản đang hoạt động tồn tại, hướng dẫn sẽ được gửi qua email.' });
                return;
            }
            const reset = createPasswordResetToken();
            const tokenId = randomUUID();
            await new sql.Request(transaction)
                .input('userId', sql.UniqueIdentifier, user.Id)
                .input('tokenId', sql.UniqueIdentifier, tokenId)
                .input('tokenHash', sql.VarBinary(32), reset.tokenHash)
                .query(`
          UPDATE dbo.PasswordResetTokens SET UsedAt = SYSUTCDATETIME()
          WHERE UserId = @userId AND UsedAt IS NULL;
          INSERT INTO dbo.PasswordResetTokens (Id, UserId, TokenHash, ExpiresAt)
          VALUES (@tokenId, @userId, @tokenHash, DATEADD(minute, 30, SYSUTCDATETIME()));`);
            await transaction.commit();
            transactionFinished = true;
            const resetUrl = new URL('/', mail.appUrl);
            resetUrl.searchParams.set('resetToken', reset.token);
            try {
                await mail.transporter.sendMail({
                    from: mail.from,
                    to: user.Email,
                    subject: 'Khôi phục mật khẩu KhoVận',
                    text: `Mở liên kết sau để đặt lại mật khẩu (liên kết hết hạn sau 30 phút):\n\n${resetUrl.toString()}\n\nNếu bạn không yêu cầu, hãy bỏ qua email này.`,
                });
            }
            catch (mailError) {
                console.error('Password reset email delivery failed', {
                    code: typeof mailError === 'object' && mailError !== null && 'code' in mailError
                        ? String(mailError.code)
                        : 'unknown',
                });
            }
            res.status(202).json({ message: 'Nếu tài khoản đang hoạt động tồn tại, hướng dẫn sẽ được gửi qua email.' });
        }
        catch (error) {
            if (!transactionFinished) {
                try {
                    await transaction.rollback();
                }
                catch (rollbackError) {
                    console.error('Failed to roll back password reset request', rollbackError);
                }
            }
            throw error;
        }
    }
    catch (error) {
        next(error);
    }
});
app.post('/api/auth/password-reset/confirm', passwordResetConfirmLimiter, async (req, res, next) => {
    const parsed = passwordResetConfirmationSchema.safeParse(req.body);
    if (!parsed.success) {
        res.status(400).json({ error: 'Mã khôi phục hoặc mật khẩu mới không hợp lệ.' });
        return;
    }
    try {
        const passwordHash = await bcrypt.hash(parsed.data.newPassword, 12);
        const pool = await getPool();
        const transaction = new sql.Transaction(pool);
        await transaction.begin();
        let transactionFinished = false;
        try {
            const tokenHash = hashPasswordResetToken(parsed.data.token);
            const candidateResult = await new sql.Request(transaction)
                .input('tokenHash', sql.VarBinary(32), tokenHash)
                .query('SELECT UserId FROM dbo.PasswordResetTokens WHERE TokenHash = @tokenHash');
            const candidate = candidateResult.recordset[0];
            if (!candidate) {
                await transaction.rollback();
                transactionFinished = true;
                res.status(400).json({ error: 'Liên kết khôi phục không hợp lệ hoặc đã hết hạn.' });
                return;
            }
            const accountResult = await new sql.Request(transaction)
                .input('userId', sql.UniqueIdentifier, candidate.UserId)
                .query('SELECT Id FROM dbo.Users WITH (UPDLOCK, HOLDLOCK) WHERE Id = @userId AND IsActive = 1');
            if (accountResult.recordset.length === 0) {
                await transaction.rollback();
                transactionFinished = true;
                res.status(400).json({ error: 'Liên kết khôi phục không hợp lệ hoặc đã hết hạn.' });
                return;
            }
            const resetResult = await new sql.Request(transaction)
                .input('tokenHash', sql.VarBinary(32), tokenHash)
                .input('userId', sql.UniqueIdentifier, candidate.UserId)
                .query(`
          SELECT Id
          FROM dbo.PasswordResetTokens WITH (UPDLOCK, ROWLOCK)
          WHERE TokenHash = @tokenHash AND UserId = @userId
            AND UsedAt IS NULL AND ExpiresAt > SYSUTCDATETIME()`);
            const reset = resetResult.recordset[0];
            if (!reset) {
                await transaction.rollback();
                transactionFinished = true;
                res.status(400).json({ error: 'Liên kết khôi phục không hợp lệ hoặc đã hết hạn.' });
                return;
            }
            await new sql.Request(transaction)
                .input('userId', sql.UniqueIdentifier, candidate.UserId)
                .input('passwordHash', sql.NVarChar(100), passwordHash)
                .input('actorId', sql.UniqueIdentifier, candidate.UserId)
                .query(`
          UPDATE dbo.Users
          SET PasswordHash = @passwordHash, TokenVersion = TokenVersion + 1
          WHERE Id = @userId AND IsActive = 1;
          IF @@ROWCOUNT = 0 THROW 51012, 'Active account not found.', 1;
          UPDATE dbo.PasswordResetTokens SET UsedAt = SYSUTCDATETIME()
          WHERE UserId = @userId AND UsedAt IS NULL;
          INSERT INTO dbo.ActivityLogs (UserId, Action, EntityType, EntityId)
          VALUES (@actorId, 'PasswordReset', 'User', @userId);`);
            await transaction.commit();
            transactionFinished = true;
            res.json({ reset: true });
        }
        catch (error) {
            if (!transactionFinished) {
                try {
                    await transaction.rollback();
                }
                catch (rollbackError) {
                    console.error('Failed to roll back password reset confirmation', rollbackError);
                }
            }
            throw error;
        }
    }
    catch (error) {
        next(error);
    }
});
app.get('/api/warehouses', authenticate, async (req, res, next) => {
    try {
        const pool = await getPool();
        const result = await pool.request()
            .input('warehouseId', sql.UniqueIdentifier, req.user?.warehouseId)
            .query(`
        SELECT Id, Code, Name
        FROM dbo.Warehouses
        WHERE IsActive = 1 AND (@warehouseId IS NULL OR Id = @warehouseId)
        ORDER BY Name`);
        res.json({ data: result.recordset });
    }
    catch (error) {
        next(error);
    }
});
app.get('/api/users', authenticate, authorize('Admin', 'WarehouseManager'), async (req, res, next) => {
    try {
        const pool = await getPool();
        const result = await pool.request()
            .input('isAdmin', sql.Bit, req.user.role === 'Admin')
            .input('warehouseId', sql.UniqueIdentifier, req.user.warehouseId)
            .query(`
      SELECT u.Id, u.Email, u.DisplayName, u.Role, u.WarehouseId, w.Name AS WarehouseName,
        u.IsActive, u.LastLoginAt, u.CreatedAt
      FROM dbo.Users u
      LEFT JOIN dbo.Warehouses w ON w.Id = u.WarehouseId
      WHERE @isAdmin = 1 OR (u.Role = 'WarehouseStaff' AND u.WarehouseId = @warehouseId)
      ORDER BY u.DisplayName`);
        res.json({ data: result.recordset });
    }
    catch (error) {
        next(error);
    }
});
app.post('/api/users', authenticate, authorize('Admin', 'WarehouseManager'), async (req, res, next) => {
    const parsed = createUserSchema.safeParse(req.body);
    if (!parsed.success) {
        const issue = parsed.error.issues[0];
        const field = issue?.path[0];
        let message = 'Thông tin tài khoản chưa hợp lệ.';
        if (field === 'email')
            message = 'Vui lòng nhập địa chỉ email hợp lệ.';
        if (field === 'displayName')
            message = 'Họ tên phải có ít nhất 2 ký tự.';
        if (field === 'warehouseId' && issue) {
            if (issue.message.includes('required'))
                message = 'Vui lòng chọn kho cho nhân viên kho hoặc quản lý kho.';
            else if (issue.message.includes('Only warehouse roles'))
                message = 'Vai trò này không được gán kho.';
            else
                message = 'Mã kho không hợp lệ.';
        }
        if (field === 'password' && issue) {
            if (issue.code === 'too_small')
                message = 'Mật khẩu phải có ít nhất 12 ký tự.';
            else if (issue.code === 'too_big')
                message = 'Mật khẩu không được dài quá 128 ký tự.';
            else if (issue.message.includes('lowercase'))
                message = 'Mật khẩu cần có ít nhất một chữ thường.';
            else if (issue.message.includes('uppercase'))
                message = 'Mật khẩu cần có ít nhất một chữ hoa.';
            else if (issue.message.includes('number'))
                message = 'Mật khẩu cần có ít nhất một chữ số.';
            else if (issue.message.includes('symbol'))
                message = 'Mật khẩu cần có ít nhất một ký hiệu.';
        }
        res.status(400).json({ error: message, details: parsed.error.flatten() });
        return;
    }
    if (!canManageAccount(req.user.role, req.user.warehouseId, parsed.data.role, parsed.data.warehouseId ?? null)) {
        res.status(403).json({ error: 'Chỉ quản trị viên mới có thể tạo vai trò này hoặc gán tài khoản sang kho khác.' });
        return;
    }
    try {
        const pool = await getPool();
        const id = randomUUID();
        const passwordHash = await bcrypt.hash(parsed.data.password, 12);
        if (parsed.data.warehouseId) {
            const warehouse = await pool.request()
                .input('warehouseId', sql.UniqueIdentifier, parsed.data.warehouseId)
                .query('SELECT Id FROM dbo.Warehouses WHERE Id = @warehouseId AND IsActive = 1');
            if (warehouse.recordset.length === 0) {
                res.status(400).json({ error: 'Selected warehouse does not exist or is inactive' });
                return;
            }
        }
        await pool.request()
            .input('id', sql.UniqueIdentifier, id)
            .input('email', sql.NVarChar(254), parsed.data.email.toLowerCase())
            .input('displayName', sql.NVarChar(150), parsed.data.displayName)
            .input('passwordHash', sql.NVarChar(100), passwordHash)
            .input('role', sql.VarChar(30), parsed.data.role)
            .input('warehouseId', sql.UniqueIdentifier, parsed.data.warehouseId ?? null)
            .input('createdBy', sql.UniqueIdentifier, req.user.id)
            .query(`
        SET XACT_ABORT ON;
        BEGIN TRANSACTION;
        INSERT INTO dbo.Users (Id, Email, DisplayName, PasswordHash, Role, WarehouseId)
        VALUES (@id, @email, @displayName, @passwordHash, @role, @warehouseId);
        INSERT INTO dbo.ActivityLogs (UserId, Action, EntityType, EntityId, Details)
        VALUES (@createdBy, 'UserCreated', 'User', @id, @email);
        COMMIT TRANSACTION;`);
        res.status(201).json({
            user: {
                id,
                email: parsed.data.email.toLowerCase(),
                displayName: parsed.data.displayName,
                role: parsed.data.role,
                warehouseId: parsed.data.warehouseId ?? null,
            },
        });
    }
    catch (error) {
        const sqlError = error;
        if (sqlError.number === 2601 || sqlError.number === 2627) {
            res.status(409).json({ error: 'An account with this email already exists' });
            return;
        }
        next(error);
    }
});
app.patch('/api/users/:id', authenticate, authorize('Admin', 'WarehouseManager'), async (req, res, next) => {
    const id = sqlUniqueIdentifierSchema.safeParse(req.params.id);
    const input = z.object({ isActive: z.boolean() }).strict().safeParse(req.body);
    if (!id.success || !input.success) {
        res.status(400).json({ error: 'Mã tài khoản hoặc trạng thái không hợp lệ.' });
        return;
    }
    if (id.data === req.user.id && !input.data.isActive) {
        res.status(409).json({ error: 'Không thể ngừng tài khoản đang đăng nhập.' });
        return;
    }
    let transaction;
    let transactionFinished = false;
    try {
        transaction = new sql.Transaction(await getPool());
        await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
        const targetResult = await new sql.Request(transaction)
            .input('id', sql.UniqueIdentifier, id.data)
            .query('SELECT Id, Role, WarehouseId, IsActive FROM dbo.Users WITH (UPDLOCK, HOLDLOCK) WHERE Id = @id');
        const target = targetResult.recordset[0];
        if (!target) {
            await transaction.rollback();
            transactionFinished = true;
            res.status(404).json({ error: 'Không tìm thấy tài khoản.' });
            return;
        }
        if (!canManageAccount(req.user.role, req.user.warehouseId, target.Role, target.WarehouseId)) {
            await transaction.rollback();
            transactionFinished = true;
            res.status(403).json({ error: 'Chỉ được quản lý nhân viên kho trong kho được gán cho tài khoản.' });
            return;
        }
        if (target.IsActive === input.data.isActive) {
            await transaction.rollback();
            transactionFinished = true;
            res.json({ updated: false, isActive: target.IsActive });
            return;
        }
        if (target.Role === 'Admin' && !input.data.isActive) {
            const admins = await new sql.Request(transaction)
                .query('SELECT COUNT_BIG(*) AS ActiveAdmins FROM dbo.Users WITH (UPDLOCK, HOLDLOCK) WHERE Role = \'Admin\' AND IsActive = 1');
            if (Number(admins.recordset[0]?.ActiveAdmins ?? 0) <= 1) {
                await transaction.rollback();
                transactionFinished = true;
                res.status(409).json({ error: 'Không thể ngừng quản trị viên đang hoạt động cuối cùng.' });
                return;
            }
        }
        await new sql.Request(transaction)
            .input('id', sql.UniqueIdentifier, id.data)
            .input('isActive', sql.Bit, input.data.isActive)
            .input('userId', sql.UniqueIdentifier, req.user.id)
            .input('details', sql.NVarChar(100), input.data.isActive ? 'Account activated' : 'Account deactivated')
            .query(`
        UPDATE dbo.Users SET IsActive = @isActive, TokenVersion = TokenVersion + 1 WHERE Id = @id;
        INSERT INTO dbo.ActivityLogs (UserId, Action, EntityType, EntityId, Details)
        VALUES (@userId, 'UserStatusChanged', 'User', @id, @details);`);
        await transaction.commit();
        transactionFinished = true;
        res.json({ updated: true, isActive: input.data.isActive });
    }
    catch (error) {
        if (transaction && !transactionFinished) {
            try {
                await transaction.rollback();
            }
            catch (rollbackError) {
                console.error('Failed to roll back account status update', rollbackError);
            }
        }
        next(error);
    }
});
app.get('/api/dashboard/summary', authenticate, async (req, res, next) => {
    if ((req.user?.role === 'WarehouseManager' || req.user?.role === 'WarehouseStaff') && !req.user.warehouseId) {
        res.status(403).json({ error: 'Your account must be assigned to a warehouse' });
        return;
    }
    try {
        const pool = await getPool();
        const result = await pool.request()
            .input('warehouseId', sql.UniqueIdentifier, req.user?.warehouseId)
            .query(`
        SELECT
          (SELECT COUNT_BIG(*) FROM dbo.Products WHERE IsActive = 1) AS activeProducts,
          (SELECT COUNT_BIG(*) FROM dbo.Warehouses WHERE IsActive = 1) AS activeWarehouses,
          (SELECT COUNT_BIG(*) FROM dbo.Documents WHERE Status = 'PendingApproval'
            AND (@warehouseId IS NULL OR SourceWarehouseId = @warehouseId OR DestinationWarehouseId = @warehouseId)) AS pendingDocuments,
          (SELECT COALESCE(SUM(i.Quantity * p.UnitCost), 0)
            FROM dbo.Inventory i JOIN dbo.Products p ON p.Id = i.ProductId
            WHERE @warehouseId IS NULL OR i.WarehouseId = @warehouseId) AS inventoryValue`);
        const summary = result.recordset[0];
        if (summary && !canSeeFinancialData(req.user.role)) {
            const { inventoryValue: _inventoryValue, ...safeSummary } = summary;
            res.json(safeSummary);
            return;
        }
        res.json(summary);
    }
    catch (error) {
        next(error);
    }
});
app.get('/api/products', authenticate, async (req, res, next) => {
    const parsed = z.object({
        search: z.string().max(100).optional(),
        warehouseId: sqlUniqueIdentifierSchema.optional(),
        page: z.coerce.number().int().min(1).default(1),
        pageSize: z.coerce.number().int().min(1).max(100).default(20),
    }).safeParse(req.query);
    if (!parsed.success) {
        res.status(400).json({ error: 'Invalid pagination or filter parameters' });
        return;
    }
    if ((req.user?.role === 'WarehouseManager' || req.user?.role === 'WarehouseStaff') && !req.user.warehouseId) {
        res.status(403).json({ error: 'Your account must be assigned to a warehouse' });
        return;
    }
    if (req.user?.warehouseId && parsed.data.warehouseId && req.user.warehouseId !== parsed.data.warehouseId) {
        res.status(403).json({ error: 'Requested warehouse is outside your assigned scope' });
        return;
    }
    try {
        const pool = await getPool();
        const offset = (parsed.data.page - 1) * parsed.data.pageSize;
        const result = await pool.request()
            .input('search', sql.NVarChar(100), parsed.data.search ? `%${parsed.data.search}%` : null)
            .input('warehouseId', sql.UniqueIdentifier, parsed.data.warehouseId ?? req.user?.warehouseId)
            .input('offset', sql.Int, offset)
            .input('pageSize', sql.Int, parsed.data.pageSize)
            .query(`
        SELECT p.Id, p.Sku, p.Name, c.Name AS Category, p.Unit, p.UnitCost, p.MinimumStock,
          COALESCE(i.Quantity, 0) AS Quantity, w.Name AS Warehouse
        FROM dbo.Products p
        LEFT JOIN dbo.Categories c ON c.Id = p.CategoryId
        LEFT JOIN dbo.Inventory i ON i.ProductId = p.Id
        LEFT JOIN dbo.Warehouses w ON w.Id = i.WarehouseId
        WHERE p.IsActive = 1
          AND (@search IS NULL OR p.Sku LIKE @search OR p.Name LIKE @search)
          AND (@warehouseId IS NULL OR i.WarehouseId = @warehouseId)
        ORDER BY p.Name
        OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY`);
        const data = result.recordset;
        res.json({
            data: canSeeFinancialData(req.user.role)
                ? data
                : data.map(({ UnitCost: _unitCost, ...row }) => row),
            page: parsed.data.page,
            pageSize: parsed.data.pageSize,
        });
    }
    catch (error) {
        next(error);
    }
});
app.get('/api/documents', authenticate, authorize('Admin', 'WarehouseManager', 'WarehouseStaff', 'Accountant'), async (req, res, next) => {
    if ((req.user?.role === 'WarehouseManager' || req.user?.role === 'WarehouseStaff') && !req.user.warehouseId) {
        res.status(403).json({ error: 'Your account must be assigned to a warehouse' });
        return;
    }
    try {
        const pool = await getPool();
        const result = await pool.request()
            .input('warehouseId', sql.UniqueIdentifier, req.user?.warehouseId)
            .input('isStaff', sql.Bit, req.user.role === 'WarehouseStaff')
            .query(`
        SELECT TOP (100) d.Id, d.DocumentNumber, d.Type, d.Status, d.Reason, d.CreatedAt,
          sw.Name AS SourceWarehouse, dw.Name AS DestinationWarehouse, u.DisplayName AS CreatedBy
        FROM dbo.Documents d
        LEFT JOIN dbo.Warehouses sw ON sw.Id = d.SourceWarehouseId
        LEFT JOIN dbo.Warehouses dw ON dw.Id = d.DestinationWarehouseId
        JOIN dbo.Users u ON u.Id = d.CreatedBy
        WHERE (@warehouseId IS NULL OR d.SourceWarehouseId = @warehouseId OR d.DestinationWarehouseId = @warehouseId)
          AND (@isStaff = 0 OR d.Type IN ('Inbound', 'Outbound'))
        ORDER BY d.CreatedAt DESC`);
        res.json({ data: result.recordset });
    }
    catch (error) {
        next(error);
    }
});
app.post('/api/documents', authenticate, authorize('Admin', 'WarehouseManager', 'WarehouseStaff'), async (req, res, next) => {
    const parsed = documentSchema.safeParse(req.body);
    if (!parsed.success) {
        res.status(400).json({ error: 'Invalid document', details: parsed.error.flatten() });
        return;
    }
    if (!canCreateDocument(req.user.role, parsed.data.type)) {
        res.status(403).json({ error: 'Tài khoản không có quyền tạo loại phiếu này.' });
        return;
    }
    if (req.user?.role === 'WarehouseStaff' || req.user?.role === 'WarehouseManager') {
        if (!req.user.warehouseId ||
            (parsed.data.sourceWarehouseId !== req.user.warehouseId && parsed.data.destinationWarehouseId !== req.user.warehouseId)) {
            res.status(403).json({ error: 'Document is outside your assigned warehouse' });
            return;
        }
    }
    const document = parsed.data;
    const id = randomUUID();
    const transaction = new sql.Transaction(await getPool());
    let transactionFinished = false;
    try {
        await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
        const request = new sql.Request(transaction)
            .input('id', sql.UniqueIdentifier, id)
            .input('type', sql.VarChar(20), document.type)
            .input('source', sql.UniqueIdentifier, document.sourceWarehouseId ?? null)
            .input('destination', sql.UniqueIdentifier, document.destinationWarehouseId ?? null)
            .input('supplier', sql.UniqueIdentifier, document.supplierId ?? null)
            .input('customer', sql.UniqueIdentifier, document.customerId ?? null)
            .input('reason', sql.NVarChar(500), document.reason)
            .input('notes', sql.NVarChar(1000), document.notes ?? null)
            .input('userId', sql.UniqueIdentifier, req.user.id);
        const created = await request.query(`
      DECLARE @number nvarchar(30);
      EXEC dbo.CreateDocumentNumber @Type = @type, @DocumentNumber = @number OUTPUT;
      INSERT INTO dbo.Documents (Id, DocumentNumber, Type, Status, SourceWarehouseId, DestinationWarehouseId, SupplierId, CustomerId, Reason, Notes, CreatedBy)
      VALUES (@id, @number, @type, 'PendingApproval', @source, @destination, @supplier, @customer, @reason, @notes, @userId);
      SELECT @number AS DocumentNumber;`);
        for (const line of document.lines) {
            await new sql.Request(transaction)
                .input('documentId', sql.UniqueIdentifier, id)
                .input('productId', sql.UniqueIdentifier, line.productId)
                .input('quantity', sql.Decimal(18, 3), line.quantity)
                .input('unitCost', sql.Decimal(18, 2), line.unitCost ?? null)
                .query(`INSERT INTO dbo.DocumentLines (DocumentId, ProductId, Quantity, UnitCost) VALUES (@documentId, @productId, @quantity, @unitCost)`);
        }
        await new sql.Request(transaction)
            .input('userId', sql.UniqueIdentifier, req.user.id)
            .input('entityId', sql.UniqueIdentifier, id)
            .input('type', sql.VarChar(50), document.type)
            .query(`INSERT INTO dbo.ActivityLogs (UserId, Action, EntityType, EntityId) VALUES (@userId, 'DocumentCreated', @type, @entityId)`);
        await transaction.commit();
        transactionFinished = true;
        res.status(201).json({ id, documentNumber: created.recordset[0].DocumentNumber, status: 'PendingApproval' });
    }
    catch (error) {
        if (!transactionFinished) {
            try {
                await transaction.rollback();
            }
            catch (rollbackError) {
                console.error('Failed to roll back document creation', rollbackError);
            }
        }
        next(error);
    }
});
app.patch('/api/documents/:id/approve', authenticate, authorize('Admin', 'WarehouseManager'), async (req, res, next) => {
    const id = sqlUniqueIdentifierSchema.safeParse(req.params.id);
    const input = z.object({ decision: z.enum(['approve', 'reject']), reason: z.string().trim().min(1).max(500) }).safeParse(req.body);
    if (!id.success || !input.success) {
        res.status(400).json({ error: 'A valid document id, decision, and reason are required' });
        return;
    }
    const transaction = new sql.Transaction(await getPool());
    let transactionFinished = false;
    try {
        await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
        const documentResult = await new sql.Request(transaction)
            .input('id', sql.UniqueIdentifier, id.data)
            .query(`SELECT Id, Type, Status, SourceWarehouseId, DestinationWarehouseId FROM dbo.Documents WITH (UPDLOCK, ROWLOCK) WHERE Id = @id`);
        const document = documentResult.recordset[0];
        if (!document || document.Status !== 'PendingApproval') {
            await transaction.rollback();
            transactionFinished = true;
            res.status(409).json({ error: 'Document does not exist or is not awaiting approval' });
            return;
        }
        if ((req.user?.role === 'WarehouseManager' || req.user?.role === 'WarehouseStaff') &&
            (!req.user.warehouseId ||
                (document.SourceWarehouseId !== req.user.warehouseId &&
                    document.DestinationWarehouseId !== req.user.warehouseId))) {
            await transaction.rollback();
            transactionFinished = true;
            res.status(403).json({ error: 'Document is outside your assigned warehouse' });
            return;
        }
        if (input.data.decision === 'approve' && (document.Type === 'Outbound' || document.Type === 'Transfer')) {
            const sourceWarehouse = document.SourceWarehouseId;
            if (!sourceWarehouse)
                throw new Error('Source warehouse is missing from outbound document');
            const lines = await new sql.Request(transaction)
                .input('documentId', sql.UniqueIdentifier, document.Id)
                .query(`SELECT ProductId, Quantity FROM dbo.DocumentLines WHERE DocumentId = @documentId`);
            for (const line of lines.recordset) {
                const stockResult = await new sql.Request(transaction)
                    .input('warehouseId', sql.UniqueIdentifier, sourceWarehouse)
                    .input('productId', sql.UniqueIdentifier, line.ProductId)
                    .query(`SELECT Quantity FROM dbo.Inventory WITH (UPDLOCK, HOLDLOCK) WHERE WarehouseId = @warehouseId AND ProductId = @productId`);
                const available = Number(stockResult.recordset[0]?.Quantity ?? 0);
                if (available < Number(line.Quantity)) {
                    await transaction.rollback();
                    transactionFinished = true;
                    res.status(409).json({ error: 'Insufficient available stock', productId: line.ProductId, available, requested: line.Quantity });
                    return;
                }
            }
        }
        await new sql.Request(transaction)
            .input('id', sql.UniqueIdentifier, document.Id)
            .input('status', sql.VarChar(20), input.data.decision === 'approve' ? 'Approved' : 'Rejected')
            .input('userId', sql.UniqueIdentifier, req.user.id)
            .input('reason', sql.NVarChar(500), input.data.reason)
            .query(`
        UPDATE dbo.Documents SET Status = @status, ReviewedBy = @userId, ReviewedAt = SYSUTCDATETIME(), ReviewReason = @reason WHERE Id = @id;
        INSERT INTO dbo.ActivityLogs (UserId, Action, EntityType, EntityId, Details)
        VALUES (@userId, @status, 'Document', @id, @reason);`);
        await transaction.commit();
        transactionFinished = true;
        res.json({ id: document.Id, status: input.data.decision === 'approve' ? 'Approved' : 'Rejected' });
    }
    catch (error) {
        if (!transactionFinished) {
            try {
                await transaction.rollback();
            }
            catch (rollbackError) {
                console.error('Failed to roll back document approval', rollbackError);
            }
        }
        next(error);
    }
});
app.use((_req, res) => res.status(404).json({ error: 'Route not found' }));
app.use((error, _req, res, _next) => {
    if (typeof error === 'object' && error !== null && 'status' in error && error.status === 413) {
        res.status(413).json({ error: 'Ảnh vượt quá dung lượng tối đa 5 MB.' });
        return;
    }
    console.error('Request failed', error);
    res.status(500).json({ error: 'Internal server error' });
});
app.listen(port, '127.0.0.1', () => {
    console.log(`WMS API listening on http://localhost:${port}`);
});
