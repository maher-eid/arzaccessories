import { z } from 'zod/v3';

export const createAttributeSchema = z.object({
  code: z
    .string()
    .trim()
    .min(1)
    .max(100)
    .regex(/^[a-z0-9_-]+$/, 'Attribute code must contain lowercase letters, numbers, hyphens, or underscores'),
  displayType: z.enum(['text', 'color', 'image']).default('text'),
  isActive: z.boolean().default(true),
  translations: z.object({
    en: z.string().trim().min(1).max(150),
    ar: z.string().trim().min(1).max(150).optional(),
  }),
});

export const createAttributeValueSchema = z.object({
  valueCode: z
    .string()
    .trim()
    .min(1)
    .max(120)
    .regex(/^[a-z0-9_-]+$/, 'Value code must contain lowercase letters, numbers, hyphens, or underscores'),
  swatchValue: z.string().trim().max(180).nullable().optional(),
  sortOrder: z.coerce.number().int().min(-1000).max(100000).default(0),
  translations: z.object({
    en: z.string().trim().min(1).max(150),
    ar: z.string().trim().min(1).max(150).optional(),
  }),
});
