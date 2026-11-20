import type { NextFunction, Request, Response } from 'express'
import jwt from 'jsonwebtoken'
import { getPool, sql } from './db.js'

export type Role = 'Admin' | 'WarehouseManager' | 'WarehouseStaff' | 'Accountant' | 'Viewer'
export const roles: Role[] = ['Admin', 'WarehouseManager', 'WarehouseStaff', 'Accountant', 'Viewer']

type TokenPayload = { sub: string; role: Role; warehouseId: string | null; tokenVersion: number }

export function isCurrentTokenVersion(tokenVersion: unknown, currentVersion: number): boolean {
  const version = tokenVersion === undefined ? 0 : tokenVersion
  return typeof version === 'number' && Number.isInteger(version) && version === currentVersion
}

function getSecret(): string {
  const secret = process.env.JWT_SECRET
  if (!secret || secret.length < 32) {
    throw new Error('JWT_SECRET must be configured with at least 32 characters')
  }
  return secret
}

export function signToken(payload: TokenPayload): string {
  return jwt.sign(payload, getSecret(), { algorithm: 'HS256', expiresIn: '8h', issuer: 'khovan-wms' })
}

export async function authenticate(req: Request, res: Response, next: NextFunction): Promise<void> {
  const authorization = req.header('authorization')
  const token = authorization?.startsWith('Bearer ') ? authorization.slice(7) : ''
  if (!token) {
    res.status(401).json({ error: 'Authentication required' })
    return
  }
  try {
    const payload = jwt.verify(token, getSecret(), { algorithms: ['HS256'], issuer: 'khovan-wms' })
    if (typeof payload === 'string' || typeof payload.sub !== 'string' ||
        !roles.includes(payload.role as Role) ||
        (payload.tokenVersion !== undefined && (!Number.isInteger(payload.tokenVersion) || Number(payload.tokenVersion) < 0))) {
      res.status(401).json({ error: 'Invalid authentication token' })
      return
    }
    const result = await (await getPool()).request()
      .input('id', sql.UniqueIdentifier, payload.sub)
      .query('SELECT Role, WarehouseId, IsActive, TokenVersion FROM dbo.Users WHERE Id = @id')
    const user = result.recordset[0] as {
      Role: string; WarehouseId: string | null; IsActive: boolean; TokenVersion: number
    } | undefined
    if (!user || !user.IsActive || !roles.includes(user.Role as Role) ||
        !isCurrentTokenVersion(payload.tokenVersion, Number(user.TokenVersion))) {
      res.status(401).json({ error: 'Invalid or revoked authentication token' })
      return
    }
    req.user = {
      id: payload.sub,
      role: user.Role as Role,
      warehouseId: user.WarehouseId,
      tokenVersion: Number(user.TokenVersion),
    }
    next()
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError || error instanceof jwt.TokenExpiredError) {
      res.status(401).json({ error: 'Invalid or expired authentication token' })
      return
    }
    next(error)
  }
}

export function authorize(...allowedRoles: Role[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      res.status(403).json({ error: 'Insufficient permissions' })
      return
    }
    next()
  }
}
