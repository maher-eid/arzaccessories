import { z } from 'zod/v3';

const collectionTranslationSchema = z.object({
  name: z.string().trim().min(1).max(180),
  description: z.string().trim().max(5000).nullable().optional(),
});

export const createCollectionSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(1)
    .max(180)
    .regex(/^[a-z0-9-]+$/, 'Slug must contain lowercase letters, numbers, and hyphens only')
    .optional(),
  imagePath: z.string().trim().max(500).nullable().optional(),
  collectionType: z.enum(['manual', 'automatic']).default('manual'),
  rules: z.record(z.unknown()).nullable().optional(),
  sortOrder: z.coerce.number().int().min(-1000).max(100000).default(0),
  isActive: z.boolean().default(true),
  translations: z.object({
    en: collectionTranslationSchema,
    ar: collectionTranslationSchema.partial().optional(),
  }),
  productIds: z.array(z.coerce.number().int().positive()).max(500).optional(),
});

export const updateCollectionSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(1)
    .max(180)
    .regex(/^[a-z0-9-]+$/, 'Slug must contain lowercase letters, numbers, and hyphens only')
    .optional(),
  imagePath: z.string().trim().max(500).nullable().optional(),
  collectionType: z.enum(['manual', 'automatic']).optional(),
  rules: z.record(z.unknown()).nullable().optional(),
  sortOrder: z.coerce.number().int().min(-1000).max(100000).optional(),
  isActive: z.boolean().optional(),
  translations: z
    .object({
      en: collectionTranslationSchema.partial().optional(),
      ar: collectionTranslationSchema.partial().optional(),
    })
    .optional(),
});

export const setCollectionProductsSchema = z.object({
  productIds: z.array(z.coerce.number().int().positive()).max(500),
});
