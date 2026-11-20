import defaultSql from 'mssql';
const sql = process.env.DB_TRUSTED_CONNECTION === 'true'
    ? (await import('mssql/msnodesqlv8.js')).default
    : defaultSql;
let poolPromise;
export function getPool() {
    if (!poolPromise) {
        const server = process.env.DB_SERVER;
        const database = process.env.DB_DATABASE;
        const user = process.env.DB_USER;
        const password = process.env.DB_PASSWORD;
        const trustedConnection = process.env.DB_TRUSTED_CONNECTION === 'true';
        if (!server || !database || (!trustedConnection && (!user || !password))) {
            throw new Error('Missing required database connection configuration');
        }
        const config = {
            server,
            database,
            ...(trustedConnection ? {} : { user, password }),
            port: Number(process.env.DB_PORT ?? 1433),
            options: {
                encrypt: process.env.DB_ENCRYPT !== 'false',
                trustServerCertificate: process.env.DB_TRUST_SERVER_CERTIFICATE === 'true',
                enableArithAbort: true,
                ...(trustedConnection ? {
                    trustedConnection: true,
                    ...(process.env.DB_INSTANCE ? { instanceName: process.env.DB_INSTANCE } : {}),
                } : {}),
            },
            ...(trustedConnection ? { driver: 'msnodesqlv8' } : {}),
            pool: { max: 10, min: 0, idleTimeoutMillis: 30000 },
            connectionTimeout: 15000,
            requestTimeout: 30000,
        };
        const connecting = new sql.ConnectionPool(config).connect().catch((error) => {
            poolPromise = undefined;
            throw error;
        });
        poolPromise = connecting;
        return connecting;
    }
    return poolPromise;
}
export { sql };
