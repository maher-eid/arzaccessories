import { z } from 'zod/v3';

const announcementMessageSchema = z.object({
  id: z.string().trim().min(1).max(80),
  text: z.string().trim().min(1).max(180),
  enabled: z.boolean(),
  sortOrder: z.number().int().min(0).max(1000),
});

const settingValueSchema = z.union([
  z.string().max(10000),
  z.number().finite(),
  z.boolean(),
  z.array(z.unknown()).max(100),
  z.record(z.unknown()),
  z.object({
    value: z.union([
      z.string().max(10000),
      z.number().finite(),
      z.boolean(),
      z.array(z.unknown()).max(100),
      z.record(z.unknown()),
    ]),
    valueType: z.enum(['string', 'number', 'boolean', 'json']).optional(),
    isPublic: z.boolean().optional(),
  }),
]);

const nullableText = (max) => z.preprocess(
  (value) => (value === '' ? null : value),
  z.string().trim().max(max).nullable().optional()
);

const multipartBoolean = z.preprocess(
  (value) => (value === 'true' ? true : value === 'false' ? false : value),
  z.boolean().optional()
);

const bannerUrl = nullableText(500).refine(
  (value) => value === undefined || value === null ||
    (value.startsWith('/') && !value.startsWith('//') && !value.includes('\\')) ||
    /^https:\/\//i.test(value),
  'Banner links must be relative paths or HTTPS URLs'
);

export const createBannerSchema = z.object({
  title: nullableText(255),
  subtitle: nullableText(500),
  buttonText: nullableText(120),
  buttonUrl: bannerUrl,
  isActive: multipartBoolean,
});

export const updateBannerSchema = createBannerSchema.partial().extend({
  sortOrder: z.coerce.number().int().min(0).max(1000).optional(),
});

export const reorderBannersSchema = z.object({
  orderedIds: z.array(z.coerce.number().int().positive()).max(4),
});

const shippingFeeSchema = z.preprocess(
  (value) => (value === '' || value === undefined || value === null ? null : Number(value)),
  z.number().finite().min(0).max(100000).nullable()
);

export const updateDefaultShippingFeeSchema = z.object({
  defaultFee: z.coerce.number().finite().min(0).max(100000),
});

export const createDeliveryAreaSchema = z.object({
  areaName: z.string().trim().min(1).max(160),
  cityName: nullableText(120),
  shippingFee: shippingFeeSchema,
  isActive: z.boolean().optional().default(true),
});

export const updateDeliveryAreaSchema = createDeliveryAreaSchema.partial();

export const quoteShippingSchema = z.object({
  shippingCity: z.string().trim().min(2).max(120),
  shippingArea: nullableText(160),
  subtotal: z.coerce.number().finite().min(0).optional().default(0),
});

export const updateSettingsSchema = z.object({
  settings: z
    .record(z.string().trim().min(1).max(120), settingValueSchema)
    .refine((obj) => Object.keys(obj).length > 0, 'At least one setting must be provided'),
}).superRefine(({ settings }, context) => {
  const messages = settings.announcement_messages;
  if (messages !== undefined) {
    if (!Array.isArray(messages)) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['settings', 'announcement_messages'],
        message: 'Announcement messages must be an array',
      });
    } else {
      const parsed = z.array(announcementMessageSchema).max(30).safeParse(messages);
      if (!parsed.success) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['settings', 'announcement_messages'],
          message: 'Each announcement requires an ID, text, enabled state, and sort order; maximum 30 messages.',
        });
      } else if (new Set(parsed.data.map((message) => message.id)).size !== parsed.data.length) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['settings', 'announcement_messages'],
          message: 'Announcement message IDs must be unique.',
        });
      }
    }
  }

  for (const [key, min, max] of [
    ['branding_logo_width', 40, 360],
    ['branding_logo_height', 20, 96],
  ]) {
    const raw = settings[key];
    if (raw === undefined) continue;
    const value = typeof raw === 'number' ? raw : Number(raw);
    if (!Number.isFinite(value) || value < min || value > max) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['settings', key],
        message: `${key} must be between ${min} and ${max} pixels.`,
      });
    }
  }
});
