import { z } from 'zod/v3';

const categoryTranslationSchema = z.object({
  name: z.string().trim().min(1).max(180),
  description: z.string().trim().max(5000).nullable().optional(),
  metaTitle: z.string().trim().max(255).nullable().optional(),
  metaDescription: z.string().trim().max(500).nullable().optional(),
});

export const createCategorySchema = z.object({
  parentId: z.coerce.number().int().positive().nullable().optional(),
  slug: z
    .string()
    .trim()
    .min(1)
    .max(180)
    .regex(/^[a-z0-9-]+$/, 'Slug must contain lowercase letters, numbers, and hyphens only')
    .optional(),
  imagePath: z.string().trim().max(500).nullable().optional(),
  sortOrder: z.coerce.number().int().min(-10000).max(100000).default(0),
  isActive: z.boolean().default(true),
  translations: z.object({
    en: categoryTranslationSchema,
    ar: categoryTranslationSchema.optional(),
  }),
});

export const updateCategorySchema = z.object({
  parentId: z.coerce.number().int().positive().nullable().optional(),
  slug: z
    .string()
    .trim()
    .min(1)
    .max(180)
    .regex(/^[a-z0-9-]+$/, 'Slug must contain lowercase letters, numbers, and hyphens only')
    .optional(),
  imagePath: z.string().trim().max(500).nullable().optional(),
  sortOrder: z.coerce.number().int().min(-10000).max(100000).optional(),
  isActive: z.boolean().optional(),
  translations: z
    .object({
      en: categoryTranslationSchema.partial().optional(),
      ar: categoryTranslationSchema.partial().optional(),
    })
    .optional(),
});

export const categoryStatusSchema = z.object({
  isActive: z.boolean(),
});
