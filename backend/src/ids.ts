import { z } from 'zod'

export const sqlUniqueIdentifierSchema = z.string().regex(
  /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i,
)
