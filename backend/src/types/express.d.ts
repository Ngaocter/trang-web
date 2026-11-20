import type { Role } from '../auth.js'

declare global {
  namespace Express {
    interface Request {
      user?: { id: string; role: Role; warehouseId: string | null; tokenVersion: number }
    }
  }
}

export {}
