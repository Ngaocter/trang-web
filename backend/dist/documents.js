import { z } from 'zod';
import { sqlUniqueIdentifierSchema } from './ids.js';
export const documentSchema = z.object({
    type: z.enum(['Inbound', 'Outbound', 'Transfer', 'Stocktake']),
    sourceWarehouseId: sqlUniqueIdentifierSchema.nullable().optional(),
    destinationWarehouseId: sqlUniqueIdentifierSchema.nullable().optional(),
    supplierId: sqlUniqueIdentifierSchema.nullable().optional(),
    customerId: sqlUniqueIdentifierSchema.nullable().optional(),
    reason: z.string().trim().min(1).max(500),
    notes: z.string().max(1000).nullable().optional(),
    lines: z.array(z.object({
        productId: sqlUniqueIdentifierSchema,
        quantity: z.number().nonnegative().max(1000000),
        unitCost: z.number().nonnegative().max(1000000000).optional(),
    })).min(1).max(500),
}).superRefine((document, context) => {
    const issue = (path, message) => {
        context.addIssue({ code: 'custom', path: [path], message });
    };
    if (document.type === 'Inbound') {
        if (!document.destinationWarehouseId)
            issue('destinationWarehouseId', 'Inbound documents require a destination warehouse');
        if (document.sourceWarehouseId)
            issue('sourceWarehouseId', 'Inbound documents cannot have a source warehouse');
    }
    if (document.type === 'Outbound') {
        if (!document.sourceWarehouseId)
            issue('sourceWarehouseId', 'Outbound documents require a source warehouse');
        if (document.destinationWarehouseId)
            issue('destinationWarehouseId', 'Outbound documents cannot have a destination warehouse');
    }
    if (document.type === 'Transfer' && (!document.sourceWarehouseId || !document.destinationWarehouseId || document.sourceWarehouseId === document.destinationWarehouseId)) {
        issue('destinationWarehouseId', 'Transfers require two different warehouses');
    }
    if (document.type === 'Stocktake') {
        if (!document.sourceWarehouseId)
            issue('sourceWarehouseId', 'Stocktakes require a warehouse');
        if (document.destinationWarehouseId)
            issue('destinationWarehouseId', 'Stocktakes cannot have a destination warehouse');
    }
    const productIds = document.lines.map((line) => line.productId);
    if (new Set(productIds).size !== productIds.length) {
        context.addIssue({ code: 'custom', path: ['lines'], message: 'A product may only appear once per document' });
    }
    if (document.type !== 'Stocktake') {
        document.lines.forEach((line, index) => {
            if (line.quantity <= 0) {
                context.addIssue({ code: 'custom', path: ['lines', index, 'quantity'], message: 'Quantity must be greater than zero' });
            }
        });
    }
});
