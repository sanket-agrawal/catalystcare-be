// validation/therapist.schema.ts
import { z } from "zod";

const optionalTrimmedString = z
  .union([z.string(), z.null()])
  .optional()
  .transform((val) => {
    if (val === undefined || val === null) return null;
    const trimmed = val.trim();
    return trimmed.length > 0 ? trimmed : null;
  });

export const TherapistRegisterBody = z.object({
  professionalTitle: z.string().min(1),
  highestQualification: z.string().min(1),
  graduationYear: z.string().regex(/^\d{4}$/, "graduationYear must be YYYY"),
  licenseNumber: optionalTrimmedString,
  licensingAuthority: optionalTrimmedString,
  yearOfExperience: z.string(),
  languageSpoken: z.array(z.string().min(1)).nonempty(),
  currentWorkspace: z.string().min(1),
  practiceType: z.string().min(1),
  sessionFee: z.string().optional().nullable(), // send decimal as string (or number) - we'll normalize
  currency: z.string().optional().default("INR"),
  about: z.string().max(2000).optional().nullable(),
  successStories: z.string().max(2000).optional().nullable(),
  categories: z.array(z.uuid()).optional().default([]),
  subCategories: z.array(z.uuid()).optional().default([]),
  registrationCert: z.string(),
  degreeCert: z.string(),
  governmentId: z.string(),
  addressProof: z.string(),
  // consents: booleans, must be true for registration to proceed
  geniuneDocumentConsent: z
    .boolean({ message: "geniuneDocumentConsent must be true" })
    .refine((val) => val === true, { message: "geniuneDocumentConsent must be true" }),
  ethicalAndConfidentialityConsent: z
    .boolean({ message: "ethicalAndConfidentialityConsent must be true" })
    .refine((val) => val === true, { message: "ethicalAndConfidentialityConsent must be true" }),
  serviceAndPrivacyPolicyConsent: z
    .boolean({ message: "serviceAndPrivacyPolicyConsent must be true" })
    .refine((val) => val === true, { message: "serviceAndPrivacyPolicyConsent must be true" }),
  profilePhoto: z.string(),
});

export const upiVpaSchema = z.object({
  vpa: z
    .string({ message: "VPA is required" })
    .trim()
    .min(5)
    .max(255)
    .regex(/^[a-zA-Z0-9.\-_]{2,}@[a-zA-Z]{2,}$/, "Invalid UPI VPA"),
});

export interface TherapistProfileUpdatDTO {
  professionalTitle?: string;
  highestQualification?: string;
  graduationYear?: string;
  licenseNumber?: string | null;
  licensingAuthority?: string | null;
  yearOfExperience?: string;
  languageSpoken?: string[];
  currentWorkspace?: string;
  practiceType?: string;
  sessionFee?: string | number | null; // send decimal as string or number - we'll normalize
  currency?: string;
  about?: string | null;
  successStories?: string | null;
  categories?: string[];
  subCategories?: string[];
  registrationCert?: string;
  degreeCert?: string;
  governmentId?: string;
  addressProof?: string;
}

export type TherapistRegisterDTO = Omit<
  z.infer<typeof TherapistRegisterBody>,
  "licenseNumber" | "licensingAuthority"
> & {
  licenseNumber?: string | null;
  licensingAuthority?: string | null;
};
export type UpiVpaDTO = z.infer<typeof upiVpaSchema>;
