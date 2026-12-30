import { z } from 'zod/v3';

export const listInventoryQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(24),
  search: z.string().trim().max(200).optional(),
  q: z.string().trim().max(200).optional(),
  categoryId: z.coerce.number().int().positive().optional(),
  stockStatus: z.enum(['all', 'in_stock', 'low_stock', 'out_of_stock']).default('all'),
});

export const listMovementsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(30),
  productId: z.coerce.number().int().positive().optional(),
  variantId: z.coerce.number().int().positive().optional(),
  movementType: z
    .enum([
      'initial_stock',
      'purchase',
      'sale',
      'manual_adjustment',
      'return',
      'cancellation',
      'damage',
    ])
    .optional(),
});

export const stockThresholdQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  threshold: z.coerce.number().int().min(1).max(1000).optional(),
});

export const productIdParamSchema = z.object({
  productId: z.coerce.number().int().positive(),
});

export const adjustInventorySchema = z
  .object({
    productId: z.coerce.number().int().positive(),
    variantId: z.coerce.number().int().positive().nullable().optional(),
    quantityChange: z.coerce.number().int().min(-1000000).max(1000000).optional(),
    setQuantity: z.coerce.number().int().min(0).max(1000000).optional(),
    movementType: z
      .enum(['initial_stock', 'purchase', 'manual_adjustment', 'return', 'damage'])
      .default('manual_adjustment'),
    reason: z.string().trim().min(2, 'Adjustment reason is required').max(500),
    idempotencyKey: z.string().trim().min(4).max(120).optional(),
  })
  .refine(
    (data) =>
      (data.quantityChange !== undefined) !== (data.setQuantity !== undefined),
    {
      message: 'Provide either quantityChange (delta) or setQuantity (absolute), not both',
      path: ['quantityChange'],
    }
  )
  .refine(
    (data) => data.quantityChange === undefined || data.quantityChange !== 0,
    {
      message: 'quantityChange cannot be 0',
      path: ['quantityChange'],
    }
  );
