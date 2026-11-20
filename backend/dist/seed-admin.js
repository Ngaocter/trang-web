import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { getPool, sql } from './db.js';
const credentials = z.object({
    email: z.string().email().max(254),
    password: z.string().min(14).max(128),
    name: z.string().trim().min(1).max(150),
});
async function main() {
    const parsed = credentials.safeParse({
        email: process.env.BOOTSTRAP_ADMIN_EMAIL,
        password: process.env.BOOTSTRAP_ADMIN_PASSWORD,
        name: process.env.BOOTSTRAP_ADMIN_NAME,
    });
    if (!parsed.success) {
        throw new Error('Set BOOTSTRAP_ADMIN_EMAIL, BOOTSTRAP_ADMIN_PASSWORD (at least 14 characters), and BOOTSTRAP_ADMIN_NAME');
    }
    const pool = await getPool();
    try {
        const passwordHash = await bcrypt.hash(parsed.data.password, 12);
        await pool.request()
            .input('email', sql.NVarChar(254), parsed.data.email.toLowerCase())
            .input('name', sql.NVarChar(150), parsed.data.name)
            .input('passwordHash', sql.NVarChar(100), passwordHash)
            .query(`INSERT INTO dbo.Users (Email, DisplayName, PasswordHash, Role) VALUES (@email, @name, @passwordHash, 'Admin')`);
        console.log(`Administrator created: ${parsed.data.email}`);
    }
    finally {
        await pool.close();
    }
}
main().catch((error) => {
    console.error('Unable to create administrator', error);
    process.exitCode = 1;
});
