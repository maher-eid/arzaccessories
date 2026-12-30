import { z } from 'zod/v3';

const optionalTrimmedString = (max) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .optional()
    .transform((v) => (v === '' ? null : v));

const productTranslationInputSchema = z.object({
  name: z.string().trim().min(1).max(255),
  shortDescription: optionalTrimmedString(500),
  description: z.string().trim().max(50000).nullable().optional(),
  metaTitle: optionalTrimmedString(255),
  metaDescription: optionalTrimmedString(500),
});

const productTranslationPartialSchema = z.object({
  name: z.string().trim().min(1).max(255).optional(),
  shortDescription: optionalTrimmedString(500),
  description: z.string().trim().max(50000).nullable().optional(),
  metaTitle: optionalTrimmedString(255),
  metaDescription: optionalTrimmedString(500),
});

const HEX_COLOR_REGEX = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

function normalizeHexColor(value) {
  if (!value || typeof value !== 'string') return value;
  const trimmed = value.trim();
  if (!HEX_COLOR_REGEX.test(trimmed)) return trimmed;
  if (trimmed.length === 4) {
    return `#${trimmed[1]}${trimmed[1]}${trimmed[2]}${trimmed[2]}${trimmed[3]}${trimmed[3]}`.toUpperCase();
  }
  return trimmed.toUpperCase();
}

const variantAttributeInputSchema = z
  .object({
    attributeCode: z.string().trim().min(1).max(100),
    attributeNameEn: z.string().trim().max(150).optional(),
    attributeNameAr: z.string().trim().max(150).optional(),
    displayType: z.enum(['text', 'color', 'image']).optional(),
    valueCode: z.string().trim().max(120).optional(),
    labelEn: z.string().trim().min(1).max(150),
    labelAr: z.string().trim().max(150).optional(),
    swatchValue: optionalTrimmedString(180),
    sortOrder: z.coerce.number().int().min(-1000).max(100000).optional(),
  })
  .superRefine((attr, ctx) => {
    const isColor = attr.displayType === 'color' || attr.attributeCode.toLowerCase() === 'color';
    if (isColor && attr.swatchValue && !HEX_COLOR_REGEX.test(attr.swatchValue)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['swatchValue'],
        message: 'Color swatch value must be a valid HEX color (for example #142C50)',
      });
    }
  })
  .transform((attr) => {
    const isColor = attr.displayType === 'color' || attr.attributeCode.toLowerCase() === 'color';
    return {
      ...attr,
      ...(isColor && attr.swatchValue ? { swatchValue: normalizeHexColor(attr.swatchValue) } : {}),
    };
  });

const variantInputSchema = z.object({
  id: z.coerce.number().int().positive().optional(),
  sku: optionalTrimmedString(100),
  title: optionalTrimmedString(180),
  price: z.coerce.number().min(0).max(9999999).nullable().optional(),
  originalPrice: z.coerce.number().min(0).max(9999999).nullable().optional(),
  compareAtPrice: z.coerce.number().min(0).max(9999999).nullable().optional(),
  costPrice: z.coerce.number().min(0).max(9999999).nullable().optional(),
  stockQuantity: z.coerce.number().int().min(0).max(1000000).default(0),
  trackInventory: z.boolean().default(true),
  isActive: z.boolean().default(true),
  sortOrder: z.coerce.number().int().min(-1000).max(100000).optional(),
  iphoneModelId: z.coerce.number().int().positive().nullable().optional(),
  attributeValueIds: z.array(z.coerce.number().int().positive()).optional(),
  attributes: z.array(variantAttributeInputSchema).optional(),
});

