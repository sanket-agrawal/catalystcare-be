import { DateTime } from "luxon";
import { z } from "zod";

export type SlotForResponse = {
  id: string;
  startTime: string;
  endTime: string;
  status: string;
};

export type TestimonialsWithClient = {
  client: { firstName: string; lastName: string };
  text: string;
  rating: number;
};

export type TherapistResponse = {
  slug: string;
  about: string | null;
  yearOfExperience: number | null;
  languageSpoken: string[] | null;
  sessionFee: number | null;
  user: { firstName: string; lastName: string; profilePhoto: string | null };
  categories: { slug: string; name: string }[];
  subCategories: { slug: string; name: string }[];
  testimonials: TestimonialsWithClient[];
  slots: SlotGroupByDate[];
  averageRating: number | null;
  totalReviews: number;
  shareUrl: string;
};

export type AvailabilitySlotType = {
  id: string;
  startDateTime: Date;
  endDateTime: Date;
  status: string;
};

export type ProcessedSlot = {
  id: string;
  status: string;
  date: string;
  startTime: string;
  endTime: string;
  startIST: DateTime;
};

export type SlotGroupByDate = {
  date: string;
  slots: {
    id: string;
    startTime: string;
    endTime: string;
    status: string;
  }[];
};

export interface SlotNotificationRequestPayload {
  therapistId?: string;
  therapistSlug?: string;
  userId: string;
}

export const WCV_TRIGGER_TYPES = ["first_visit", "ninety_days_gap"] as const;

export const createWcvLeadSchema = z.object({
  name: z
    .string({ message: "Name is required" })
    .trim()
    .min(2, "Name must be at least 2 characters")
    .max(120, "Name must not exceed 120 characters"),
  email: z
    .string({ message: "Email is required" })
    .trim()
    .toLowerCase()
    .email("Please provide a valid email address"),
  phone: z
    .string({ message: "Phone number is required" })
    .trim()
    .refine((val) => /^\+?[\d\s().-]+$/.test(val), {
      message: "Phone number contains invalid characters",
    })
    .refine(
      (val) => {
        const digits = val.replace(/\D/g, "");
        return digits.length >= 10 && digits.length <= 15;
      },
      {
        message: "Phone number must contain between 10 and 15 digits",
      }
    ),
  therapistSlug: z
    .string({ message: "Therapist slug is required" })
    .trim()
    .min(1, "Therapist slug is required")
    .max(200, "Therapist slug must not exceed 200 characters"),
  therapistName: z
    .string({ message: "Therapist name must be a string" })
    .trim()
    .max(200, "Therapist name must not exceed 200 characters")
    .optional()
    .nullable()
    .transform((val) => (val && val.length > 0 ? val : undefined)),
  triggerType: z.enum(WCV_TRIGGER_TYPES, {
    message: "triggerType must be either 'first_visit' or 'ninety_days_gap'",
  }),
  source: z
    .string({ message: "Source must be a string" })
    .trim()
    .min(1, "Source cannot be empty")
    .max(100, "Source must not exceed 100 characters")
    .optional()
    .default("therapist_profile_wcv"),
});

export type CreateWcvLeadInput = z.infer<typeof createWcvLeadSchema>;
