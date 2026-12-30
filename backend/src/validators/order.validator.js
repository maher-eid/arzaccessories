import { z } from 'zod/v3';

const cleanOptional = (max) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .optional()
    .transform((v) => (v === '' ? null : v));

const orderItemInputSchema = z.object({
  productId: z.coerce.number().int().positive(),
  variantId: z.coerce.number().int().positive().nullable().optional(),
  iphoneModelId: z.coerce.number().int().positive().nullable().optional(),
  quantity: z.coerce.number().int().min(1).max(100),
  selectedOptions: z.record(z.unknown()).nullable().optional(),
  customizationNotes: cleanOptional(1000),
});

export const createOrderSchema = z
  .object({
    customerName: z.string().trim().min(2).max(180).optional(),
    fullName: z.string().trim().min(2).max(180).optional(),
    customerPhone: z.string().trim().min(7).max(40).optional(),
    phone: z.string().trim().min(7).max(40).optional(),
    customerEmail: z
      .string()
      .trim()
      .email()
      .max(190)
      .nullable()
      .optional()
      .or(z.literal('').transform(() => null)),
    email: z
      .string()
      .trim()
      .email()
      .max(190)
      .nullable()
      .optional()
      .or(z.literal('').transform(() => null)),
    shippingCountry: z.string().trim().min(2).max(100).default('Lebanon'),
    shippingCity: z.string().trim().min(2).max(120).optional(),
    city: z.string().trim().min(2).max(120).optional(),
    shippingArea: cleanOptional(160),
    area: cleanOptional(160),
    shippingAddress: z.string().trim().min(5).max(500).optional(),
    address: z.string().trim().min(5).max(500).optional(),
    shippingBuildingDetails: cleanOptional(255),
    buildingDetails: cleanOptional(255),
    deliveryNotes: cleanOptional(2000),
    customerNote: cleanOptional(2000),
    notes: cleanOptional(2000),
    orderNotes: cleanOptional(2000),
    paymentMethod: z.enum(['cod', 'cash', 'whish', 'whish_manual']).default('cod'),
    couponCode: cleanOptional(80),
    idempotencyKey: z.string().trim().min(4).max(120).optional(),
    items: z.array(orderItemInputSchema).min(1, 'Order must contain at least one item').max(100),
  })
  .superRefine((data, ctx) => {
    const name = data.customerName || data.fullName;
    const phone = data.customerPhone || data.phone;
    const city = data.shippingCity || data.city;
    const address = data.shippingAddress || data.address;

    if (!name) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['customerName'], message: 'Customer full name is required' });
    }
    if (!phone || phone.replace(/\D/g, '').length < 7) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['customerPhone'], message: 'Valid phone number is required' });
    }
    if (!city) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['shippingCity'], message: 'City is required' });
    }
    if (!address) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['shippingAddress'], message: 'Delivery address is required' });
    }
  })
  .transform((data) => ({
    customerName: data.customerName || data.fullName,
    customerPhone: data.customerPhone || data.phone,
    customerEmail: data.customerEmail ?? data.email ?? null,
    shippingCountry: data.shippingCountry || 'Lebanon',
    shippingCity: data.shippingCity || data.city,
    shippingArea: data.shippingArea ?? data.area ?? null,
    shippingAddress: data.shippingAddress || data.address,
    shippingBuildingDetails: data.shippingBuildingDetails ?? data.buildingDetails ?? null,
    deliveryNotes: data.deliveryNotes ?? null,
    customerNote: data.customerNote ?? data.notes ?? data.orderNotes ?? null,
    paymentMethod: data.paymentMethod,
    couponCode: data.couponCode ? data.couponCode.toUpperCase() : null,
    idempotencyKey: data.idempotencyKey || null,
    items: data.items,
  }));

export const trackOrderQuerySchema = z
  .object({
    orderNumber: z.string().trim().min(3).max(40),
    phone: z.string().trim().min(4).max(40).optional(),
    token: z.string().trim().min(8).max(64).optional(),
  })
  .refine((data) => Boolean(data.phone || data.token), {
    message: 'Phone number or tracking token is required to track an order',
    path: ['phone'],
  });

export const listAdminOrdersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(24),
  status: z
    .enum(['all', 'pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled'])
    .default('all'),
  paymentStatus: z
    .enum(['all', 'pending', 'paid', 'failed', 'refunded', 'partially_refunded'])
    .default('all'),
  paymentMethod: z.string().trim().max(60).optional(),
  search: z.string().trim().max(180).optional(),
  q: z.string().trim().max(180).optional(),
});

export const updateOrderStatusSchema = z.object({
  status: z.enum(['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled']),
  paymentStatus: z.enum(['pending', 'paid', 'failed', 'refunded', 'partially_refunded']).optional(),
  note: cleanOptional(500),
});

export const updateOrderNotesSchema = z.object({
  adminNote: z.string().trim().max(5000).nullable(),
});