export const createProductSchema = z.object({
  categoryId: z.coerce.number().int().positive().nullable().optional(),
  subcategoryId: z.coerce.number().int().positive().nullable().optional(),
  sku: optionalTrimmedString(100),
  slug: z
    .string()
    .trim()
    .min(1)
    .max(220)
    .regex(/^[a-z0-9-]+$/, 'Slug must contain lowercase letters, numbers, and hyphens only')
    .optional(),
  productType: z.string().trim().min(1).max(80).default('physical'),
  price: z.coerce.number().min(0).max(9999999),
  originalPrice: z.coerce.number().min(0).max(9999999).nullable().optional(),
  compareAtPrice: z.coerce.number().min(0).max(9999999).nullable().optional(),
  costPrice: z.coerce.number().min(0).max(9999999).nullable().optional(),
  stockQuantity: z.coerce.number().int().min(0).max(1000000).default(0),
  trackInventory: z.boolean().default(true),
  hasVariants: z.boolean().optional(),
  allowBackorder: z.boolean().default(false),
  isCustomizable: z.boolean().default(false),
  isFeatured: z.boolean().default(false),
  isNewArrival: z.boolean().default(false),
  isBestSeller: z.boolean().default(false),
  status: z.enum(['active', 'draft', 'archived']).default('active'),
  weightGrams: z.coerce.number().int().min(0).max(1000000).nullable().optional(),
  metaTitle: optionalTrimmedString(255),
  metaDescription: optionalTrimmedString(500),
  translations: z.object({
    en: productTranslationInputSchema,
    ar: productTranslationPartialSchema.optional(),
  }),
  compatibleIphoneModelIds: z.array(z.coerce.number().int().positive()).max(100).default([]),
  collectionIds: z.array(z.coerce.number().int().positive()).max(50).default([]),
  variants: z.array(variantInputSchema).max(200).default([]),
});

export const updateProductSchema = z.object({
  categoryId: z.coerce.number().int().positive().nullable().optional(),
  subcategoryId: z.coerce.number().int().positive().nullable().optional(),
  sku: optionalTrimmedString(100),
  slug: z
    .string()
    .trim()
    .min(1)
    .max(220)
    .regex(/^[a-z0-9-]+$/, 'Slug must contain lowercase letters, numbers, and hyphens only')
    .optional(),
  productType: z.string().trim().min(1).max(80).optional(),
  price: z.coerce.number().min(0).max(9999999).optional(),
  originalPrice: z.coerce.number().min(0).max(9999999).nullable().optional(),
  compareAtPrice: z.coerce.number().min(0).max(9999999).nullable().optional(),
  costPrice: z.coerce.number().min(0).max(9999999).nullable().optional(),
  stockQuantity: z.coerce.number().int().min(0).max(1000000).optional(),
  trackInventory: z.boolean().optional(),
  hasVariants: z.boolean().optional(),
  allowBackorder: z.boolean().optional(),
  isCustomizable: z.boolean().optional(),
  isFeatured: z.boolean().optional(),
  isNewArrival: z.boolean().optional(),
  isBestSeller: z.boolean().optional(),
  status: z.enum(['active', 'draft', 'archived']).optional(),
  weightGrams: z.coerce.number().int().min(0).max(1000000).nullable().optional(),
  metaTitle: optionalTrimmedString(255),
  metaDescription: optionalTrimmedString(500),
  translations: z
    .object({
      en: productTranslationPartialSchema.optional(),
      ar: productTranslationPartialSchema.optional(),
    })
    .optional(),
  compatibleIphoneModelIds: z.array(z.coerce.number().int().positive()).max(100).optional(),
  collectionIds: z.array(z.coerce.number().int().positive()).max(50).optional(),
  variants: z.array(variantInputSchema).max(200).optional(),
});

export const updateProductStatusSchema = z.object({
  status: z.enum(['active', 'draft', 'archived']),
});

const booleanQueryFlag = z
  .enum(['true', 'false', '1', '0'])
  .optional()
  .transform((val) => {
    if (val === undefined) return undefined;
    return val === 'true' || val === '1';
  });

export const listProductsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(24),
  lang: z.enum(['en', 'ar']).optional(),
  q: z.string().trim().max(200).optional(),
  search: z.string().trim().max(200).optional(),
  category: z.string().trim().max(180).optional(),
  subcategory: z.string().trim().max(180).optional(),
  iphoneModel: z.string().trim().max(100).optional(),
  productType: z.string().trim().max(80).optional(),
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
  availability: z.enum(['all', 'in_stock', 'out_of_stock']).optional(),
  inStock: booleanQueryFlag,
  featured: booleanQueryFlag,
  newArrival: booleanQueryFlag,
  bestSeller: booleanQueryFlag,
  status: z.enum(['all', 'active', 'draft', 'archived']).optional(),
  sort: z.enum(['newest', 'price_asc', 'price_desc', 'bestselling']).default('newest'),
});

export const reorderImagesSchema = z.object({
  imageIds: z.array(z.coerce.number().int().positive()).min(1).max(100),
});

export const productImageParamsSchema = z.object({
  id: z.coerce.number().int().positive(),
  imageId: z.coerce.number().int().positive(),
});

export const setSecondaryImageSchema = z.object({
  imageId: z.union([z.coerce.number().int().positive(), z.null()]),
});
