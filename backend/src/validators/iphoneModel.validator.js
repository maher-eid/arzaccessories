import { z } from 'zod/v3';

export const createIphoneModelSchema = z.object({
  generation: z.coerce.number().int().min(1).max(100),
  modelName: z.string().trim().min(2).max(80),
  slug: z
    .string()
    .trim()
    .min(2)
    .max(100)
    .regex(/^[a-z0-9-]+$/, 'Slug must contain lowercase letters, numbers, and hyphens only')
    .optional(),
  sortOrder: z.coerce.number().int().min(-1000).max(100000).default(0),
  isActive: z.boolean().default(true),
});

export const updateIphoneModelSchema = createIphoneModelSchema.partial();

export const iphoneModelStatusSchema = z.object({
  isActive: z.boolean(),
});

export const reorderIphoneModelsSchema = z.union([
  z.object({
    items: z
      .array(
        z.object({
          id: z.coerce.number().int().positive(),
          sortOrder: z.coerce.number().int().min(-1000).max(100000),
          generation: z.coerce.number().int().min(1).max(100).optional(),
        })
      )
      .min(1),
  }),
  z.object({
    orderedIds: z.array(z.coerce.number().int().positive()).min(1),
  }),
]);
