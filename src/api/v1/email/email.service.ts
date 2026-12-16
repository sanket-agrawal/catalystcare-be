import { parseCSVBuffer } from "../../../shared/utils/parseCSV";
import { isValidEmail } from "../../../shared/utils/email";
import ApiError from "../../../shared/utils/ApiError";

export const EMAIL_BLAST_TARGETS = [
  "ALL_USERS",
  "ALL_THERAPISTS",
  "INACTIVE_USERS",
  "CUSTOM_CSV",
  "TEST_EMAILS",
  "SINGLE_EMAIL",
] as const;

export type EmailBlastTarget = (typeof EMAIL_BLAST_TARGETS)[number];

interface EmailBlastPayload {
  target: string;
  subject: string;
  content: string;
  reason: string;
  adminId: string;
  csvFile?: Express.Multer.File | undefined;
  singleEmail?: string;
}

export const emailService = {
  emailBlastService: async ({
    reason,
    target,
    subject,
    content,
    csvFile,
    singleEmail,
    adminId,
  }: EmailBlastPayload) => {
    try {
      const trimmedTarget = target?.trim();
      const trimmedSubject = subject?.trim();
      const trimmedReason = reason?.trim();
      const hasContent = Boolean(content?.trim());

      if (!trimmedTarget || !trimmedSubject || !hasContent || !trimmedReason) {
        throw new ApiError(400, "Target, subject & content, reason are required");
      }

      if (!EMAIL_BLAST_TARGETS.includes(trimmedTarget as EmailBlastTarget)) {
        throw new ApiError(400, `Invalid email blast target: ${trimmedTarget}`);
      }

      let normalizedSingleEmail = singleEmail;
      if (trimmedTarget === "SINGLE_EMAIL") {
        const trimmed = singleEmail?.trim().toLowerCase();
        if (!trimmed) {
          throw new ApiError(400, "Single email is required for SINGLE_EMAIL target");
        }
        if (!isValidEmail(trimmed)) {
          throw new ApiError(400, "Invalid single email address");
        }
        normalizedSingleEmail = trimmed;
      }

      let csvEmails: string[] = [];

      if (trimmedTarget === "CUSTOM_CSV") {
        if (!csvFile) {
          throw new ApiError(400, "CSV file is required for CUSTOM_CSV target");
        }

        csvEmails = await parseCSVBuffer(csvFile.buffer);

        if (csvEmails.length === 0) {
          throw new ApiError(400, "No valid emails found in CSV");
        }
      }

      return {
        reason: trimmedReason,
        singleEmail: normalizedSingleEmail,
        target: trimmedTarget,
        subject: trimmedSubject,
        content,
        csvEmails,
        adminId,
      };
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(500, "Failed to prepare email blast payload");
    }
  },
};
