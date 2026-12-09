import { z } from "zod";
import { hasValidDateRange, optionalTrimmedString, paginationQueryFields } from "../admin.dto";

const submissionFilterFields = {
  search: optionalTrimmedString(120),
  primaryZone: optionalTrimmedString(100),
  uniqueEmails: z
    .enum(["true", "false"])
    .optional()
    .transform((val) => val === "true"),
  ...paginationQueryFields,
};

export const adminAssessmentSubmissionsQuerySchema = z
  .object({
    assessmentId: z.string().uuid({ message: "Invalid assessmentId format" }).optional(),
    ...submissionFilterFields,
  })
  .refine(hasValidDateRange, {
    message: "fromDate cannot be after toDate",
    path: ["fromDate"],
  });

export type AdminAssessmentSubmissionsQuery = z.infer<typeof adminAssessmentSubmissionsQuerySchema>;

export const assessmentIdParamSchema = z.object({
  assessmentId: z.string().uuid({ message: "Invalid assessmentId format" }),
});

export const assessmentSubmissionsByIdQuerySchema = z
  .object({
    format: z.enum(["csv", "json"]).optional().default("csv"),
    ...submissionFilterFields,
  })
  .refine(hasValidDateRange, {
    message: "fromDate cannot be after toDate",
    path: ["fromDate"],
  });

export type AssessmentSubmissionsByIdQuery = z.infer<typeof assessmentSubmissionsByIdQuerySchema>;
