import { z } from 'zod/v3';

export const salesAnalyticsQuerySchema = z.object({
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  groupBy: z.enum(['day', 'month']).default('day'),
});

export const adminCustomerQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(24),
  q: z.string().trim().max(180).default(''),
});

export const customerStatusSchema = z.object({ isActive: z.boolean() });

const nullableDateInput = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2})?)?$/)
  .nullable()
  .optional();

const couponFields = {
  code: z.string().trim().min(2).max(80).regex(/^[A-Za-z0-9_-]+$/),
  description: z.string().trim().max(255).nullable().optional(),
  discountType: z.enum(['percentage', 'fixed']),
  discountValue: z.coerce.number().positive().max(9999999),
  minimumOrderAmount: z.coerce.number().min(0).max(9999999).default(0),
  maximumDiscountAmount: z.coerce.number().positive().max(9999999).nullable().optional(),
  usageLimit: z.coerce.number().int().positive().nullable().optional(),
  usagePerCustomer: z.coerce.number().int().positive().nullable().optional(),
  startsAt: nullableDateInput,
  expiresAt: nullableDateInput,
  isActive: z.boolean().default(true),
};

export const createCouponSchema = z
  .object(couponFields)
  .refine((data) => data.discountType !== 'percentage' || data.discountValue <= 100, {
    message: 'Percentage discount cannot exceed 100',
    path: ['discountValue'],
  })
  .refine(
    (data) =>
      !data.startsAt ||
      !data.expiresAt ||
      new Date(data.startsAt).getTime() < new Date(data.expiresAt).getTime(),
    { message: 'Coupon expiry must be later than its start', path: ['expiresAt'] }
  );

export const updateCouponSchema = z
  .object({
    ...Object.fromEntries(
      Object.entries(couponFields).map(([key, schema]) => [
        key,
        key === 'isActive' ? z.boolean().optional() : schema.optional(),
      ])
    ),
  })
  .refine((data) => Object.keys(data).length > 0, 'At least one coupon field is required')
  .refine((data) => data.discountType !== 'percentage' || data.discountValue === undefined || data.discountValue <= 100, {
    message: 'Percentage discount cannot exceed 100',
    path: ['discountValue'],
  });

export const adminUserQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  q: z.string().trim().max(180).default(''),
});

const roleIds = z.array(z.coerce.number().int().positive()).min(1).max(20);

export const createAdminUserSchema = z.object({
  fullName: z.string().trim().min(2).max(180),
  email: z.string().trim().email().max(190),
  password: z.string().min(12).max(128),
  roleIds: roleIds.min(1),
  isActive: z.boolean().default(true),
});

export const updateAdminUserSchema = z
  .object({
    fullName: z.string().trim().min(2).max(180).optional(),
    email: z.string().trim().email().max(190).optional(),
    password: z.string().min(12).max(128).optional(),
    roleIds: roleIds.optional(),
    isActive: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, 'At least one administrator field is required');

export const createAdminRoleSchema = z.object({
  key: z.string().trim().min(2).max(80).regex(/^[a-z][a-z0-9_-]*$/),
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(255).nullable().optional(),
  permissionIds: z.array(z.coerce.number().int().positive()).max(100),
});

export const updateRolePermissionsSchema = z.object({
  permissionIds: z.array(z.coerce.number().int().positive()).max(100),
});
