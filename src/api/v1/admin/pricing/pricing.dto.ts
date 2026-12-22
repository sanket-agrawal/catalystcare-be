import { z } from "zod";

export const createExperienceLevelSchema = z
  .object({
    name: z.string().trim().min(1).max(60),
    slug: z
      .string()
      .trim()
      .min(1)
      .max(60)
      .regex(/^[a-z0-9-]+$/, "slug must be lowercase alphanumeric with hyphens"),
    minYears: z.number().int().min(0),
    maxYears: z.number().int().positive().nullable().optional(),
    suggestedMin: z.number().finite().positive().nullable().optional(),
    maxPrice: z.number().finite().positive(),
    isActive: z.boolean().optional().default(true),
    sortOrder: z.number().int().min(0).optional().default(0),
  })
  .refine((data) => data.maxYears == null || data.maxYears > data.minYears, {
    message: "maxYears must be greater than minYears",
    path: ["maxYears"],
  })
  .refine((data) => data.suggestedMin == null || data.suggestedMin <= data.maxPrice, {
    message: "suggestedMin cannot exceed maxPrice",
    path: ["suggestedMin"],
  });

export const updateExperienceLevelSchema = z
  .object({
    name: z.string().trim().min(1).max(60).optional(),
    slug: z
      .string()
      .trim()
      .min(1)
      .max(60)
      .regex(/^[a-z0-9-]+$/, "slug must be lowercase alphanumeric with hyphens")
      .optional(),
    minYears: z.number().int().min(0).optional(),
    maxYears: z.number().int().positive().nullable().optional(),
    suggestedMin: z.number().finite().positive().nullable().optional(),
    maxPrice: z.number().finite().positive().optional(),
    isActive: z.boolean().optional(),
    sortOrder: z.number().int().min(0).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided",
  });

export const updateMinSessionPriceSchema = z.object({
  minSessionPrice: z.number().finite().positive(),
  description: z.string().trim().max(300).optional(),
});

export const updateTherapistExperienceSchema = z
  .object({
    verifiedYearsOfExperience: z.number().finite().min(0).max(80).nullable().optional(),
    experienceLevelOverrideId: z.string().uuid().nullable().optional(),
    isPriceCapExempt: z.boolean().optional(),
    priceCapExemptReason: z.string().trim().max(300).nullable().optional(),
    reason: z.string().trim().max(200).optional(),
  })
  .refine(
    (data) =>
      data.verifiedYearsOfExperience !== undefined ||
      data.experienceLevelOverrideId !== undefined ||
      data.isPriceCapExempt !== undefined,
    { message: "Provide verifiedYearsOfExperience, experienceLevelOverrideId, or isPriceCapExempt" }
  );

export const adminUpdateTherapistPriceSchema = z.object({
  sessionFee: z.union([z.number(), z.string().trim().min(1)]),
  reason: z.string().trim().min(1).max(200).optional().default("admin_update"),
});

export const bulkPriceImportSchema = z.object({
  reason: z.string().trim().min(1).max(200).optional().default("bulk_import"),
  items: z
    .array(
      z.object({
        therapistId: z.string().uuid(),
        sessionFee: z.union([z.number(), z.string().trim().min(1)]),
        reason: z.string().trim().min(1).max(200).optional(),
      })
    )
    .min(1)
    .max(500),
});

export type CreateExperienceLevelDTO = z.infer<typeof createExperienceLevelSchema>;
export type UpdateExperienceLevelDTO = z.infer<typeof updateExperienceLevelSchema>;
export type UpdateMinSessionPriceDTO = z.infer<typeof updateMinSessionPriceSchema>;
export type UpdateTherapistExperienceDTO = z.infer<typeof updateTherapistExperienceSchema>;
export type AdminUpdateTherapistPriceDTO = z.infer<typeof adminUpdateTherapistPriceSchema>;
export type BulkPriceImportDTO = z.infer<typeof bulkPriceImportSchema>;
