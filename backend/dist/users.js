import { z } from 'zod';
import { sqlUniqueIdentifierSchema } from './ids.js';
export const strongPasswordSchema = z.string()
    .min(12).max(128)
    .regex(/[a-z]/, 'Password must include a lowercase letter')
    .regex(/[A-Z]/, 'Password must include an uppercase letter')
    .regex(/[0-9]/, 'Password must include a number')
    .regex(/[^A-Za-z0-9]/, 'Password must include a symbol');
export const changePasswordSchema = z.object({
    currentPassword: z.string().min(1).max(128),
    newPassword: strongPasswordSchema,
}).refine((input) => input.currentPassword !== input.newPassword, {
    path: ['newPassword'],
    message: 'New password must differ from current password',
});
export const createUserSchema = z.object({
    email: z.string().trim().email().max(254),
    displayName: z.string().trim().min(2).max(150),
    password: strongPasswordSchema,
    role: z.enum(['Admin', 'WarehouseManager', 'WarehouseStaff', 'Accountant', 'Viewer']),
    warehouseId: sqlUniqueIdentifierSchema.nullable().optional(),
}).superRefine((user, context) => {
    const warehouseRole = user.role === 'WarehouseManager' || user.role === 'WarehouseStaff';
    if (warehouseRole && !user.warehouseId) {
        context.addIssue({ code: 'custom', path: ['warehouseId'], message: 'A warehouse is required for warehouse roles' });
    }
    if (!warehouseRole && user.warehouseId) {
        context.addIssue({ code: 'custom', path: ['warehouseId'], message: 'Only warehouse roles can be assigned to a warehouse' });
    }
});
