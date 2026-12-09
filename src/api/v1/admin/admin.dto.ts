import { z } from "zod";
import { isValidIsoQueryDate, parseQueryDate } from "../../../shared/lib/date";

export enum TherapistProfileStatus {
  APPROVED = "APPROVED",
  PENDING = "PENDING",
  REJECTED = "REJECTED",
  ON_HOLD = "ON_HOLD",
}

export enum PurchaseType {
  SINGLE = "SINGLE",
  PROGRAM = "PROGRAM",
  WEBINAR = "WEBINAR",
}

export const createCommissionRateSchema = z.object({
  name: z.string().min(1, { message: "Name is required" }).trim(),

  // Accepts either string or number (Prisma Decimal friendly)
  platformPercent: z.coerce.number().positive({ message: "Platform percent must be positive" }),

  gatewayPercent: z.coerce.number().min(0, { message: "Gateway percent cannot be negative" }),

  effectiveFrom: z
    .string()
    .datetime({ message: "Invalid effectiveFrom datetime format" })
    .optional(),

  effectiveTo: z
    .string()
    .datetime({ message: "Invalid effectiveTo datetime format" })
    .nullable()
    .optional(),

  purchaseType: z.nativeEnum(PurchaseType),
});

export type CreateCommissionRateInput = z.infer<typeof createCommissionRateSchema>;

export const cancelBookingSchema = z.object({
  bookingId: z.string().uuid({ message: "Invalid booking ID format" }),
  reason: z.string().min(1, { message: "Reason is required" }).optional(),
});

export const optionalDateStringSchema = z
  .string()
  .trim()
  .optional()
  .transform((val) => (val && val.length > 0 ? val : undefined))
  .refine((val) => val === undefined || isValidIsoQueryDate(val), {
    message: "Invalid date format. Use ISO 8601 date or datetime",
  });

export const optionalTrimmedString = (maxLen = 120) =>
  z
    .string()
    .trim()
    .max(maxLen)
    .optional()
    .transform((val) => (val && val.length > 0 ? val : undefined));

export const paginationQueryFields = {
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
  sortOrder: z.enum(["asc", "desc"]).optional().default("desc"),
  fromDate: optionalDateStringSchema,
  toDate: optionalDateStringSchema,
};

export function hasValidDateRange(data: { fromDate?: string; toDate?: string }): boolean {
  if (!data.fromDate || !data.toDate) return true;
  if (!isValidIsoQueryDate(data.fromDate) || !isValidIsoQueryDate(data.toDate)) return true;
  return (
    parseQueryDate(data.fromDate, "start").getTime() <= parseQueryDate(data.toDate, "end").getTime()
  );
}

export const adminUsersQuerySchema = z
  .object({
    role: z.enum(["ALL", "CLIENT", "THERAPIST"]).optional().default("ALL"),
    search: optionalTrimmedString(120),
    authProvider: z.enum(["LOCAL", "GOOGLE", "HYBRID"]).optional(),
    accountType: z.enum(["EXTENSION_ONLY", "PLATFORM", "FULL"]).optional(),
    therapistStatus: z.nativeEnum(TherapistProfileStatus).optional(),
    isEmailVerified: z
      .enum(["true", "false"])
      .optional()
      .transform((val) => (val === undefined ? undefined : val === "true")),
    dateField: z.enum(["lastLogin", "createdAt"]).optional().default("lastLogin"),
    sortBy: z.enum(["lastLogin", "createdAt"]).optional().default("lastLogin"),
    ...paginationQueryFields,
  })
  .refine(hasValidDateRange, {
    message: "fromDate cannot be after toDate",
    path: ["fromDate"],
  });

export type AdminUsersQuery = z.infer<typeof adminUsersQuerySchema>;

export const adminWcvLeadsQuerySchema = z
  .object({
    search: optionalTrimmedString(120),
    triggerType: z
      .enum(["first_visit", "ninety_days_gap", "FIRST_VISIT", "NINETY_DAYS_GAP"])
      .optional(),
    therapistSlug: optionalTrimmedString(200),
    source: optionalTrimmedString(100),
    ...paginationQueryFields,
  })
  .refine(hasValidDateRange, {
    message: "fromDate cannot be after toDate",
    path: ["fromDate"],
  });

export type AdminWcvLeadsQuery = z.infer<typeof adminWcvLeadsQuerySchema>;
